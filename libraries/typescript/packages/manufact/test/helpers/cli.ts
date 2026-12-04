/**
 * Runs the real `manufact` entry point in a child process against a fake
 * Cloud, with an empty home directory and none of the caller's environment,
 * so an agent or CI variable on the machine running the tests can't change
 * the mode under test.
 */
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
  mkdirSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FakeCloud } from "./cloud.ts";

const BIN = join(import.meta.dir, "..", "..", "src", "bin.ts");

export interface Result {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

export interface Cli {
  readonly home: string;
  run(
    args: ReadonlyArray<string>,
    env?: Record<string, string>
  ): Promise<Result>;
  /** The stored login, or undefined when there is none. */
  auth(): Record<string, unknown> | undefined;
  authMode(): number;
  writeAuth(auth: Record<string, unknown>): void;
  cleanup(): void;
}

export const makeCli = (cloud: FakeCloud): Cli => {
  const home = mkdtempSync(join(tmpdir(), "manufact-test-"));
  const authPath = join(home, ".manufact", "auth.json");
  return {
    home,
    async run(args, env = {}) {
      const child = Bun.spawn(["bun", BIN, ...args], {
        env: {
          PATH: process.env["PATH"] ?? "",
          HOME: home,
          MANUFACT_API_URL: cloud.url,
          __MANUFACT_POLL_INTERVAL_MS: "1",
          ...env,
        },
        stdin: "ignore",
        stdout: "pipe",
        stderr: "pipe",
      });
      const [stdout, stderr, exitCode] = await Promise.all([
        new Response(child.stdout).text(),
        new Response(child.stderr).text(),
        child.exited,
      ]);
      return { exitCode, stdout, stderr };
    },
    auth() {
      try {
        return JSON.parse(readFileSync(authPath, "utf8")) as Record<
          string,
          unknown
        >;
      } catch {
        return undefined;
      }
    },
    authMode: () => statSync(authPath).mode & 0o777,
    writeAuth(auth) {
      mkdirSync(join(home, ".manufact"), { recursive: true });
      writeFileSync(authPath, JSON.stringify(auth));
    },
    cleanup: () => rmSync(home, { recursive: true, force: true }),
  };
};

/** The single-line JSON error document a `--json` failure writes to stderr. */
export const errorDocument = (result: Result) =>
  JSON.parse(result.stderr.trim()) as Record<string, unknown>;
