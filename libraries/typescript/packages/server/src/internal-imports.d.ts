declare module "#mcp-use-node-http" {
  export const createServer: typeof import("node:http").createServer;
}

declare module "#mcp-use-skills-loader" {
  export function discoverConfiguredSkills(
    config: boolean | import("./skills/types.js").SkillsOptions | undefined,
    projectRoot: string,
    conventionalDirectory?: string
  ): Promise<import("./skills/types.js").SkillsSnapshot | undefined>;
}

declare module "#mcp-use-vite-handler" {
  export function handleMcpRequest(request: Request): Promise<Response>;
}
