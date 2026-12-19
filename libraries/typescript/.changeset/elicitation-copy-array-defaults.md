---
"@mcp-use/client": patch
---

Return copies of array defaults from the elicitation helpers `getDefaults`, `applyDefaults` and `acceptWithDefaults`. Editing a returned array, for example by adding the option a user picked, used to change the `default` in the request schema, so later calls returned the edited value.
