#!/usr/bin/env node
/**
 * Generate Cloud API types and the fake Cloud's route map.
 *
 *   pnpm --filter @mcp-use/cli generate:cloud-client <openapi.json>
 *
 * The document is an input only. Only the operations below and their
 * referenced schemas reach the type generator; no spec snapshot or client
 * runtime is written. Review generated types before committing them.
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import openapiTS, { astToString } from "openapi-typescript";
import { format } from "prettier";

const PACKAGE_DIR = fileURLToPath(new URL("../", import.meta.url));
const input = process.argv[2];
if (input === undefined) {
  console.error(
    "Usage: pnpm --filter @mcp-use/cli generate:cloud-client <openapi.json>"
  );
  process.exit(2);
}
const OUTPUT = `${PACKAGE_DIR}src/cloud/api/generated`;
const ROUTES = `${PACKAGE_DIR}tests/helpers/cloud-routes.gen.ts`;

/** Add an operation in the same change as the command that calls it. */
const OPERATIONS = [
  "GET /api/auth/get-session",
  "POST /api/auth/api-key/create",
  "POST /api/auth/api-key/delete",
  "GET /api/v1/organizations",
  "GET /api/v1/user-preferences",
  "GET /api/v1/deployments",
  "POST /api/v1/deployments",
  "GET /api/v1/deployments/{id}",
  "GET /api/v1/deployments/{id}/build-logs",
  "GET /api/v1/deployments/{id}/logs",
  "GET /api/v1/servers",
  "GET /api/v1/servers/{id}",
  "GET /api/v1/servers/{id}/analytics/catalog",
  "POST /api/v1/servers/{id}/analytics/sql",
  "POST /api/v1/servers",
  "PATCH /api/v1/servers/{id}",
  "POST /api/v1/servers/{id}/source",
  "GET /api/v1/github/installations",
  "POST /api/v1/github/installations/{installationId}/repos",
  "GET /api/v1/github/installations/{installationId}/repos/{owner}/{repo}/access",
  "GET /api/v1/servers/{id}/env-variables",
  "POST /api/v1/servers/{id}/env-variables",
  "PATCH /api/v1/servers/{id}/env-variables/{varId}",
  "GET /api/v1/servers/{id}/logs",
  "POST /api/v1/deployments/{id}/activate",
  "POST /api/v1/deployments/{id}/stop",
  "DELETE /api/v1/deployments/{id}",
  "DELETE /api/v1/servers/{id}",
  "DELETE /api/v1/servers/{id}/env-variables/{varId}",
  "PUT /api/v1/servers/{id}/repository",
  "DELETE /api/v1/servers/{id}/repository",
  "PATCH /api/v1/servers/{id}/gateway/ip-access",
  "POST /api/auth/organization/create",
  "POST /api/auth/organization/update",
  "POST /api/v1/organizations/{id}/logo",
  "GET /api/v1/servers/{id}/alerts/options",
  "GET /api/v1/servers/{id}/alerts/rules",
  "POST /api/v1/servers/{id}/alerts/rules",
  "GET /api/v1/servers/{id}/alerts/rules/{ruleId}",
  "PUT /api/v1/servers/{id}/alerts/rules/{ruleId}",
  "DELETE /api/v1/servers/{id}/alerts/rules/{ruleId}",
  "GET /api/v1/organizations/{id}/members",
  "GET /api/v1/organizations/{id}/profiles",
  "GET /api/v1/organizations/{id}/invitations",
  "POST /api/v1/organizations/{id}/invitations",
  "POST /api/v1/organizations/{id}/invitations/{invitationId}/cancel",
  "GET /api/v1/servers/{id}/domain/status",
  "POST /api/v1/servers/{id}/domain/request",
  "POST /api/v1/servers/{id}/domain/verify",
  "DELETE /api/v1/servers/{id}/domain",
  "GET /api/v1/github/connect-url",
  "GET /api/v1/github/installations/{installationId}/repos",
  "GET /api/v1/models",
  "GET /api/v1/server-evals/{serverId}/suites",
  "POST /api/v1/server-evals/{serverId}/suites",
  "PATCH /api/v1/server-evals/{serverId}/suites/{suiteId}",
  "DELETE /api/v1/server-evals/{serverId}/suites/{suiteId}",
  "POST /api/v1/server-evals/{serverId}/suites/{suiteId}/migrate",
  "POST /api/v1/server-evals/{serverId}/suites/{suiteId}/runs",
  "GET /api/v1/server-evals/{serverId}/runs",
  "GET /api/v1/server-evals/{serverId}/runs/{runId}",
  "POST /api/v1/server-evals/{serverId}/runs/{runId}/cancel",
  "GET /api/v1/server-evals/{serverId}/runtime-options",
  // Events (PLAN.md §11.4; contract in src/cloud/events/contract.ts).
  "GET /api/v1/servers/{id}/events/status",
  "GET /api/v1/servers/{id}/events/catalog",
  "GET /api/v1/servers/{id}/events/subscriptions",
  "GET /api/v1/servers/{id}/events/subscriptions/{subId}",
  "GET /api/v1/servers/{id}/events/deliveries",
  "GET /api/v1/servers/{id}/events/dead-letters",
  "POST /api/v1/servers/{id}/events/dead-letters/{deadLetterId}:redeliver",
  "POST /api/v1/servers/{id}/events/revoke",
  "POST /api/v1/servers/{id}/events/emit",
  "POST /api/v1/servers/{id}/events/purge",
  "GET /api/v1/servers/{id}/events/egress",
];

/**
 * Success fields needed by the CLI, as dotted paths (`items[].id` steps
 * into an array). Unlisted operations retain their full success response.
 * This limits generated declarations; it does not filter HTTP responses.
 */
const RESPONSE_FIELDS = {
  "GET /api/auth/get-session": ["user.email"],
  "POST /api/auth/api-key/create": ["id", "key", "name"],
  "POST /api/auth/api-key/delete": ["success"],
  // Names a run's profile in evals output; never its secrets.
  "GET /api/v1/organizations/{id}/profiles": [
    "items[].id",
    "items[].label",
    "items[].account",
  ],
  "GET /api/v1/organizations": [
    "organizations[].id",
    "organizations[].name",
    "organizations[].slug",
    "organizations[].role",
  ],
  "GET /api/v1/user-preferences": ["defaultOrganizationId"],
  "GET /api/v1/servers": [
    "items[].id",
    "items[].slug",
    "items[].name",
    "items[].organizationId",
    "total",
    "limit",
    "skip",
    "items[].status",
    "items[].mcpUrl",
    "items[].dashboardUrl",
  ],
  "GET /api/v1/servers/{id}": [
    "id",
    "slug",
    "name",
    "organizationId",
    "isExternal",
    "connectedRepository.isManaged",
    "connectedRepository.productionBranch",
    "description",
    "status",
    "mcpUrl",
    "dashboardUrl",
    "publicRoutingMode",
    "region",
    "activeDeploymentId",
    "connectedRepository.repoFullName",
    "connectedRepository.githubInstallationId",
    "connectedRepository.watchPaths",
    "connectedRepository.deployBranchPatterns",
    "connectedRepository.waitForCi",
  ],
  "POST /api/v1/servers": ["server.id", "server.slug", "deploymentId"],
  "PATCH /api/v1/servers/{id}": [
    "id",
    "slug",
    "name",
    "organizationId",
    "description",
    "status",
    "mcpUrl",
    "dashboardUrl",
    "publicRoutingMode",
    "region",
    "activeDeploymentId",
    "connectedRepository.repoFullName",
    "connectedRepository.productionBranch",
    "connectedRepository.githubInstallationId",
    "connectedRepository.watchPaths",
    "connectedRepository.deployBranchPatterns",
    "connectedRepository.waitForCi",
  ],
  "POST /api/v1/servers/{id}/source": ["commitSha"],
  "GET /api/v1/github/installations": [
    "installations[].id",
    "installations[].installationId",
    "installations[].account.login",
    "installations[].account.type",
    "installations[].organizationId",
    "installations[].isActive",
    "installations[].account",
  ],
  "GET /api/v1/servers/{id}/env-variables": [
    "[].id",
    "[].key",
    "[].branch",
    "[].environments",
    "[].serverId",
    "[].phase",
    "[].sensitive",
    "[].createdAt",
    "[].updatedAt",
  ],
  "POST /api/v1/servers/{id}/env-variables": [
    "id",
    "serverId",
    "key",
    "environments",
    "phase",
    "sensitive",
    "branch",
    "createdAt",
    "updatedAt",
  ],
  "PATCH /api/v1/servers/{id}/env-variables/{varId}": [
    "id",
    "serverId",
    "key",
    "environments",
    "phase",
    "sensitive",
    "branch",
    "createdAt",
    "updatedAt",
  ],
  "PUT /api/v1/servers/{id}/repository": [
    "server.id",
    "server.name",
    "server.slug",
  ],
  "PATCH /api/v1/servers/{id}/gateway/ip-access": ["hasConfig"],
  "POST /api/auth/organization/create": ["id", "name", "slug", "logo"],
  "POST /api/auth/organization/update": ["id", "name", "slug", "logo"],
  "GET /api/v1/servers/{id}/alerts/rules": [
    "total",
    "rules[].id",
    "rules[].revision",
    "rules[].config.name",
    "rules[].config.description",
    "rules[].config.enabled",
    "rules[].config.trigger",
    "rules[].config.recover",
    "rules[].config.notify",
    "rules[].status",
  ],
  "POST /api/v1/servers/{id}/alerts/rules": [
    "rule.id",
    "rule.revision",
    "rule.config.name",
    "rule.config.description",
    "rule.config.enabled",
    "rule.config.trigger",
    "rule.config.recover",
    "rule.config.notify",
  ],
  "GET /api/v1/servers/{id}/alerts/rules/{ruleId}": [
    "rule.id",
    "rule.revision",
    "rule.config.name",
    "rule.config.description",
    "rule.config.enabled",
    "rule.config.trigger",
    "rule.config.recover",
    "rule.config.notify",
  ],
  "PUT /api/v1/servers/{id}/alerts/rules/{ruleId}": [
    "rule.id",
    "rule.revision",
    "rule.config.name",
    "rule.config.description",
    "rule.config.enabled",
    "rule.config.trigger",
    "rule.config.recover",
    "rule.config.notify",
  ],
  "GET /api/v1/models": [
    "defaultModelId",
    "models[].id",
    "models[].name",
    "models[].provider",
  ],
  "GET /api/v1/server-evals/{serverId}/suites": [
    "[].id",
    "[].slug",
    "[].name",
    "[].enabled",
    "[].threshold",
    "[].task",
    "[].judge",
    "[].requiredTools",
    "[].disallowedTools",
    "[].clients",
    "[].warnings",
    "[].runs[].id",
    "[].runs[].status",
    "[].runs[].pass",
    "[].runs[].score",
    "[].runs[].createdAt",
  ],
  "POST /api/v1/server-evals/{serverId}/suites": ["id", "slug", "name"],
  "PATCH /api/v1/server-evals/{serverId}/suites/{suiteId}": [
    "id",
    "slug",
    "name",
  ],
  "DELETE /api/v1/server-evals/{serverId}/suites/{suiteId}": ["success"],
  "POST /api/v1/server-evals/{serverId}/suites/{suiteId}/migrate": [
    "migrated",
    "suite.id",
    "suite.slug",
    "suite.name",
  ],
  "POST /api/v1/server-evals/{serverId}/suites/{suiteId}/runs": [
    "id",
    "suiteId",
    "status",
    "pass",
    "score",
    "profileId",
  ],
  "GET /api/v1/server-evals/{serverId}/runs": [
    "items[].id",
    "items[].suiteId",
    "items[].status",
    "items[].pass",
    "items[].score",
    "items[].createdAt",
    "total",
  ],
  "GET /api/v1/server-evals/{serverId}/runs/{runId}": [
    "id",
    "suiteId",
    "status",
    "pass",
    "score",
    "serverUrl",
    "createdAt",
    "prompt",
    "messages",
    "scenarios[].executions[].id",
    "scenarios[].executions[].client",
    "scenarios[].executions[].modelName",
    "scenarios[].executions[].status",
    "scenarios[].executions[].pass",
    "scenarios[].executions[].score",
    "scenarios[].executions[].error",
    "scenarios[].executions[].judgement",
    "scenarios[].executions[].judgeVerdict",
    "scenarios[].executions[].toolAssertions",
    "scenarios[].executions[].durationMs",
    "scenarios[].executions[].toolCalls",
    "scenarios[].executions[].agentResponse",
  ],
  "POST /api/v1/server-evals/{serverId}/runs/{runId}/cancel": ["success"],
  "GET /api/v1/server-evals/{serverId}/runtime-options": [
    "captureClients[].id",
    "captureClients[].available",
    "captureClients[].reason",
    "webModels",
    "harnesses[].id",
    "harnesses[].available",
    "harnesses[].reason",
    "harnesses[].models",
  ],
};

const REQUEST_FIELDS = {
  "PATCH /api/v1/servers/{id}": [
    "name",
    "description",
    "productionBranch",
    "watchPaths",
    "deployBranchPatterns",
    "waitForCi",
    "config.rootDir",
    "config.buildCommand",
    "config.startCommand",
    "slug",
  ],
  "POST /api/auth/organization/create": ["name", "slug"],
  "POST /api/auth/organization/update": [
    "organizationId",
    "data.name",
    "data.slug",
  ],
  "POST /api/v1/servers/{id}/alerts/rules": [
    "config.name",
    "config.description",
    "config.enabled",
    "config.audience",
    "config.targets.serverIds",
    "config.trigger",
    "config.recover",
    "config.notify",
    "reason",
  ],
  "PUT /api/v1/servers/{id}/alerts/rules/{ruleId}": [
    "config.id",
    "config.name",
    "config.description",
    "config.enabled",
    "config.audience",
    "config.targets.serverIds",
    "config.trigger",
    "config.recover",
    "config.notify",
    "reason",
    "expectedRevision",
  ],
  // The suite definition only: the deprecated fields (prompt, flow, rubric,
  // models, clientTargets) stay out of the CLI's types.
  "POST /api/v1/server-evals/{serverId}/suites": [
    "name",
    "slug",
    "task",
    "judge",
    "threshold",
    "requiredTools",
    "disallowedTools",
    "clients",
    "enabled",
  ],
  "PATCH /api/v1/server-evals/{serverId}/suites/{suiteId}": [
    "name",
    "task",
    "judge",
    "threshold",
    "requiredTools",
    "disallowedTools",
    "clients",
    "enabled",
  ],
};

const spec = JSON.parse(await readFile(resolve(process.cwd(), input), "utf8"));
for (const [key, fields] of Object.entries(RESPONSE_FIELDS)) {
  if (!OPERATIONS.includes(key))
    throw new Error(
      `RESPONSE_FIELDS lists ${key}, which is not in OPERATIONS.`
    );
  const space = key.indexOf(" ");
  const operation =
    spec.paths[key.slice(space + 1)]?.[key.slice(0, space).toLowerCase()];
  for (const [status, response] of Object.entries(operation?.responses ?? {})) {
    const content = resolveRef(response).content?.["application/json"];
    if (Number(status) >= 200 && Number(status) < 300 && content?.schema) {
      content.schema = keepFields(content.schema, fields, `${key} ${status}`);
    }
  }
}

for (const [key, fields] of Object.entries(REQUEST_FIELDS)) {
  const space = key.indexOf(" ");
  const operation =
    spec.paths[key.slice(space + 1)]?.[key.slice(0, space).toLowerCase()];
  const content = operation?.requestBody?.content?.["application/json"];
  if (!content?.schema) throw new Error(`No request schema for ${key}.`);
  if (key.includes("/alerts/rules")) {
    const request = resolveRef(content.schema);
    const config = resolveRef(request.properties.config);
    const audience = resolveRef(config.properties.audience);
    const targets = resolveRef(config.properties.targets);
    const serverTarget = (targets.anyOf ?? targets.oneOf ?? [targets]).find(
      (variant) => resolveRef(variant).properties?.serverIds
    );
    if (!audience.enum?.includes("customer") || serverTarget === undefined)
      throw new Error(
        `${key} no longer supports customer alerts for a server.`
      );
    // The CLI writes only customer alerts for its resolved server. Keep the
    // generated request contract narrow and require this metadata explicitly.
    content.schema = {
      ...request,
      properties: {
        ...request.properties,
        config: {
          ...config,
          properties: {
            ...config.properties,
            audience: { type: "string", enum: ["customer"] },
            targets: serverTarget,
          },
          required: [
            ...new Set([
              ...(config.required ?? []),
              "enabled",
              "audience",
              "targets",
            ]),
          ],
        },
      },
    };
  }
  content.schema = keepFields(content.schema, fields, `${key} request`);
}

const scoped = {
  openapi: spec.openapi,
  info: { title: "Manufact Cloud CLI", version: "1" },
  paths: {},
  components: {},
};
const operations = OPERATIONS.map((key) => {
  const space = key.indexOf(" ");
  const method = key.slice(0, space).toLowerCase();
  const path = key.slice(space + 1);
  const item = spec.paths[path];
  const operation = item?.[method];
  if (operation === undefined || typeof operation.operationId !== "string") {
    throw new Error(`The OpenAPI document has no operationId for ${key}.`);
  }
  scoped.paths[path] ??= {};
  if (item.parameters) scoped.paths[path].parameters = item.parameters;
  scoped.paths[path][method] = operation;
  const statuses = Object.keys(operation.responses ?? {})
    .map(Number)
    .filter(Number.isInteger);
  const success = statuses
    .filter((status) => status >= 200 && status < 300)
    .sort((a, b) => a - b);
  return {
    key,
    operationId: operation.operationId,
    success,
    errors: statuses.filter((status) => status >= 400),
    successStatus: success[0] ?? 200,
  };
}).sort((a, b) => a.key.localeCompare(b.key));

// Copy only reachable components, including references reached transitively.
// Passing the full components table would publish unrelated declarations.
const visited = new Set();
function includeReferences(value) {
  if (value === null || typeof value !== "object") return;
  if (typeof value.$ref === "string") {
    const ref = value.$ref;
    const match = /^#\/components\/([^/]+)\/([^/]+)$/.exec(ref);
    if (match === null) throw new Error(`Unsupported reference: ${ref}`);
    if (!visited.has(ref)) {
      visited.add(ref);
      const [, group, encodedName] = match;
      const name = encodedName.replaceAll("~1", "/").replaceAll("~0", "~");
      const component = spec.components?.[group]?.[name];
      if (component === undefined) throw new Error(`Missing reference: ${ref}`);
      scoped.components[group] ??= {};
      scoped.components[group][name] = component;
      includeReferences(component);
    }
  }
  for (const child of Object.values(value)) includeReferences(child);
}
includeReferences(scoped.paths);

const types = astToString(await openapiTS(scoped, { silent: true }));
await rm(OUTPUT, { recursive: true, force: true });
await mkdir(OUTPUT, { recursive: true });
await writeFile(`${OUTPUT}/types.gen.ts`, types);

const lines = [];
for (const { key, operationId, success, errors } of operations) {
  const operation = `T.operations[${JSON.stringify(operationId)}]`;
  const bodies = (statuses) =>
    statuses.length === 0
      ? "Record<never, never>"
      : `{ ${statuses.map((status) => `${status}: ResponseBody<${operation}["responses"][${status}]>`).join("; ")} }`;
  lines.push(
    `  ${JSON.stringify(key)}: {`,
    `    data: ${operation}["parameters"];`,
    `    responses: ${bodies(success)};`,
    `    errors: ${bodies(errors)};`,
    "  };"
  );
}
await writeFile(
  ROUTES,
  await format(
    [
      "// Generated by scripts/generate-cloud-client.mjs. Do not edit.",
      'import type * as T from "../../src/cloud/api/generated/types.gen.js";',
      "",
      "type ResponseBody<R> = R extends { content: infer C } ? C[keyof C] : void;",
      "",
      "export interface CloudRoutes {",
      ...lines,
      "}",
      "",
      "/** Route templates used by the fake Cloud at runtime. */",
      "export const cloudRouteKeys: readonly (keyof CloudRoutes)[] = [",
      ...operations.map(({ key }) => `  ${JSON.stringify(key)},`),
      "];",
      "",
      "/** Documented default success status for each route. */",
      "export const cloudRouteSuccessStatus: Readonly<Record<keyof CloudRoutes, number>> = {",
      ...operations.map(
        ({ key, successStatus }) =>
          `  ${JSON.stringify(key)}: ${successStatus},`
      ),
      "};",
      "",
    ].join("\n"),
    { parser: "typescript" }
  )
);
console.log(`Generated types for ${operations.length} Cloud operations.`);

/** Keep selected success fields, failing if a field was renamed or removed. */
function keepFields(schema, paths, where) {
  const resolved = resolveRef(schema);
  for (const union of ["anyOf", "oneOf"]) {
    if (resolved[union] !== undefined) {
      // A variant without every selected field (such as the suite list's
      // projection for CI tokens) is left out; one variant must have them all.
      const variants = resolved[union].flatMap((variant) => {
        if (resolveRef(variant).type === "null") return [variant];
        try {
          return [keepFields(variant, paths, where)];
        } catch {
          return [];
        }
      });
      if (variants.every((variant) => resolveRef(variant).type === "null"))
        keepFields(resolved[union].at(-1), paths, where);
      return variants.length === 1
        ? variants[0]
        : { ...resolved, [union]: variants };
    }
  }
  if (resolved.type === "array" || resolved.items !== undefined) {
    return {
      ...resolved,
      items: keepFields(
        resolved.items,
        paths.map((path) => path.replace(/^\[\]\.?/, "")),
        `${where}[]`
      ),
    };
  }
  const properties = resolved.properties ?? {};
  const kept = {};
  const byName = new Map();
  for (const path of paths) {
    const match = /^([^.[]+)(.*)$/.exec(path);
    if (match === null) throw new Error(`Bad field path ${path} in ${where}.`);
    const [, name, rest] = match;
    if (!(name in properties))
      throw new Error(`${where} has no field ${name}.`);
    const nested = rest.replace(/^\./, "");
    if (!byName.has(name)) byName.set(name, []);
    if (nested !== "") byName.get(name).push(nested);
  }
  for (const [name, nested] of byName) {
    kept[name] =
      nested.length === 0
        ? properties[name]
        : keepFields(properties[name], nested, `${where}.${name}`);
  }
  return {
    ...resolved,
    properties: kept,
    ...(resolved.required !== undefined
      ? { required: resolved.required.filter((name) => name in kept) }
      : {}),
  };
}

function resolveRef(schema) {
  let current = schema;
  const seen = new Set();
  while (current?.$ref !== undefined) {
    const ref = current.$ref;
    if (seen.has(ref))
      throw new Error(`Circular reference while selecting fields: ${ref}`);
    seen.add(ref);
    if (!ref.startsWith("#/")) throw new Error(`Unsupported reference: ${ref}`);
    current = ref
      .slice(2)
      .split("/")
      .reduce(
        (node, key) => node?.[key.replaceAll("~1", "/").replaceAll("~0", "~")],
        spec
      );
    if (current === undefined) throw new Error(`Missing reference: ${ref}`);
  }
  return current;
}
