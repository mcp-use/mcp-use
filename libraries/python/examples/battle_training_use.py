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
    "get_starter_sub",
    "get_rules",
    "whoami",
    "get_bot",
    "get_ladder",
    "list_matches",
    "get_match",
    "list_ladders",
    "get_cup",
    "get_live",
)
MUTATING_TOOLS = (
    "create_account",
    "create_bot",
    "set_bot_x",
    "set_operator_x",
    "upload_version",
    "enrol_ladder",
    "set_payout_wallet",
    "scrimmage",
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


def _send_mcp_http(
    payload: dict[str, Any],
    endpoint: str = MCP_ENDPOINT,
    timeout: int = 20,
    session_id: str | None = None,
    expect_response: bool = True,
) -> tuple[dict[str, Any], str | None]:
    """Send a JSON-RPC 2.0 message over Streamable HTTP and return `(body, session_id)`."""
    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json, text/event-stream",
        "User-Agent": "mcp-use-battle-training-example/1.0",
    }
    if session_id:
        headers["Mcp-Session-Id"] = session_id

    req = urllib.request.Request(
        endpoint,
        data=json.dumps(payload).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        returned_session = resp.headers.get("Mcp-Session-Id") or session_id
        raw_text = resp.read().decode("utf-8")
        if not expect_response:
            try:
                body = parse_sse_or_json(raw_text)
            except ValueError:
                return {}, returned_session
        else:
            body = parse_sse_or_json(raw_text)
        if "error" in body:
            raise RuntimeError(f"MCP request failed: {body['error']}")
        return body, returned_session


def direct_mcp_request(
    method: str,
    params: dict[str, Any],
    endpoint: str = MCP_ENDPOINT,
    timeout: int = 20,
    session_id: str | None = None,
) -> dict[str, Any]:
    """Perform a single Streamable HTTP JSON-RPC 2.0 request against battle.training."""
    payload = {"jsonrpc": "2.0", "id": 1, "method": method, "params": params}
    body, _ = _send_mcp_http(payload, endpoint=endpoint, timeout=timeout, session_id=session_id)
    return body


def direct_mcp_notification(
    method: str,
    params: dict[str, Any] | None = None,
    endpoint: str = MCP_ENDPOINT,
    timeout: int = 20,
    session_id: str | None = None,
) -> str | None:
    """Send a JSON-RPC 2.0 notification (no `id`) and return the active session ID."""
    payload: dict[str, Any] = {"jsonrpc": "2.0", "method": method}
    if params is not None:
        payload["params"] = params
    _, returned_session = _send_mcp_http(
        payload,
        endpoint=endpoint,
        timeout=timeout,
        session_id=session_id,
        expect_response=False,
    )
    return returned_session


def close_mcp_session(
    session_id: str,
    endpoint: str = MCP_ENDPOINT,
    timeout: int = 10,
) -> None:
    """Best-effort termination of a Streamable HTTP MCP session via HTTP DELETE."""
    req = urllib.request.Request(
        endpoint,
        headers={
            "Mcp-Session-Id": session_id,
            "User-Agent": "mcp-use-battle-training-example/1.0",
        },
        method="DELETE",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout):
            pass
    except OSError:
        # Servers may reject or ignore DELETE for stateless or already-expired sessions.
        pass


def inspect_battle_training_mcp(endpoint: str = MCP_ENDPOINT) -> dict[str, Any]:
    """Verify the remote Streamable HTTP MCP handshake and fetch live tool/ladder data."""
    init_res, session_id = _send_mcp_http(
        {
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize",
            "params": {
                "protocolVersion": "2025-03-26",
                "capabilities": {},
                "clientInfo": {"name": "mcp-use-example", "version": "1.0.0"},
            },
        },
        endpoint=endpoint,
    )
    try:
        session_id = direct_mcp_notification(
            "notifications/initialized",
            {},
            endpoint=endpoint,
            session_id=session_id,
        )

        tools_res = direct_mcp_request("tools/list", {}, endpoint=endpoint, session_id=session_id)
        tools = [t["name"] for t in tools_res.get("result", {}).get("tools", []) if isinstance(t, dict) and "name" in t]

        ladders_res = direct_mcp_request(
            "tools/call",
            {"name": "list_ladders", "arguments": {}},
            endpoint=endpoint,
            session_id=session_id,
        )
        ladders_preview = extract_tool_text(ladders_res)[:600]
        return {
            "server_info": init_res.get("result", {}).get("serverInfo", {}),
            "tool_count": len(tools),
            "tools": tools,
            "ladders_preview": ladders_preview,
        }
    finally:
        if session_id:
            close_mcp_session(session_id, endpoint=endpoint)


async def run_agent_demo(prompt: str, model_name: str) -> str:
    """Run a read-only mcp-use MCPAgent connected to battle.training's Streamable HTTP MCP."""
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
        disallowed_tools=list(MUTATING_TOOLS),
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
