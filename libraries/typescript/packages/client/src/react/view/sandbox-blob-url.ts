/**
 * MCP Apps sandbox relay shared by ViewRenderer and hosted sandbox routes.
 * Keep this module free of server dependencies for browser bundles.
 */

import type {
  McpUiResourceCsp,
  McpUiResourcePermissions,
} from "./ext-apps-bridge.js";
import type { ViewCspMode } from "./types.js";

type ViewSandboxBlobUrlOptions = {
  cspMode: ViewCspMode;
  permissions?: McpUiResourcePermissions;
  widgetCsp?: McpUiResourceCsp;
};

/** Build a configured HTTP(S) sandbox proxy URL. */
export function buildViewSandboxUrl(
  sandboxDocumentUrl: URL,
  options: ViewSandboxBlobUrlOptions
): URL {
  const url = new URL(sandboxDocumentUrl.href);
  applySandboxSearchParams(url, options);
  return url;
}

function applySandboxSearchParams(
  url: URL,
  options: ViewSandboxBlobUrlOptions
): void {
  const { cspMode, permissions, widgetCsp } = options;
  url.searchParams.set(
    "v",
    JSON.stringify({ cspMode, permissions, widgetCsp })
  );
  url.searchParams.set("csp_mode", cspMode);
  if (permissions && Object.keys(permissions).length > 0) {
    url.searchParams.set("permissions", JSON.stringify(permissions));
  }
  if (widgetCsp && Object.keys(widgetCsp).length > 0) {
    url.searchParams.set("widget_csp", JSON.stringify(widgetCsp));
  }
}

/** Build a blob: sandbox iframe URL (no backend sandbox-proxy route). */
export function buildViewSandboxBlobUrl(
  options: ViewSandboxBlobUrlOptions
): URL {
  const searchUrl = new URL("https://sandbox.invalid/");
  applySandboxSearchParams(searchUrl, options);
  const html = buildSandboxProxyBlobHtml(searchUrl.search);
  return new URL(URL.createObjectURL(new Blob([html], { type: "text/html" })));
}

/** Serialize values for the inline script without allowing a closing script tag. */
function inlineJson(value: string | readonly string[]): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/**
 * Build a relay for a blob, srcdoc, or hosted sandbox document.
 * Cross-origin hosts must be supplied by trusted deployment configuration.
 * Search parameters only configure widget rendering.
 */
export function buildSandboxProxyBlobHtml(
  search: string,
  additionalParentOrigins: readonly string[] = []
): string {
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta
      http-equiv="Content-Security-Policy"
      content="default-src 'self'; img-src * data: blob: 'unsafe-inline'; media-src * blob: data:; font-src * blob: data:; script-src * 'wasm-unsafe-eval' 'unsafe-inline' 'unsafe-eval' blob: data:; style-src * blob: data: 'unsafe-inline'; connect-src * data: blob: about:; frame-src * blob: data: http://localhost:* https://localhost:* http://127.0.0.1:* https://127.0.0.1:*;"
    />
    <title>MCP Apps Sandbox Proxy</title>
    <style>
      html, body { margin: 0; padding: 0; height: 100%; width: 100%; overflow: hidden; }
      * { box-sizing: border-box; }
      iframe { display: block; background-color: transparent; border: 0px none transparent; padding: 0px; width: 100%; height: 100%; }
    </style>
  </head>
  <body>
    <script>
      function sanitizeDomain(domain) {
        if (typeof domain !== "string") return "";
        return domain.replace(/['"<>;]/g, "").trim();
      }

      function buildAllowAttribute(permissions) {
        if (!permissions) return "";
        const allowList = [];
        if (permissions.camera) allowList.push("camera *");
        if (permissions.microphone) allowList.push("microphone *");
        if (permissions.geolocation) allowList.push("geolocation *");
        if (permissions.clipboardWrite) allowList.push("clipboard-write *");
        return allowList.join("; ");
      }

      function buildCSP(csp) {
        if (!csp) {
          return [
            "default-src 'none'",
            "script-src 'unsafe-inline'",
            "style-src 'unsafe-inline'",
            "img-src data:",
            "font-src data:",
            "media-src data:",
            "connect-src 'none'",
            "frame-src 'none'",
            "object-src 'none'",
            "base-uri 'none'",
          ].join("; ");
        }

        const connectDomains = (csp.connectDomains || []).map(sanitizeDomain).filter(Boolean);
        const resourceDomains = (csp.resourceDomains || []).map(sanitizeDomain).filter(Boolean);
        const frameDomains = (csp.frameDomains || []).map(sanitizeDomain).filter(Boolean);
        const baseUriDomains = (csp.baseUriDomains || []).map(sanitizeDomain).filter(Boolean);
        const scriptDirectives = (csp.scriptDirectives || []).filter(function(d) { return typeof d === "string" && d.length > 0; });

        const connectSrc = connectDomains.length > 0 ? connectDomains.join(" ") : "'none'";
        const resourceSrc = resourceDomains.length > 0 ? ["data:", "blob:", ...resourceDomains].join(" ") : "data: blob:";
        const frameSrc = frameDomains.length > 0 ? frameDomains.join(" ") : "'none'";
        const baseUri = baseUriDomains.length > 0 ? baseUriDomains.join(" ") : "'none'";
        const scriptSrcParts = ["'unsafe-inline'", resourceSrc];
        if (scriptDirectives.length > 0) scriptSrcParts.push(scriptDirectives.join(" "));

        return [
          "default-src 'none'",
          "script-src " + scriptSrcParts.join(" "),
          "style-src 'unsafe-inline' " + resourceSrc,
          "img-src " + resourceSrc,
          "font-src " + resourceSrc,
          "media-src " + resourceSrc,
          "connect-src " + connectSrc,
          "frame-src " + frameSrc,
          "object-src 'none'",
          "base-uri " + baseUri,
        ].join("; ");
      }

      function buildViolationListenerScript() {
        return \`<script>
document.addEventListener('securitypolicyviolation', function(e) {
  var violation = {
    type: 'mcp-apps:csp-violation',
    directive: e.violatedDirective,
    blockedUri: e.blockedURI,
    sourceFile: e.sourceFile || null,
    lineNumber: e.lineNumber || null,
    columnNumber: e.columnNumber || null,
    effectiveDirective: e.effectiveDirective,
    originalPolicy: e.originalPolicy,
    disposition: e.disposition,
    timestamp: Date.now()
  };
  console.warn('[MCP Apps CSP Violation]', violation.directive, ':', violation.blockedUri);
  window.parent.postMessage(violation, '*');
});

function serializeConsoleArgs(args) {
  try {
    return Array.from(args || []).map(function(arg) {
      if (arg instanceof Error) {
        return {
          type: 'Error',
          message: arg.message,
          stack: arg.stack,
          name: arg.name,
        };
      }
      if (typeof arg === 'object' && arg !== null) {
        try {
          return JSON.parse(JSON.stringify(arg));
        } catch (e) {
          return String(arg);
        }
      }
      return arg;
    });
  } catch (e) {
    return [String(args)];
  }
}

function sendConsoleToParent(level, args) {
  try {
    window.parent.postMessage({
      type: 'iframe-console-log',
      level: level,
      args: serializeConsoleArgs(args),
      timestamp: new Date().toISOString(),
      url: window.location.href,
    }, '*');
  } catch (e) {}
}

var originalConsoleError = console.error.bind(console);
console.error = function() {
  var args = Array.from(arguments);
  originalConsoleError.apply(console, args);
  sendConsoleToParent('error', args);
};

window.addEventListener('error', function(event) {
  sendConsoleToParent('error', [{
    message: event.message,
    filename: event.filename,
    lineno: event.lineno,
    colno: event.colno,
    error: event.error ? {
      message: event.error.message,
      stack: event.error.stack,
      name: event.error.name,
    } : null,
  }]);
});

window.addEventListener('unhandledrejection', function(event) {
  sendConsoleToParent('error', [{
    message: 'Unhandled Promise Rejection',
    reason: event.reason ? String(event.reason) : 'Unknown',
    error: event.reason instanceof Error ? {
      message: event.reason.message,
      stack: event.reason.stack,
      name: event.reason.name,
    } : null,
  }]);
});
</\` + \`script>\`;
      }

      function injectCSP(html, cspValue) {
        const cspMeta = '<meta http-equiv="Content-Security-Policy" content="' + cspValue + '">';
        const violationListener = buildViolationListenerScript();
        const injection = cspMeta + violationListener;

        if (html.includes("<head>")) {
          return html.replace("<head>", "<head>" + injection);
        } else if (html.includes("<HEAD>")) {
          return html.replace("<HEAD>", "<HEAD>" + injection);
        } else if (html.includes("<html>")) {
          return html.replace("<html>", "<html><head>" + injection + "</head>");
        } else if (html.includes("<HTML>")) {
          return html.replace("<HTML>", "<HTML><head>" + injection + "</head>");
        } else if (html.includes("<!DOCTYPE") || html.includes("<!doctype")) {
          return html.replace(/(<!DOCTYPE[^>]*>|<!doctype[^>]*>)/i, "$1<head>" + injection + "</head>");
        } else {
          return injection + html;
        }
      }

      // window.origin includes the inherited origin of a srcdoc relay.
      const parentOrigins = new Set([window.origin, ...${inlineJson(additionalParentOrigins)}]);
      let parentOrigin;
      const query = new URLSearchParams(${inlineJson(search)});
      const queryCspMode = query.get("csp_mode") || "permissive";
      let queryPermissions = null;
      let queryWidgetCsp = null;
      try {
        const rawPerm = query.get("permissions");
        if (rawPerm) queryPermissions = JSON.parse(rawPerm);
      } catch (e) {}
      try {
        const rawCsp = query.get("widget_csp");
        if (rawCsp) queryWidgetCsp = JSON.parse(rawCsp);
      } catch (e) {}

      const inner = document.createElement("iframe");
      inner.style = "width:100%; height:100%; border:none;";
      const sandboxFlags = ["allow-scripts", "allow-same-origin", "allow-forms"];
      inner.setAttribute("sandbox", sandboxFlags.join(" "));
      document.body.appendChild(inner);

      window.addEventListener("message", (event) => {
        if (event.source === window.parent) {
          if (event.origin === "null" || !parentOrigins.has(event.origin)) return;
          if (parentOrigin && event.origin !== parentOrigin) return;
          parentOrigin = event.origin;
          if (event.data && event.data.method === "ui/notifications/sandbox-resource-ready") {
            const params = event.data.params || {};
            const html = params.html;
            const sandbox = params.sandbox;
            // Prefer message csp when present; fall back to URL widget_csp
            const csp = params.csp != null ? params.csp : queryWidgetCsp;
            const permissions = params.permissions != null ? params.permissions : queryPermissions;
            const permissive =
              typeof params.permissive === "boolean"
                ? params.permissive
                : queryCspMode === "permissive";
            if (typeof sandbox === "string") {
              const requested = sandbox.toLowerCase().split(/\\s+/);
              inner.setAttribute("sandbox", sandboxFlags.filter(flag => requested.includes(flag)).join(" "));
            }
            const allowAttribute = buildAllowAttribute(permissions);
            if (allowAttribute) {
              inner.setAttribute("allow", allowAttribute);
            }
            if (typeof html === "string") {
              if (permissive) {
                const permissiveCsp = [
                  "default-src * 'unsafe-inline' 'unsafe-eval' data: blob: filesystem: about:",
                  "script-src * 'unsafe-inline' 'unsafe-eval' data: blob:",
                  "style-src * 'unsafe-inline' data: blob:",
                  "img-src * data: blob: https: http:",
                  "media-src * data: blob: https: http:",
                  "font-src * data: blob: https: http:",
                  "connect-src * data: blob: https: http: ws: wss: about:",
                  "frame-src * data: blob: https: http: about:",
                  "object-src * data: blob:",
                  "base-uri *",
                  "form-action *",
                ].join("; ");
                const processedHtml = injectCSP(html, permissiveCsp);
                inner.srcdoc = processedHtml;
              } else {
                const cspValue = buildCSP(csp);
                const processedHtml = injectCSP(html, cspValue);
                inner.srcdoc = processedHtml;
              }
            }
          } else {
            if (inner && inner.contentWindow) {
              inner.contentWindow.postMessage(event.data, "*");
            }
          }
        } else if (parentOrigin && event.source === inner.contentWindow) {
          window.parent.postMessage(event.data, parentOrigin);
        }
      });

      // Only the empty ready signal precedes the first verified host message.
      window.parent.postMessage({
        jsonrpc: "2.0",
        method: "ui/notifications/sandbox-proxy-ready",
        params: {},
      }, "*");
    </script>
  </body>
</html>`;
}
