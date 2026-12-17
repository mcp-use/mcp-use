"""Unit tests for `libraries/python/examples/streamable_http_public_server.py`."""

from __future__ import annotations

import asyncio
import importlib.util
import io
import json
import sys
import unittest
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from unittest.mock import patch


def _load_example() -> Any:
    current = Path(__file__).resolve()
    candidates = [
        current.parents[2] / "examples" / "streamable_http_public_server.py",
        current.parents[3] / "examples" / "streamable_http_public_server.py",
    ]
    target = next((p for p in candidates if p.exists()), None)
    if target is None:
        raise FileNotFoundError(f"Could not find streamable_http_public_server.py from {current}")
    spec = importlib.util.spec_from_file_location("streamable_http_public_server", target)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


example = _load_example()


@dataclass
class _FakeTool:
    name: str
    description: str
    inputSchema: dict[str, Any]


@dataclass
class _FakeTextBlock:
    text: str
    type: str = "text"


@dataclass
class _FakeCallToolResult:
    content: list[_FakeTextBlock]
    isError: bool = False
    structuredContent: dict[str, Any] | None = None


class _FakeSession:
    def __init__(
        self,
        tools: list[_FakeTool],
        result: _FakeCallToolResult | None = None,
        *,
        fail_on_call: Exception | None = None,
    ) -> None:
        self._tools = tools
        self._result = result or _FakeCallToolResult(content=[_FakeTextBlock(text='{"ladders":["armor-s3"]}')])
        self._fail_on_call = fail_on_call
        self.calls: list[tuple[str, dict[str, Any]]] = []

    async def list_tools(self) -> list[_FakeTool]:
        return list(self._tools)

    async def call_tool(self, name: str, arguments: dict[str, Any]) -> _FakeCallToolResult:
        self.calls.append((name, arguments))
        if self._fail_on_call is not None:
            raise self._fail_on_call
        return self._result


class _FakeMCPClient:
    def __init__(self, config: dict[str, Any], session: _FakeSession) -> None:
        self.config = config
        self._session = session
        self.sessions_created = False
        self.sessions_closed = False

    async def create_all_sessions(self) -> None:
        self.sessions_created = True

    def get_session(self, alias: str) -> _FakeSession:
        assert alias == example.SERVER_ALIAS
        return self._session

    async def close_all_sessions(self) -> None:
        self.sessions_closed = True


SAMPLE_TOOLS = [
    _FakeTool(
        name="create_account",
        description="Write tool that creates an account.",
        inputSchema={"type": "object", "properties": {"email": {"type": "string"}}},
    ),
    _FakeTool(
        name="get_bot",
        description="Ratings per version and recent replays.",
        inputSchema={
            "type": "object",
            "required": ["name"],
            "properties": {"name": {"type": "string"}, "limit": {"type": "integer"}},
        },
    ),
    _FakeTool(
        name="list_ladders",
        description="Public ladder and theater previews.",
        inputSchema={"type": "object", "properties": {}},
    ),
    _FakeTool(
        name="get_rules",
        description="Machine-readable ruleset specification.",
        inputSchema={"type": "object", "properties": {"theater": {"type": "string"}}},
    ),
]


class TestStreamableHttpPublicServerExample(unittest.IsolatedAsyncioTestCase):
    def test_build_streamable_http_config_rejects_tracking_parameters(self) -> None:
        cfg = example.build_streamable_http_config("https://api.battle.training/mcp")
        self.assertEqual(
            cfg,
            {"mcpServers": {"battle_training": {"url": "https://api.battle.training/mcp"}}},
        )
        with self.assertRaises(ValueError):
            example.build_streamable_http_config("https://api.battle.training/mcp?ref=promo")
        with self.assertRaises(ValueError):
            example.build_streamable_http_config("http://api.battle.training/mcp")

    def test_summarize_scouting_tools_filters_and_sorts_allowlist(self) -> None:
        specs = example.summarize_scouting_tools(SAMPLE_TOOLS)
        self.assertEqual([s.name for s in specs], ["list_ladders", "get_rules", "get_bot"])
        bot_spec = next(s for s in specs if s.name == "get_bot")
        self.assertEqual(bot_spec.required_params, ["name"])
        self.assertEqual(bot_spec.optional_params, ["limit"])

    def test_extract_call_tool_text_handles_structured_and_error_results(self) -> None:
        structured_only = _FakeCallToolResult(
            content=[],
            isError=False,
            structuredContent={"ruleset": "s3.0.1", "tickHz": 20},
        )
        self.assertEqual(
            json.loads(example.extract_call_tool_text(structured_only)),
            {"ruleset": "s3.0.1", "tickHz": 20},
        )
        error_res = _FakeCallToolResult(
            content=[_FakeTextBlock(text="Bot not found")],
            isError=True,
        )
        with self.assertRaises(example.PublicMcpToolError) as ctx:
            example.extract_call_tool_text(error_res)
        self.assertIn("Bot not found", str(ctx.exception))

    async def test_scout_public_arena_discovers_calls_and_closes_sessions(self) -> None:
        session = _FakeSession(
            SAMPLE_TOOLS,
            result=_FakeCallToolResult(content=[_FakeTextBlock(text='{"ruleset":"s3.0.1"}')]),
        )
        created_clients: list[_FakeMCPClient] = []

        def factory(cfg: dict[str, Any]) -> _FakeMCPClient:
            client = _FakeMCPClient(cfg, session)
            created_clients.append(client)
            return client

        report = await example.scout_public_arena(
            probe_tool="get_rules",
            probe_args={"theater": "armor"},
            client_factory=factory,
        )
        self.assertEqual(report.endpoint, "https://api.battle.training/mcp")
        self.assertEqual(report.total_discovered_tools, 4)
        self.assertEqual(report.probed_tool, "get_rules")
        self.assertEqual(report.probed_output, '{"ruleset":"s3.0.1"}')
        self.assertEqual(session.calls, [("get_rules", {"theater": "armor"})])
        self.assertTrue(created_clients[0].sessions_created)
        self.assertTrue(created_clients[0].sessions_closed)

    async def test_scout_public_arena_blocks_write_tool_before_session_open(self) -> None:
        factory_called = False

        def factory(cfg: dict[str, Any]) -> Any:
            nonlocal factory_called
            factory_called = True
            return _FakeMCPClient(cfg, _FakeSession(SAMPLE_TOOLS))

        with self.assertRaises(example.PublicMcpToolError):
            await example.scout_public_arena(probe_tool="create_account", client_factory=factory)
        self.assertFalse(factory_called)

    async def test_scout_public_arena_closes_sessions_when_tool_call_fails(self) -> None:
        session = _FakeSession(SAMPLE_TOOLS, fail_on_call=RuntimeError("transport reset"))
        holder: list[_FakeMCPClient] = []

        def factory(cfg: dict[str, Any]) -> _FakeMCPClient:
            client = _FakeMCPClient(cfg, session)
            holder.append(client)
            return client

        with self.assertRaises(RuntimeError):
            await example.scout_public_arena(probe_tool="list_ladders", client_factory=factory)
        self.assertTrue(holder[0].sessions_closed)

    async def test_scout_public_arena_enforces_timeout_and_closes_sessions(self) -> None:
        class _SlowSession(_FakeSession):
            async def list_tools(self) -> list[_FakeTool]:
                await asyncio.sleep(0.25)
                return SAMPLE_TOOLS

        holder: list[_FakeMCPClient] = []

        def factory(cfg: dict[str, Any]) -> _FakeMCPClient:
            client = _FakeMCPClient(cfg, _SlowSession(SAMPLE_TOOLS))
            holder.append(client)
            return client

        with self.assertRaises(TimeoutError):
            await example.scout_public_arena(client_factory=factory, timeout_seconds=0.03)
        self.assertTrue(holder[0].sessions_closed)

    async def test_cli_offline_demo_exits_zero_with_structured_json(self) -> None:
        buf = io.StringIO()
        with patch("sys.stdout", buf):
            rc = await example._async_main(["--offline-demo"])
        self.assertEqual(rc, 0)
        payload = json.loads(buf.getvalue())
        self.assertEqual(payload["mode"], "offline-demo")
        self.assertEqual(payload["endpoint"], "https://api.battle.training/mcp")
        self.assertEqual(payload["probed_tool"], "list_ladders")


if __name__ == "__main__":
    unittest.main()
