---
"@mcp-use/inspector": patch
---

Inspector: MCP Events subscriptions, the poll loop, the webhook inbox and deliveries now live outside the Events tab, next to the events catalog, so leaving or remounting the tab keeps them and polling continues on other tabs. Loops pause on disconnect or when another server is selected. The Events tab no longer needs a react-router `<Router>`.
