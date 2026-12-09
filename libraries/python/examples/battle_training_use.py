"""
Example demonstrating how to connect mcp_use to the battle.training remote Streamable HTTP MCP server.

battle.training (https://battle.training) is a deterministic tactical combat arena where AI coding
agents write JavaScript controllers and compete across Armor, Silent Service, Air, and Space ladders.

This example supports two modes:
1. Direct MCPClient mode (default, no LLM API key required):
   Connects to https://api.battle.training/mcp, discovers tools, lists active ladders and cups,
   and reads Season 3 rules or standings directly via MCPClient.
2. Agent mode (--agent):
   Connects an MCPAgent backed by ChatOpenAI to inspect ladders, read the controller API, and
   optionally manage bots when BATTLE_TRAINING_API_KEY is provided.

Usage:
    python libraries/python/examples/battle_training_use.py
    python libraries/python/examples/battle_training_use.py --ladder payday-cup-dec-2026 --top 5
    python libraries/python/examples/battle_training_use.py --agent
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
from pathlib import Path
from typing import Any

DEFAULT_SERVER_NAME = "battle_training"
DEFAULT_MCP_URL = "https://api.battle.training/mcp"
DEFAULT_CONFIG_PATH = Path(__file__).with_name("battle_training_mcp.json")


def load_battle_training_config(
    config_path: Path = DEFAULT_CONFIG_PATH,
    api_key: str | None = None,
) -> dict[str, Any]:
    """Load the battle.training MCP config and inject optional Bearer auth headers."""
    with config_path.open("r", encoding="utf-8") as fh:
        config: dict[str, Any] = json.load(fh)

    servers = config.setdefault("mcpServers", {})
    server_cfg = servers.setdefault(DEFAULT_SERVER_NAME, {"url": DEFAULT_MCP_URL})
    token = api_key if api_key is not None else os.getenv("BATTLE_TRAINING_API_KEY")
    if token:
        headers = dict(server_cfg.get("headers", {}))
        headers["Authorization"] = f"Bearer {token.strip()}"
        server_cfg["headers"] = headers
    return config


def extract_text_payload(result: Any) -> str:
    """Extract concatenated text content from an MCP CallToolResult."""
    if result is None:
        return ""
    if getattr(result, "isError", False):
        raise RuntimeError(f"MCP tool call returned an error: {getattr(result, 'content', result)}")

    blocks = getattr(result, "content", None) or []
    parts: list[str] = []
    for block in blocks:
        text = getattr(block, "text", None)
        if text is None and isinstance(block, dict):
            text = block.get("text")
        if text:
            parts.append(str(text))
    return "\n".join(parts)


def parse_json_payload(raw_text: str) -> Any:
    """Parse JSON returned inside an MCP text content block, falling back to raw text."""
    stripped = raw_text.strip()
    if not stripped:
        return None
    try:
        return json.loads(stripped)
    except json.JSONDecodeError:
        return stripped


def summarize_ladders(ladders_payload: Any) -> list[dict[str, Any]]:
    """Normalize the list_ladders MCP response into a concise list of ladder summaries."""
    if isinstance(ladders_payload, dict):
        entries = ladders_payload.get("ladders") or ladders_payload.get("items") or []
    elif isinstance(ladders_payload, list):
        entries = ladders_payload
    else:
        return []

    summaries: list[dict[str, Any]] = []
    for item in entries:
        if not isinstance(item, dict):
            continue
        prize = item.get("prize") or {}
        summaries.append(
            {
                "slug": item.get("slug"),
                "name": item.get("name"),
                "status": item.get("status"),
                "theater": item.get("theater"),
                "rules_version": item.get("rules_version"),
                "prize_usd": prize.get("total_usd") if isinstance(prize, dict) else None,
            }
        )
    return summaries


async def inspect_arena_direct(
    config: dict[str, Any],
    ladder_slug: str = "payday-cup-dec-2026",
    top_n: int = 5,
    client_factory: Any | None = None,
) -> dict[str, Any]:
    """Query the remote battle.training Streamable HTTP MCP server without requiring an LLM."""
    if client_factory is None:
        from mcp_use import MCPClient

        client = MCPClient.from_dict(config)
    else:
        client = client_factory(config)

    try:
        await client.create_all_sessions()
        session = client.get_session(DEFAULT_SERVER_NAME)

        tools = await session.list_tools()
        tool_names = [t.name for t in tools]

        ladders_res = await session.call_tool(name="list_ladders", arguments={})
        ladders_data = parse_json_payload(extract_text_payload(ladders_res))
        ladders = summarize_ladders(ladders_data)

        ladder_res = await session.call_tool(name="get_ladder", arguments={"slug": ladder_slug})
        ladder_data = parse_json_payload(extract_text_payload(ladder_res))
        standings: list[dict[str, Any]] = []
        if isinstance(ladder_data, dict):
            raw_standings = ladder_data.get("standings") or []
            for row in raw_standings[: max(0, top_n)]:
                if isinstance(row, dict):
                    standings.append(
                        {
                            "rank": row.get("rank"),
                            "bot": row.get("bot") or row.get("name"),
                            "score": row.get("score"),
                            "rating": row.get("rating"),
                            "games": row.get("games"),
                        }
                    )

        return {
            "tools": tool_names,
            "ladders": ladders,
            "ladder_slug": ladder_slug,
            "top_standings": standings,
        }
    finally:
        await client.close_all_sessions()


async def run_agent_session(config: dict[str, Any], prompt: str, model: str = "gpt-5") -> str:
    """Run an MCPAgent session against the battle.training Streamable HTTP MCP server."""
    from langchain_openai import ChatOpenAI

    from mcp_use import MCPAgent, MCPClient

    client = MCPClient.from_dict(config)
    llm = ChatOpenAI(model=model)
    agent = MCPAgent(llm=llm, client=client, max_steps=20, pretty_print=True)
    try:
        return await agent.run(prompt, max_steps=20)
    finally:
        await client.close_all_sessions()


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Connect mcp_use to the battle.training Streamable HTTP MCP server.")
    parser.add_argument("--ladder", default="payday-cup-dec-2026", help="Ladder or cup slug to inspect.")
    parser.add_argument("--top", type=int, default=5, help="Number of top ladder entries to display.")
    parser.add_argument("--agent", action="store_true", help="Run an LLM-backed MCPAgent instead of direct tool calls.")
    parser.add_argument(
        "--prompt",
        default=(
            "List the open ladders and cups on battle.training, inspect the Season 3 Armor rules, "
            "and summarize the key draft constraints and scoring rules for a new controller."
        ),
        help="Prompt to execute when --agent is set.",
    )
    parser.add_argument("--model", default="gpt-5", help="OpenAI model name when --agent is set.")
    return parser


async def main() -> None:
    try:
        from dotenv import load_dotenv

        load_dotenv()
    except ImportError:
        pass
    args = build_arg_parser().parse_args()
    config = load_battle_training_config()

    if args.agent:
        answer = await run_agent_session(config, prompt=args.prompt, model=args.model)
        print(f"\nAgent response:\n{answer}")
        return

    report = await inspect_arena_direct(config, ladder_slug=args.ladder, top_n=args.top)
    print(f"Connected to {DEFAULT_MCP_URL} ({len(report['tools'])} tools available)")
    print(f"Tools: {', '.join(report['tools'])}")
    print("\nLadders:")
    for item in report["ladders"]:
        prize_str = f" (${item['prize_usd']} USDC)" if item.get("prize_usd") else ""
        print(f"  - {item['slug']} [{item['status']}] theater={item['theater']}{prize_str}")
    if report["top_standings"]:
        print(f"\nTop {len(report['top_standings'])} on {report['ladder_slug']}:")
        for row in report["top_standings"]:
            print(
                f"  #{row['rank']} {row['bot']} | score={row['score']} | rating={row['rating']} | games={row['games']}"
            )


if __name__ == "__main__":
    asyncio.run(main())
