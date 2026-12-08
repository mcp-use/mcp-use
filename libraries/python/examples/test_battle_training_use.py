"""Unit tests for the battle.training Streamable HTTP MCP example."""

from __future__ import annotations

import json
import unittest
from pathlib import Path

from battle_training_use import (
    CONFIG_PATH,
    MCP_ENDPOINT,
    build_parser,
    extract_tool_text,
    parse_sse_or_json,
)


class BattleTrainingExampleTests(unittest.TestCase):
    def test_config_file_points_to_official_streamable_http_endpoint(self):
        data = json.loads(Path(CONFIG_PATH).read_text(encoding="utf-8"))
        server = data["mcpServers"]["battle-training"]
        self.assertEqual(server["url"], MCP_ENDPOINT)
        self.assertEqual(server["transport"], "http")

    def test_parse_sse_and_plain_json_payloads(self):
        plain = '{"jsonrpc":"2.0","id":1,"result":{"ok":true}}'
        self.assertEqual(parse_sse_or_json(plain)["result"]["ok"], True)

        sse = 'event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{"tools":[{"name":"get_started"}]}}\n\n'
        parsed = parse_sse_or_json(sse)
        self.assertEqual(parsed["result"]["tools"][0]["name"], "get_started")

        with self.assertRaises(ValueError):
            parse_sse_or_json("event: ping\n\n")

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
        self.assertEqual(extract_tool_text(payload), "line A\nline B")
        self.assertEqual(extract_tool_text({}), "")

    def test_cli_parser_defaults(self):
        args = build_parser().parse_args(["--inspect"])
        self.assertTrue(args.inspect)
        self.assertFalse(args.agent)


if __name__ == "__main__":
    unittest.main()
