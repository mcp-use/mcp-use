import asyncio
import os
import sys
import time
from pathlib import Path

import pytest
from mcp.shared.exceptions import McpError
from mcp.types import (
    CallToolResult,
    ErrorData,
    Implementation,
    InitializeResult,
    ListToolsResult,
    ServerCapabilities,
    TextContent,
    Tool,
    ToolsCapability,
)

from mcp_use.client.connectors.base import BaseConnector
from mcp_use.client.connectors.stdio import StdioConnector


class FakeStream:
    def __init__(self):
        self._closed = False


class FakeTask:
    def __init__(self):
        self._done = False

    def done(self):
        return self._done


class FakeSession:
    def __init__(self):
        self.initialized = False
        self.closed = False
        self.initialize_calls = 0

    async def initialize(self):
        self.initialize_calls += 1
        self.initialized = True
        return InitializeResult(
            protocolVersion="2025-06-18",
            capabilities=ServerCapabilities(tools=ToolsCapability()),
            serverInfo=Implementation(name="fake-server", version="0.1.0"),
        )

    async def list_tools(self):
        if not self.initialized:
            raise McpError(
                ErrorData(
                    code=-32602,
                    message="Received request before initialization was complete",
                )
            )
        return ListToolsResult(tools=[Tool(name="add", inputSchema={"type": "object"})])

    async def call_tool(self, name, arguments, read_timeout_seconds=None):
        if not self.initialized:
            raise McpError(
                ErrorData(
                    code=-32602,
                    message="Received request before initialization was complete",
                )
            )
        return CallToolResult(content=[TextContent(type="text", text="8")])


class FakeConnectionManager:
    def __init__(self):
        self._task = FakeTask()
        self._streams = (FakeStream(), FakeStream())
        self.session = None
        self.stopped = False

    def get_streams(self):
        return self._streams

    def crash(self):
        for stream in self._streams:
            stream._closed = True

    async def stop(self):
        self.stopped = True
        for stream in self._streams:
            stream._closed = True
        if self.session is not None:
            self.session.closed = True


class FakeConnector(BaseConnector):
    def __init__(self):
        super().__init__()
        self.managers = []

    @property
    def public_identifier(self):
        return "fake:reconnect"

    async def connect(self):
        if self._connected:
            return
        manager = FakeConnectionManager()
        manager.session = FakeSession()
        self.managers.append(manager)
        self._connection_manager = manager
        self.client_session = manager.session
        self._connected = True


@pytest.mark.asyncio
async def test_list_tools_reconnects_and_initializes_new_session_after_server_exit():
    connector = FakeConnector()
    await connector.connect()
    await connector.initialize()
    first_manager = connector.managers[0]
    first_session = first_manager.session

    first_manager.crash()
    assert not connector.is_connected

    tools = await connector.list_tools()

    assert [tool.name for tool in tools] == ["add"]
    assert first_manager.stopped is True
    assert first_session.closed is True
    second_session = connector.managers[1].session
    assert second_session.initialized is True
    assert second_session.initialize_calls == 1


@pytest.mark.asyncio
async def test_call_tool_reconnects_and_initializes_new_session_after_server_exit():
    connector = FakeConnector()
    await connector.connect()
    await connector.initialize()
    first_manager = connector.managers[0]

    first_manager.crash()

    result = await connector.call_tool("add", {"a": 5, "b": 3})

    assert result.content[0].text == "8"
    assert first_manager.session.closed is True
    second_session = connector.managers[1].session
    assert second_session.initialize_calls == 1


@pytest.mark.asyncio
async def test_stdio_reconnect_initializes_new_server_process():
    server_path = Path(__file__).parent / "servers" / "reconnect_server.py"
    with open(os.devnull, "w") as errlog:
        connector = StdioConnector(
            command=sys.executable,
            args=[str(server_path)],
            env={"MCP_USE_ANONYMIZED_TELEMETRY": "false"},
            errlog=errlog,
        )
        try:
            await connector.connect()
            await connector.initialize()
            assert [tool.name for tool in await connector.list_tools()] == ["add", "crash"]

            with pytest.raises(RuntimeError):
                await connector.call_tool("crash", {})

            deadline = time.monotonic() + 5
            while connector.is_connected and time.monotonic() < deadline:
                await asyncio.sleep(0.05)
            assert not connector.is_connected

            assert [tool.name for tool in await connector.list_tools()] == ["add", "crash"]
            result = await connector.call_tool("add", {"a": 5, "b": 3})
            assert result.content[0].text == "8"
        finally:
            await connector.disconnect()
