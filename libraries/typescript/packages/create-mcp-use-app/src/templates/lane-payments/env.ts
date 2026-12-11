import { isBuilding } from "mcp-use";

/** Reads a required setting. `mcp-use build` runs without them. */
export function env(name: string): string {
  const value = process.env[name];
  if (value) return value;
  if (isBuilding()) return "not-needed-while-building-the-server";
  throw new Error(`Set ${name} in .env: see .env.example`);
}
