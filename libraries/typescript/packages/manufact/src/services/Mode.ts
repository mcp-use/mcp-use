/**
 * The resolved settings of one invocation: interaction, format, and per-stream
 * presentation and color. Commands read these here and never check TTYs, CI,
 * or agent variables themselves, so one command can't prompt in CI.
 */
import { Config, Context, Effect, Layer, Option, Stdio } from "effect";

export interface StreamMode {
  /** Connected to a terminal. */
  readonly tty: boolean;
  /** Glyphs, alignment, and the gutter: a TTY whose `TERM` isn't `dumb`. */
  readonly rich: boolean;
  /** ANSI color, after `--no-color`, `NO_COLOR`, and `FORCE_COLOR`. */
  readonly color: boolean;
  /** Width to lay out for; 80 when unknown. */
  readonly columns: number;
}

export interface ModeShape {
  readonly json: boolean;
  readonly interactive: boolean;
  /** A coding agent's harness is running us: never prompt, never infer an org. */
  readonly agent: boolean;
  readonly ci: boolean;
  readonly stdout: StreamMode;
  readonly stderr: StreamMode;
}

/** Environment variables that coding agents set in the shells they run. */
const AGENT_VARIABLES = [
  "AI_AGENT",
  "CLAUDECODE",
  "CLAUDE_CODE",
  "CURSOR_AGENT",
  "CODEX_SANDBOX",
  "GEMINI_CLI",
  "AUGMENT_AGENT",
  "OPENCODE_CLIENT",
] as const;

const optionalString = (name: string) => Config.option(Config.String(name));

const environment = Config.all({
  noColor: optionalString("NO_COLOR"),
  forceColor: optionalString("FORCE_COLOR"),
  term: optionalString("TERM"),
  ci: optionalString("CI"),
  columns: Config.option(Config.Int("COLUMNS")),
  agents: Config.all(AGENT_VARIABLES.map(optionalString)),
  // Test-only: treat these streams as terminals, e.g. "stdout,stderr".
  forceTty: optionalString("__MANUFACT_TTY"),
});

const isSet = (value: Option.Option<string>) =>
  Option.isSome(value) &&
  value.value !== "" &&
  value.value !== "0" &&
  value.value !== "false";

/**
 * The switches that shape output before the parser runs. Usage errors and
 * help are rendered before any handler, so they need `--json` and
 * `--no-color` without a parse; the parser owns these options otherwise.
 */
const scanSwitches = (argv: ReadonlyArray<string>) => {
  const end = argv.indexOf("--");
  const options = end === -1 ? argv : argv.slice(0, end);
  return {
    json: options.includes("--json"),
    nonInteractive: options.includes("--non-interactive"),
    noColor: options.includes("--no-color"),
  };
};

export class Mode extends Context.Service<Mode, ModeShape>()("manufact/Mode") {
  static readonly layer = (argv: ReadonlyArray<string>) =>
    Layer.effect(
      Mode,
      Effect.gen(function* () {
        const stdio = yield* Stdio.Stdio;
        const env = yield* Effect.orDie(environment);
        const switches = scanSwitches(argv);
        const forced = Option.getOrElse(env.forceTty, () => "").split(",");
        const tty = {
          stdin: (yield* stdio.stdinIsTerminal) || forced.includes("stdin"),
          stdout: (yield* stdio.stdoutIsTerminal) || forced.includes("stdout"),
          stderr: (yield* stdio.stderrIsTerminal) || forced.includes("stderr"),
        };
        const dumb = Option.getOrUndefined(env.term) === "dumb";
        const forceColor = Option.getOrUndefined(env.forceColor);
        const color = (isTty: boolean) => {
          if (switches.noColor) return false;
          if (Option.isSome(env.noColor) && env.noColor.value !== "")
            return false;
          if (forceColor !== undefined)
            return forceColor !== "0" && forceColor !== "false";
          return isTty && !dumb;
        };
        // The terminal's width, then COLUMNS, then 80.
        const fallbackColumns = Option.getOrElse(
          Option.filter(env.columns, (value) => value > 0),
          () => 80
        );
        const stream = (
          isTty: boolean,
          columns: number | undefined
        ): StreamMode => ({
          tty: isTty,
          rich: isTty && !dumb,
          color: color(isTty),
          columns:
            columns !== undefined && columns > 0 ? columns : fallbackColumns,
        });
        const agent = env.agents.some(isSet);
        const ci = isSet(env.ci);
        return Mode.of({
          json: switches.json,
          agent,
          ci,
          interactive:
            !switches.nonInteractive &&
            !switches.json &&
            !ci &&
            !agent &&
            tty.stdin &&
            tty.stderr,
          stdout: stream(tty.stdout, process.stdout.columns),
          stderr: stream(tty.stderr, process.stderr.columns),
        });
      })
    );
}
