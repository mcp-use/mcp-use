import os

from mcp_use import MCPServer

mcp = MCPServer(name="ReconnectServer")


@mcp.tool()
def add(a: int, b: int) -> int:
    """Add two numbers"""
    return a + b


@mcp.tool()
def crash() -> str:
    """Exit the server process"""
    os._exit(1)
    return "unreachable"


if __name__ == "__main__":
    mcp.run(transport="stdio")
