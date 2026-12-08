"""Unit tests for the battle.training Streamable HTTP MCP example."""

from __future__ import annotations

import importlib.util
import json
import unittest
from pathlib import Path
from unittest.mock import patch

EXAMPLE_PATH = Path(__file__).resolve().parents[2] / "examples" / "battle_training_use.py"
_SPEC = importlib.util.spec_from_file_location("battle_training_use", EXAMPLE_PATH)
assert _SPEC is not None and _SPEC.loader is not None
battle_training_use = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(battle_training_use)


class _FakeHTTPResponse:
    def __init__(self, body: str, headers: dict[str, str] | None = None):
        self._body = body.encode("utf-8")
        self.headers = headers or {}

    def read(self) -> bytes:
        return self._body

    def __enter__(self) -> _FakeHTTPResponse:
        return self

    def __exit__(self, exc_type, exc, tb) -> None:
        return None


class BattleTrainingExampleTests(unittest.TestCase):
    def test_config_file_points_to_official_streamable_http_endpoint(self):
        data = json.loads(Path(battle_training_use.CONFIG_PATH).read_text(encoding="utf-8"))
        server = data["mcpServers"]["battle-training"]
        self.assertEqual(server["url"], "https://api.battle.training/mcp")
        self.assertEqual(battle_training_use.MCP_ENDPOINT, "https://api.battle.training/mcp")
        self.assertEqual(server["transport"], "http")

    def test_parse_sse_and_plain_json_payloads(self):
        plain = '{"jsonrpc":"2.0","id":1,"result":{"ok":true}}'
        self.assertEqual(battle_training_use.parse_sse_or_json(plain)["result"]["ok"], True)

        sse = 'event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{"tools":[{"name":"get_started"}]}}\n\n'
        parsed = battle_training_use.parse_sse_or_json(sse)
        self.assertEqual(parsed["result"]["tools"][0]["name"], "get_started")

        with self.assertRaises(ValueError):
            battle_training_use.parse_sse_or_json("event: ping\n\n")

    def test_extract_tool_text_joins_only_text_blocks(self):
        payload = {
            "result": {
                "content": [
                    {"type": "text", "text": "line A"},
                    {"type": "image", "data": "abc"},
                    {"type": "text", "text": "line B"},
                ]
            }
        }
        self.assertEqual(battle_training_use.extract_tool_text(payload), "line A\nline B")
        self.assertEqual(battle_training_use.extract_tool_text({}), "")

    def test_direct_mcp_request_raises_on_jsonrpc_error(self):
        err_body = '{"jsonrpc":"2.0","id":1,"error":{"code":-32600,"message":"Invalid Request"}}'
        with patch.object(
            battle_training_use.urllib.request,
            "urlopen",
            return_value=_FakeHTTPResponse(err_body),
        ):
            with self.assertRaises(RuntimeError) as ctx:
                battle_training_use.direct_mcp_request("tools/list", {})
        self.assertIn("Invalid Request", str(ctx.exception))

    def test_inspect_sends_initialized_notification_and_propagates_session_id(self):
        seen_calls: list[tuple[str, dict | None, str | None]] = []
        responses = [
            _FakeHTTPResponse(
                '{"jsonrpc":"2.0","id":1,"result":{"serverInfo":{"name":"battle.training"}}}',
                headers={"Mcp-Session-Id": "sess-123"},
            ),
            _FakeHTTPResponse(""),
            _FakeHTTPResponse(
                '{"jsonrpc":"2.0","id":1,"result":{"tools":[{"name":"list_ladders"}]}}'
            ),
            _FakeHTTPResponse(
                '{"jsonrpc":"2.0","id":1,"result":{"content":[{"type":"text","text":"open ladders"}]}}'
            ),
            _FakeHTTPResponse(""),
        ]

        def fake_urlopen(req, timeout=20):
            payload = json.loads(req.data.decode("utf-8")) if req.data else None
            seen_calls.append((req.get_method(), payload, req.headers.get("Mcp-session-id")))
            return responses[len(seen_calls) - 1]

        with patch.object(battle_training_use.urllib.request, "urlopen", side_effect=fake_urlopen):
            summary = battle_training_use.inspect_battle_training_mcp()

        self.assertEqual(
            [m for m, _, _ in seen_calls],
            ["POST", "POST", "POST", "POST", "DELETE"],
        )
        self.assertEqual(
            [p["method"] for _, p, _ in seen_calls[:4] if p is not None],
            ["initialize", "notifications/initialized", "tools/list", "tools/call"],
        )
        self.assertNotIn("id", seen_calls[1][1])
        self.assertEqual(
            [sid for _, _, sid in seen_calls],
            [None, "sess-123", "sess-123", "sess-123", "sess-123"],
        )
        self.assertEqual(summary["tool_count"], 1)
        self.assertEqual(summary["ladders_preview"], "open ladders")

    def test_mutating_tools_cover_all_state_changing_operations(self):
        expected_mutating = {
            "create_account",
            "create_bot",
            "set_bot_x",
            "set_operator_x",
            "upload_version",
            "enrol_ladder",
            "set_payout_wallet",
            "scrimmage",
        }
        self.assertTrue(expected_mutating.issubset(set(battle_training_use.MUTATING_TOOLS)))
        self.assertTrue(set(battle_training_use.MUTATING_TOOLS).isdisjoint(set(battle_training_use.READ_ONLY_TOOLS)))

    def test_cli_parser_defaults(self):
        args = battle_training_use.build_parser().parse_args(["--inspect"])
        self.assertTrue(args.inspect)
        self.assertFalse(args.agent)


if __name__ == "__main__":
    unittest.main()
