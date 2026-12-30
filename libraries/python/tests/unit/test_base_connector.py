"""Tests for BaseConnector reconnect behavior."""

from unittest.mock import AsyncMock

import pytest

from mcp_use.client.connectors.base import BaseConnector


class _FakeConnector(BaseConnector):
    def __init__(self) -> None:
        super().__init__()
        self._alive = False
        self.connect_calls = 0
        self.initialize_calls = 0

    @property
    def public_identifier(self) -> str:
        return "fake"

    @property
    def is_connected(self) -> bool:
        return self._alive

    async def connect(self) -> None:
        self.connect_calls += 1
        self._alive = True
        self._connected = True
        self.client_session = AsyncMock()

    async def initialize(self):
        self.initialize_calls += 1
        return None


@pytest.mark.asyncio
async def test_ensure_connected_initializes_the_replacement_session() -> None:
    connector = _FakeConnector()
    connector.client_session = AsyncMock()
    connector._connected = True
    connector._alive = False

    await connector._ensure_connected()

    assert connector.connect_calls == 1
    assert connector.initialize_calls == 1
    assert connector.is_connected


@pytest.mark.asyncio
async def test_ensure_connected_raises_when_connector_was_never_connected() -> None:
    connector = _FakeConnector()
    connector.auto_reconnect = False

    with pytest.raises(RuntimeError, match="not connected"):
        await connector._ensure_connected()
