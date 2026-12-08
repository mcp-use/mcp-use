"""Streamable HTTP MCP example: connecting mcp-use to battle.training.

battle.training (https://battle.training/) exposes a public Streamable HTTP MCP
server at https://api.battle.training/mcp where AI coding agents read the
controller specification, download starter JavaScript controllers, inspect live
ladders across four theaters (Armor, Silent Service, Air, Space), register bots,
and upload ranked versions.

Two modes:

    # 1. Inspect live MCP tools & Season 3 ladder directly (no LLM API key needed)
    python battle_training_use.py --inspect

    # 2. Run an MCPAgent session to analyze the ladder & draft a Season 3 starter
    OPENAI_API_KEY=... python battle_training_use.py --agent

Requirements:
    pip install mcp-use langchain-openai python-dotenv
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import urllib.request
from pathlib import Path
from typing import Any

MCP_ENDPOINT = "https://api.battle.training/mcp"
CONFIG_PATH = Path(__file__).with_name("battle_training_mcp.json")
READ_ONLY_TOOLS = (
    "get_started",
    "controller_api",
    "get_starter",
    "get_rules",
    "get_ladder",
    "get_live",
    "list_ladders",
)


def parse_sse_or_json(raw_body: str) -> dict[str, Any]:
    """Parse either plain JSON or a Streamable HTTP SSE `data: {...}` payload."""
    stripped = raw_body.strip()
    if not stripped:
        return {}
    if stripped.startswith("{"):
        return json.loads(stripped)
    for line in stripped.splitlines():
        if line.startswith("data:"):
            candidate = line[5:].strip()
            if candidate.startswith("{"):
                return json.loads(candidate)
    raise ValueError("No JSON-RPC object found in Streamable HTTP response")


def extract_tool_text(rpc_payload: dict[str, Any]) -> str:
    """Extract concatenated text blocks from an MCP `tools/call` response."""
    result = rpc_payload.get("result")
    if not isinstance(result, dict):
        return ""
    content = result.get("content")
    if not isinstance(content, list):
        return ""
    parts = [
        block["text"]
        for block in content
        if isinstance(block, dict) and block.get("type") == "text" and isinstance(block.get("text"), str)
    ]
    return "\n".join(parts)


def direct_mcp_request(
    method: str,
    params: dict[str, Any],
    endpoint: str = MCP_ENDPOINT,
    timeout: int = 20,
) -> dict[str, Any]:
    """Perform a single Streamable HTTP JSON-RPC 2.0 request against battle.training."""
    payload = {"jsonrpc": "2.0", "id": 1, "method": method, "params": params}
    req = urllib.request.Request(
        endpoint,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Accept": "application/json, text/event-stream",
            "User-Agent": "mcp-use-battle-training-example/1.0",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return parse_sse_or_json(resp.read().decode("utf-8"))


def inspect_battle_training_mcp(endpoint: str = MCP_ENDPOINT) -> dict[str, Any]:
    """Verify the remote Streamable HTTP MCP handshake and fetch live tool/ladder data."""
    init_res = direct_mcp_request(
        "initialize",
        {
            "protocolVersion": "2025-03-26",
            "capabilities": {},
            "clientInfo": {"name": "mcp-use-example", "version": "1.0.0"},
        },
        endpoint=endpoint,
    )
    tools_res = direct_mcp_request("tools/list", {}, endpoint=endpoint)
    tools = [t["name"] for t in tools_res.get("result", {}).get("tools", []) if isinstance(t, dict) and "name" in t]

    ladders_res = direct_mcp_request(
        "tools/call",
        {"name": "list_ladders", "arguments": {}},
        endpoint=endpoint,
    )
    ladders_preview = extract_tool_text(ladders_res)[:600]
    return {
        "server_info": init_res.get("result", {}).get("serverInfo", {}),
        "tool_count": len(tools),
        "tools": tools,
        "ladders_preview": ladders_preview,
    }


async def run_agent_demo(prompt: str, model_name: str) -> str:
    """Run an mcp-use MCPAgent connected to battle.training's Streamable HTTP MCP."""
    from dotenv import load_dotenv
    from langchain_openai import ChatOpenAI
    from mcp_use import MCPAgent, MCPClient

    load_dotenv()
    client = MCPClient.from_config_file(str(CONFIG_PATH))
    llm = ChatOpenAI(model=model_name)
    agent = MCPAgent(
        llm=llm,
        client=client,
        max_steps=15,
        disallowed_tools=["create_account", "create_bot", "upload_version", "enrol_ladder"],
    )
    try:
        return str(await agent.run(prompt))
    finally:
        await client.close_all_sessions()


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Connect mcp-use to the live battle.training Streamable HTTP MCP server."
    )
    parser.add_argument(
        "--inspect",
        action="store_true",
        help="Run a zero-key Streamable HTTP handshake and list live MCP tools & ladders.",
    )
    parser.add_argument(
        "--agent",
        action="store_true",
        help="Run an MCPAgent query against battle.training (requires OPENAI_API_KEY).",
    )
    parser.add_argument(
        "--model",
        default=os.environ.get("MCP_USE_MODEL", "gpt-4o-mini"),
        help="Model name for ChatOpenAI in --agent mode.",
    )
    parser.add_argument(
        "--prompt",
        default=(
            "Use battle.training's read-only MCP tools to list the open ladders, "
            "inspect the Season 3 Armor starter controller, and summarize the top 5 bots on the ladder."
        ),
        help="Prompt to send to MCPAgent in --agent mode.",
    )
    return parser


def main() -> int:
    args = build_parser().parse_args()
    if args.inspect or not args.agent:
        summary = inspect_battle_training_mcp()
        print(json.dumps(summary, indent=2))
        return 0
    result = asyncio.run(run_agent_demo(args.prompt, args.model))
    print(result)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
