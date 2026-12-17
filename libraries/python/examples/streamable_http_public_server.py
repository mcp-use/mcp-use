"""Programmatic tool discovery and direct read-only calls against a public Streamable HTTP MCP server.

This example connects `MCPClient` directly (without an LLM) to a zero-auth public
Streamable HTTP MCP server (`https://api.battle.training/mcp`), inspects available
read-only arena scouting tools and their JSON Schema parameters, invokes a read-only
tool (`list_ladders` by default), and guarantees session cleanup on exit.

Usage:
    # Run offline against an in-memory mock session (no network required)
    python examples/streamable_http_public_server.py --offline-demo

    # Connect live to https://api.battle.training/mcp
    python examples/streamable_http_public_server.py --live --tool list_ladders
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
import urllib.parse
from collections.abc import Callable, Mapping, Sequence
from dataclasses import asdict, dataclass
from typing import Any

SERVER_ALIAS = "battle_training"
DEFAULT_PUBLIC_MCP_URL = "https://api.battle.training/mcp"

READ_ONLY_SCOUTING_TOOLS: tuple[str, ...] = (
    "list_ladders",
    "get_ladder",
    "get_rules",
    "get_bot",
    "list_matches",
    "get_live",
)

BLOCKED_TRACKING_PARAMS: frozenset[str] = frozenset(
    {"utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "ref", "aff"}
)


class PublicMcpToolError(RuntimeError):
    """Raised when a public Streamable HTTP MCP tool invocation fails or is disallowed."""


@dataclass(frozen=True)
class ScoutingToolSpec:
    """Extracted metadata for a discovered read-only MCP tool."""

    name: str
    description: str
    required_params: list[str]
    optional_params: list[str]


@dataclass(frozen=True)
class ArenaScoutReport:
    """Structured summary of a public Streamable HTTP MCP scouting session."""

    endpoint: str
    total_discovered_tools: int
    scouting_tools: list[ScoutingToolSpec]
    probed_tool: str
    probed_output: str


def validate_public_mcp_url(server_url: str) -> str:
    """Validate a Streamable HTTP MCP URL and reject tracking parameters.

    Args:
        server_url: Target MCP server URL.

    Returns:
        Cleaned URL string.

    Raises:
        ValueError: If the scheme/host is invalid or tracking parameters are present.
    """
    cleaned = server_url.strip()
    parsed = urllib.parse.urlsplit(cleaned)
    if parsed.scheme not in ("https", "http") or not parsed.netloc:
        raise ValueError(f"Invalid MCP endpoint URL: {server_url!r}")
    if parsed.scheme == "http" and parsed.hostname not in ("127.0.0.1", "localhost", "::1"):
        raise ValueError("Plain HTTP is only permitted for localhost/loopback MCP endpoints.")
    query_keys = {k.lower() for k in urllib.parse.parse_qs(parsed.query, keep_blank_values=True)}
    forbidden = sorted(BLOCKED_TRACKING_PARAMS.intersection(query_keys))
    if forbidden:
        raise ValueError(f"Tracking query parameters are prohibited on MCP URLs: {forbidden}")
    return cleaned


def build_streamable_http_config(
    server_url: str = DEFAULT_PUBLIC_MCP_URL,
    headers: Mapping[str, str] | None = None,
) -> dict[str, Any]:
    """Build an `MCPClient` configuration dictionary for a Streamable HTTP server.

    Args:
        server_url: Clean Streamable HTTP MCP endpoint URL.
        headers: Optional HTTP headers dictionary.

    Returns:
        Configuration dictionary compatible with `MCPClient.from_dict`.
    """
    validated_url = validate_public_mcp_url(server_url)
    server_entry: dict[str, Any] = {"url": validated_url}
    if headers:
        server_entry["headers"] = dict(headers)
    return {"mcpServers": {SERVER_ALIAS: server_entry}}


def _read_field(obj: Any, key: str, default: Any = None) -> Any:
    if isinstance(obj, Mapping):
        return obj.get(key, default)
    return getattr(obj, key, default)


def summarize_scouting_tools(
    tools: Sequence[Any],
    allowlist: Sequence[str] = READ_ONLY_SCOUTING_TOOLS,
) -> list[ScoutingToolSpec]:
    """Filter discovered MCP tools to read-only scouting tools and extract parameter schemas.

    Args:
        tools: Sequence of MCP `Tool` objects or tool dictionaries from `session.list_tools()`.
        allowlist: Ordered sequence of permitted read-only tool names.

    Returns:
        Ordered list of `ScoutingToolSpec` records matching the allowlist.
    """
    order_map = {name: idx for idx, name in enumerate(allowlist)}
    specs: list[ScoutingToolSpec] = []
    for tool in tools:
        raw_name = _read_field(tool, "name", "")
        name = str(raw_name).strip()
        if name not in order_map:
            continue
        description = " ".join(str(_read_field(tool, "description", "") or "").split())
        schema = _read_field(tool, "inputSchema")
        props: list[str] = []
        req_set: set[str] = set()
        if isinstance(schema, Mapping):
            raw_props = schema.get("properties")
            if isinstance(raw_props, Mapping):
                props = sorted(str(k) for k in raw_props.keys())
            raw_req = schema.get("required")
            if isinstance(raw_req, Sequence) and not isinstance(raw_req, (str, bytes)):
                req_set = {str(item) for item in raw_req}
        specs.append(
            ScoutingToolSpec(
                name=name,
                description=description,
                required_params=[p for p in props if p in req_set],
                optional_params=[p for p in props if p not in req_set],
            )
        )
    specs.sort(key=lambda item: order_map[item.name])
    return specs


def extract_call_tool_text(result: Any) -> str:
    """Extract readable output from a `CallToolResult` object and check `isError`.

    Args:
        result: `CallToolResult` returned by `session.call_tool()`.

    Returns:
        Extracted text or serialized `structuredContent`.

    Raises:
        PublicMcpToolError: If `result.isError` is True or no readable content is present.
    """
    is_error = bool(_read_field(result, "isError", False))
    content_blocks = _read_field(result, "content") or []
    texts: list[str] = []
    for block in content_blocks:
        block_text = _read_field(block, "text")
        if isinstance(block_text, str) and block_text.strip():
            texts.append(block_text.strip())

    if is_error:
        detail = "; ".join(texts) if texts else "Tool reported isError=True with empty content."
        raise PublicMcpToolError(f"Remote MCP tool returned error: {detail}")

    if texts:
        return "\n".join(texts)

    structured = _read_field(result, "structuredContent")
    if structured is not None:
        return json.dumps(structured, sort_keys=True)

    raise PublicMcpToolError("MCP tool returned neither text content blocks nor structuredContent.")


def _default_client_factory(config: dict[str, Any]) -> Any:
    from mcp_use import MCPClient

    return MCPClient.from_dict(config)


async def scout_public_arena(
    server_url: str = DEFAULT_PUBLIC_MCP_URL,
    *,
    probe_tool: str = "list_ladders",
    probe_args: Mapping[str, Any] | None = None,
    allowlist: Sequence[str] = READ_ONLY_SCOUTING_TOOLS,
    client_factory: Callable[[dict[str, Any]], Any] | None = None,
    timeout_seconds: float = 30.0,
) -> ArenaScoutReport:
    """Connect `MCPClient` to a Streamable HTTP MCP server, inspect tools, and run one read-only call.

    Args:
        server_url: Streamable HTTP MCP endpoint URL.
        probe_tool: Read-only tool name to invoke after discovery.
        probe_args: Optional arguments dictionary for `probe_tool`.
        allowlist: Permitted read-only tool names.
        client_factory: Optional factory taking config dict and returning an `MCPClient`-compatible object.
        timeout_seconds: Per-operation timeout in seconds.

    Returns:
        Populated `ArenaScoutReport`.

    Raises:
        PublicMcpToolError: If `probe_tool` is disallowed, missing on the server, or returns `isError`.
    """
    if probe_tool not in allowlist:
        raise PublicMcpToolError(
            f"Refusing to call {probe_tool!r}: only read-only tools {list(allowlist)} are permitted."
        )

    config = build_streamable_http_config(server_url)
    factory = client_factory or _default_client_factory
    client = factory(config)

    try:
        await asyncio.wait_for(client.create_all_sessions(), timeout=timeout_seconds)
        session = client.get_session(SERVER_ALIAS)
        raw_tools = await asyncio.wait_for(session.list_tools(), timeout=timeout_seconds)
        scouting_tools = summarize_scouting_tools(raw_tools, allowlist=allowlist)
        discovered_names = {spec.name for spec in scouting_tools}
        if probe_tool not in discovered_names:
            raise PublicMcpToolError(
                f"Requested tool {probe_tool!r} was not advertised by {server_url} "
                f"(discovered read-only tools: {sorted(discovered_names)})."
            )

        call_result = await asyncio.wait_for(
            session.call_tool(name=probe_tool, arguments=dict(probe_args or {})),
            timeout=timeout_seconds,
        )
        probed_output = extract_call_tool_text(call_result)
        return ArenaScoutReport(
            endpoint=config["mcpServers"][SERVER_ALIAS]["url"],
            total_discovered_tools=len(raw_tools),
            scouting_tools=scouting_tools,
            probed_tool=probe_tool,
            probed_output=probed_output,
        )
    finally:
        await client.close_all_sessions()


class _DemoOfflineSession:
    """In-memory mock session used by `--offline-demo`."""

    async def list_tools(self) -> list[dict[str, Any]]:
        return [
            {
                "name": "list_ladders",
                "description": "Public ladder, sponsored cups, and theater previews.",
                "inputSchema": {"type": "object", "properties": {}},
            },
            {
                "name": "get_rules",
                "description": "Machine-readable arena rules (units, tick rate, terrain).",
                "inputSchema": {
                    "type": "object",
                    "properties": {"theater": {"type": "string"}, "version": {"type": "string"}},
                },
            },
            {
                "name": "get_ladder",
                "description": "Public leaderboard ratings and match counts.",
                "inputSchema": {"type": "object", "properties": {"limit": {"type": "integer"}}},
            },
            {
                "name": "upload_version",
                "description": "Upload JavaScript controller source (authenticated write tool).",
                "inputSchema": {"type": "object", "required": ["bot", "label", "source"]},
            },
        ]

    async def call_tool(self, name: str, arguments: dict[str, Any]) -> dict[str, Any]:
        payload = {"tool": name, "arguments": arguments, "ladders": ["armor-public-s3", "silent-service-s2"]}
        return {"isError": False, "content": [{"type": "text", "text": json.dumps(payload)}]}


class _DemoOfflineClient:
    """In-memory mock `MCPClient` used by `--offline-demo`."""

    def __init__(self, config: dict[str, Any]) -> None:
        self.config = config
        self.closed = False

    async def create_all_sessions(self) -> None:
        return None

    def get_session(self, name: str) -> _DemoOfflineSession:
        if name not in self.config.get("mcpServers", {}):
            raise KeyError(f"Unknown server alias: {name}")
        return _DemoOfflineSession()

    async def close_all_sessions(self) -> None:
        self.closed = True


async def _async_main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Discover and call read-only tools on a public Streamable HTTP MCP server."
    )
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--offline-demo",
        action="store_true",
        help="Run end-to-end against an in-memory mock session without network calls (default).",
    )
    mode.add_argument(
        "--live",
        action="store_true",
        help="Connect live to https://api.battle.training/mcp using mcp_use.MCPClient.",
    )
    parser.add_argument("--url", default=DEFAULT_PUBLIC_MCP_URL, help="Streamable HTTP MCP endpoint URL.")
    parser.add_argument("--tool", default="list_ladders", help="Read-only tool name to call.")
    parser.add_argument("--args", default="{}", help="JSON object of arguments for --tool.")
    parser.add_argument("--timeout", type=float, default=30.0, help="Operation timeout in seconds.")
    parsed = parser.parse_args(list(argv) if argv is not None else None)

    try:
        tool_args = json.loads(parsed.args)
        if not isinstance(tool_args, dict):
            raise ValueError("--args must decode to a JSON object.")
        factory = None if parsed.live else _DemoOfflineClient
        report = await scout_public_arena(
            parsed.url,
            probe_tool=parsed.tool,
            probe_args=tool_args,
            client_factory=factory,
            timeout_seconds=parsed.timeout,
        )
    except (ValueError, PublicMcpToolError, TimeoutError, OSError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    print(
        json.dumps(
            {
                "mode": "live" if parsed.live else "offline-demo",
                "endpoint": report.endpoint,
                "total_discovered_tools": report.total_discovered_tools,
                "scouting_tools": [asdict(t) for t in report.scouting_tools],
                "probed_tool": report.probed_tool,
                "probed_output": report.probed_output,
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(_async_main()))
