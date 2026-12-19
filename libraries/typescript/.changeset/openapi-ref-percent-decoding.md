---
"mcp-use": patch
---

`MCPServer.fromOpenAPI()` now percent-decodes the segments of a local `$ref` before looking them up, as RFC 6901 requires for a JSON Pointer in a URI fragment. A ref such as `#/paths/~1pets~1%7BpetId%7D/get` or `#/components/parameters/Page%20Size` previously resolved to nothing, so the path item, operation, parameter or schema it pointed at was silently dropped from the generated tools.
