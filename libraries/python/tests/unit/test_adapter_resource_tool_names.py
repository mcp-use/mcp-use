"""Tool names that the adapters build from MCP resource names."""

import re

import pytest
from mcp.types import Resource

from mcp_use.agents.adapters.anthropic import AnthropicMCPAdapter
from mcp_use.agents.adapters.base import sanitize_tool_name
from mcp_use.agents.adapters.langchain_adapter import LangChainAdapter
from mcp_use.agents.adapters.openai import OpenAIMCPAdapter

# "report" and "meeting minutes" in Korean, and a Cyrillic name
RESOURCES = [
    Resource(name="보고서", uri="docs://report"),
    Resource(name="회의록", uri="docs://minutes"),
    Resource(name="отчёт", uri="docs://otchet"),
]
VALID_NAME = re.compile(r"^[A-Za-z0-9_]{1,64}$")


def test_ascii_names_are_unchanged():
    assert sanitize_tool_name("resource_my-report v2") == "resource_my_report_v2"
    assert sanitize_tool_name("resource_" + "a" * 100) == "resource_" + "a" * 55
    assert sanitize_tool_name("My Report", max_length=None, lowercase=True) == "my_report"


def test_non_ascii_names_stay_distinct_and_valid():
    names = [sanitize_tool_name(f"resource_{r.name}") for r in RESOURCES]
    assert len(set(names)) == len(names)
    assert all(VALID_NAME.match(name) for name in names)
    assert all(name.startswith("resource_") for name in names)
    # stable across calls
    assert names == [sanitize_tool_name(f"resource_{r.name}") for r in RESOURCES]


def test_long_non_ascii_name_fits_64_characters():
    name = sanitize_tool_name("resource_" + "a" * 70 + "가")
    assert len(name) <= 64
    assert VALID_NAME.match(name)


@pytest.mark.parametrize("adapter_cls", [OpenAIMCPAdapter, AnthropicMCPAdapter])
def test_each_non_ascii_resource_gets_its_own_tool(adapter_cls):
    adapter = adapter_cls()
    tools = [adapter._convert_resource(resource, connector=None) for resource in RESOURCES]
    names = [tool.get("function", tool)["name"] for tool in tools]

    assert len(set(names)) == len(RESOURCES)
    assert all(VALID_NAME.match(name) for name in names)
    assert set(adapter.tool_executors) == set(names)


def test_langchain_resource_tool_names_are_not_empty():
    adapter = LangChainAdapter()
    names = [adapter._convert_resource(resource, None).name for resource in RESOURCES]

    assert all(names)
    assert len(set(names)) == len(RESOURCES)


def test_google_resource_tool_names_are_distinct():
    pytest.importorskip("google.genai")
    from mcp_use.agents.adapters.google import GoogleMCPAdapter

    adapter = GoogleMCPAdapter()
    names = [adapter._convert_resource(resource, connector=None).name for resource in RESOURCES]

    assert len(set(names)) == len(RESOURCES)
    assert set(adapter.tool_executors) == set(names)
