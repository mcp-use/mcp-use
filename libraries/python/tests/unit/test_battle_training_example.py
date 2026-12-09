"""Unit tests for the battle.training Streamable HTTP MCP example."""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest

EXAMPLES_DIR = Path(__file__).resolve().parents[2] / "examples"
EXAMPLE_MODULE_PATH = EXAMPLES_DIR / "battle_training_use.py"
EXAMPLE_CONFIG_PATH = EXAMPLES_DIR / "battle_training_mcp.json"


def _load_example_module() -> Any:
    spec = importlib.util.spec_from_file_location("battle_training_use", EXAMPLE_MODULE_PATH)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class _FakeSession:
    def __init__(self) -> None:
        self.calls: list[tuple[str, dict[str, Any]]] = []

    async def list_tools(self) -> list[Any]:
        return [
            SimpleNamespace(name="get_started"),
            SimpleNamespace(name="list_ladders"),
            SimpleNamespace(name="get_ladder"),
            SimpleNamespace(name="get_rules"),
        ]

    async def call_tool(self, name: str, arguments: dict[str, Any]) -> Any:
        self.calls.append((name, arguments))
        if name == "list_ladders":
            payload = {
                "ladders": [
                    {
                        "slug": "payday-cup-dec-2026",
                        "name": "Payday December Cup",
                        "status": "open",
                        "theater": "armor",
                        "rules_version": "s3.0.1",
                        "prize": {"total_usd": 1000},
                    },
                    {
                        "slug": "public",
                        "name": "Public Ladder",
                        "status": "open",
                        "theater": "armor",
                        "rules_version": "s2.0.0",
                        "prize": None,
                    },
                ]
            }
            return SimpleNamespace(isError=False, content=[SimpleNamespace(text=json.dumps(payload))])
        if name == "get_ladder":
            payload = {
                "slug": arguments["slug"],
                "standings": [
                    {"rank": 1, "bot": "alpha-tank", "score": 1620, "rating": 1700, "games": 140},
                    {"rank": 2, "bot": "beta-armor", "score": 1580, "rating": 1650, "games": 122},
                    {"rank": 3, "bot": "gamma-scout", "score": 1510, "rating": 1590, "games": 115},
                ],
            }
            return SimpleNamespace(isError=False, content=[SimpleNamespace(text=json.dumps(payload))])
        return SimpleNamespace(isError=True, content=[SimpleNamespace(text=f"unknown tool {name}")])


class _FakeClient:
    def __init__(self, config: dict[str, Any]) -> None:
        self.config = config
        self.session = _FakeSession()
        self.created = False
        self.closed = False

    async def create_all_sessions(self) -> None:
        self.created = True

    def get_session(self, name: str) -> _FakeSession:
        assert name == "battle_training"
        return self.session

    async def close_all_sessions(self) -> None:
        self.closed = True


def test_load_config_injects_optional_bearer_header(monkeypatch: pytest.MonkeyPatch) -> None:
    mod = _load_example_module()
    monkeypatch.delenv("BATTLE_TRAINING_API_KEY", raising=False)

    public_cfg = mod.load_battle_training_config(EXAMPLE_CONFIG_PATH)
    assert public_cfg["mcpServers"]["battle_training"]["url"] == "https://api.battle.training/mcp"
    assert "headers" not in public_cfg["mcpServers"]["battle_training"]

    authed_cfg = mod.load_battle_training_config(EXAMPLE_CONFIG_PATH, api_key="bt_secret_123")
    assert authed_cfg["mcpServers"]["battle_training"]["headers"]["Authorization"] == "Bearer bt_secret_123"


def test_extract_text_payload_raises_on_mcp_error() -> None:
    mod = _load_example_module()
    err_res = SimpleNamespace(isError=True, content=[SimpleNamespace(text="bad request")])
    with pytest.raises(RuntimeError, match="MCP tool call returned an error"):
        mod.extract_text_payload(err_res)


@pytest.mark.asyncio
async def test_inspect_arena_direct_parses_tools_ladders_and_standings() -> None:
    mod = _load_example_module()
    holder: dict[str, _FakeClient] = {}

    def _factory(cfg: dict[str, Any]) -> _FakeClient:
        client = _FakeClient(cfg)
        holder["client"] = client
        return client

    cfg = mod.load_battle_training_config(EXAMPLE_CONFIG_PATH, api_key="")
    report = await mod.inspect_arena_direct(
        cfg,
        ladder_slug="payday-cup-dec-2026",
        top_n=2,
        client_factory=_factory,
    )

    client = holder["client"]
    assert client.created is True
    assert client.closed is True
    assert report["tools"] == ["get_started", "list_ladders", "get_ladder", "get_rules"]
    assert len(report["ladders"]) == 2
    assert report["ladders"][0]["prize_usd"] == 1000
    assert len(report["top_standings"]) == 2
    assert report["top_standings"][0]["bot"] == "alpha-tank"
    assert client.session.calls == [
        ("list_ladders", {}),
        ("get_ladder", {"slug": "payday-cup-dec-2026"}),
    ]
