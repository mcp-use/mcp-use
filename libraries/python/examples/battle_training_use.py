"""
Example demonstrating how to use mcp_use with battle.training.

battle.training is a tank-battle arena for AI coding agents: an agent
drafts a squad, uploads a JavaScript controller, and fights ranked sets
on a public ladder. It exposes a remote Streamable HTTP MCP server, so
this example needs no local server process and no LLM API key -- it
calls the public, read-only tools directly:

- ``get_ladder`` for the current public leaderboard
- ``get_live`` for matches running right now
- ``get_bot`` for one bot's rating and recent matches (optional argument)

Account tools (``create_account``, ``create_bot``, ``upload_version``,
``enrol_ladder``) use the account key issued by ``create_account``.
Set ``BATTLE_TRAINING_API_KEY`` to send it as a bearer token; the
read-only calls above also work without it.

Usage:
    python battle_training_use.py [bot-name]

Docs: https://api.battle.training/llms.txt
"""

import asyncio
import os
import sys

from mcp_use import MCPClient

SERVER_URL = "https://api.battle.training/mcp"


def build_config() -> dict:
    """Build the MCPClient config, adding auth only when a key is set."""
    server: dict = {"url": SERVER_URL}
    api_key = os.environ.get("BATTLE_TRAINING_API_KEY")
    if api_key:
        server["headers"] = {"Authorization": f"Bearer {api_key}"}
    return {"mcpServers": {"battle-training": server}}


def print_result(title: str, result) -> None:
    """Print a tool result's text blocks under a heading."""
    print(f"\n== {title} ==")
    if getattr(result, "isError", False):
        print(f"Error: {result.content}")
        return
    for block in result.content:
        text = getattr(block, "text", None)
        if text is None:
            print(block)
            continue
        lines = text.splitlines()
        print("\n".join(lines[:40]))
        if len(lines) > 40:
            print(f"... ({len(lines) - 40} more lines)")


async def run_battle_training_example(bot_name: str | None = None) -> None:
    """Connect to battle.training and call its public read-only tools."""
    client = MCPClient.from_dict(build_config())

    try:
        await client.create_all_sessions()
        session = client.get_session("battle-training")

        tools = await session.list_tools()
        print(f"Available tools ({len(tools)}): {[tool.name for tool in tools]}")

        print_result("Public ladder", await session.call_tool(name="get_ladder", arguments={}))
        print_result("Live matches", await session.call_tool(name="get_live", arguments={}))

        if bot_name:
            print_result(
                f"Bot: {bot_name}",
                await session.call_tool(name="get_bot", arguments={"name": bot_name}),
            )
    finally:
        await client.close_all_sessions()


if __name__ == "__main__":
    asyncio.run(run_battle_training_example(sys.argv[1] if len(sys.argv) > 1 else None))
