"""Function names that the adapters build from MCP tool and prompt names."""

import asyncio
import re

import pytest
from mcp.types import Prompt, Tool

from mcp_use.agents.adapters.anthropic import AnthropicMCPAdapter
from mcp_use.agents.adapters.base import provider_tool_name
from mcp_use.agents.adapters.openai import OpenAIMCPAdapter

# OpenAI and Anthropic reject any other function name with a 400.
PROVIDER_NAME = re.compile(r"^[a-zA-Z0-9_-]{1,64}$")
SCHEMA = {"type": "object", "properties": {}}

TOOLS = [
    Tool(name="github.search_issues", inputSchema=SCHEMA),
    Tool(name="날씨 조회", inputSchema=SCHEMA),  # "weather lookup"
    Tool(name="환율 조회", inputSchema=SCHEMA),  # "exchange-rate lookup"
    Tool(name="get-weather", inputSchema=SCHEMA),
]
PROMPTS = [Prompt(name="Code Review"), Prompt(name="요약")]  # "summary"


class RecordingConnector:
    def __init__(self):
        self.calls = []

    async def call_tool(self, name, arguments):
        self.calls.append(("tool", name))

    async def get_prompt(self, name, arguments):
        self.calls.append(("prompt", name))


def _name(converted):
    return converted.get("function", converted)["name"]


def test_valid_names_are_unchanged():
    assert provider_tool_name("get-weather") == "get-weather"
    assert provider_tool_name("search_v2") == "search_v2"


def test_invalid_names_become_provider_safe():
    assert provider_tool_name("github.search_issues") == "github_search_issues"
    assert PROVIDER_NAME.match(provider_tool_name("날씨 조회"))
    assert provider_tool_name("날씨 조회") != provider_tool_name("환율 조회")
    assert PROVIDER_NAME.match(provider_tool_name("..."))
    # a name with no ASCII letters left still starts with a letter
    assert provider_tool_name("날씨 조회").startswith("tool_")
    # a collision with a name already in use gets a hash suffix
    assert provider_tool_name("a.b", taken={"a_b"}) != "a_b"


@pytest.mark.parametrize("adapter_cls", [OpenAIMCPAdapter, AnthropicMCPAdapter])
def test_tool_and_prompt_names_are_accepted_by_the_provider(adapter_cls):
    adapter = adapter_cls()
    connector = RecordingConnector()
    names = [_name(adapter._convert_tool(tool, connector)) for tool in TOOLS]
    names += [_name(adapter._convert_prompt(prompt, connector)) for prompt in PROMPTS]

    assert all(PROVIDER_NAME.match(name) for name in names), names
    assert len(set(names)) == len(names)
    assert set(adapter.tool_executors) == set(names)
    assert "get-weather" in names


@pytest.mark.parametrize("adapter_cls", [OpenAIMCPAdapter, AnthropicMCPAdapter])
def test_executors_call_the_server_with_the_original_name(adapter_cls):
    adapter = adapter_cls()
    connector = RecordingConnector()
    tool_name = _name(adapter._convert_tool(TOOLS[1], connector))
    prompt_name = _name(adapter._convert_prompt(PROMPTS[0], connector))

    asyncio.run(adapter.tool_executors[tool_name]())
    asyncio.run(adapter.tool_executors[prompt_name]())

    assert connector.calls == [("tool", "날씨 조회"), ("prompt", "Code Review")]


def test_google_tool_names_are_valid():
    pytest.importorskip("google.genai")
    from mcp_use.agents.adapters.google import GoogleMCPAdapter

    adapter = GoogleMCPAdapter()
    names = [adapter._convert_tool(tool, RecordingConnector()).name for tool in TOOLS]

    assert all(PROVIDER_NAME.match(name) for name in names)
    assert set(adapter.tool_executors) == set(names)
