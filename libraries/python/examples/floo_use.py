"""
Example demonstrating how to use mcp_use with Floo.

This example shows how to connect an LLM to Floo's remote MCP server
to build and run production web apps: hosting, Postgres, auth,
scheduled jobs and storage, managed through MCP.

Floo's MCP server is remote (Streamable HTTP), so there is nothing to
install or run locally. Before running this example:

1. Get a Floo API key and set it in a .env file:

       FLOO_KEY=your_floo_api_key

   OAuth is also supported; see the OAuth client examples in
   client/ for connecting with OAuth credentials instead.

2. Run the example:

       python floo_use.py

Special thanks to https://getfloo.com for the server.
Docs: https://getfloo.com/docs/guides/mcp
"""

import asyncio
import os

from dotenv import load_dotenv
from langchain_anthropic import ChatAnthropic

from mcp_use import MCPAgent, MCPClient


async def run_floo_example():
    """Run an example using the Floo MCP server."""
    # Load environment variables
    load_dotenv()

    floo_key = os.environ["FLOO_KEY"]

    # Floo is a remote server: point MCPClient at its URL and pass the
    # API key as a Bearer token via "auth" (a string token is sent as
    # an Authorization: Bearer header by the HTTP connector).
    config = {
        "mcpServers": {
            "floo": {
                "url": "https://api.getfloo.com/mcp",
                "auth": floo_key,
            }
        }
    }

    # Create MCPClient from the config
    client = MCPClient.from_dict(config)

    # Create LLM
    llm = ChatAnthropic(model="claude-sonnet-4-5")

    # Create agent with the client
    agent = MCPAgent(llm=llm, client=client, max_steps=30, pretty_print=True)

    # Run a query to create and deploy an app on Floo
    result = await agent.run(
        "List my Floo organizations and apps. Then create a new app "
        "called 'hello-floo' and deploy a simple hello-world page to "
        "it. Show me the app and its latest deploy status.",
        max_steps=30,
    )
    print(f"\nResult: {result}")


if __name__ == "__main__":
    asyncio.run(run_floo_example())
