/**
 * Writes to the two streams, each with one job: stdout holds only the result
 * (a table, a detail view, or one JSON document); stderr holds context,
 * receipts, prompts, warnings, and errors.
 */
import { Context, Effect, Layer, Stdio, Stream } from "effect";
import type { Failure, NextStep } from "../domain/Failure.ts";
import * as Render from "../ui/Render.ts";
import { commandLine } from "../ui/Text.ts";
import { Mode, type ModeShape } from "./Mode.ts";

interface Warning {
  readonly reason: string;
  readonly message: string;
}

/** The `next` entries of a JSON document. */
export const jsonNext = (steps: ReadonlyArray<NextStep>) =>
  steps.map((step) => ({
    command: commandLine(step.argv),
    argv: step.argv,
    ...(step.when !== undefined ? { when: step.when } : {}),
  }));

/** The single-line JSON error document written to stderr with `--json`. */
const failureDocument = (failure: Failure) => ({
  status: failure.status,
  reason: failure.reason,
  message: failure.message,
  ...(failure.next !== undefined && failure.next.length > 0
    ? { next: jsonNext(failure.next) }
    : {}),
  data: failure.data ?? {},
  ...(failure.userActionRequired === true ? { userActionRequired: true } : {}),
  ...(failure.retryable !== undefined ? { retryable: failure.retryable } : {}),
  ...(failure.retryAfter !== undefined
    ? { retryAfter: failure.retryAfter }
    : {}),
  ...(failure.requestId !== undefined ? { requestId: failure.requestId } : {}),
});

export class Output extends Context.Service<
  Output,
  {
    readonly mode: ModeShape;
    /** Theme for text written to stdout. */
    readonly out: Render.Theme;
    /** Theme for text written to stderr. */
    readonly err: Render.Theme;
    readonly stdout: (lines: ReadonlyArray<string>) => Effect.Effect<void>;
    readonly stderr: (lines: ReadonlyArray<string>) => Effect.Effect<void>;
    /** Context, receipts, and next steps: stderr, and nothing with `--json`. */
    readonly info: (lines: ReadonlyArray<string>) => Effect.Effect<void>;
    /**
     * A mutation's result on stdout, bare, so `id=$(manufact …)` works. Only
     * when stdout is piped or the run is non-interactive: on an interactive
     * terminal the receipt already shows it, and `--json` has the document.
     */
    readonly identifier: (value: string) => Effect.Effect<void>;
    /** One JSON document on stdout: pretty on a TTY, compact otherwise. */
    readonly json: (document: object) => Effect.Effect<void>;
    readonly failure: (failure: Failure) => Effect.Effect<void>;
    /** Warnings go to stderr in human mode and into the document with `--json`. */
    readonly warn: (warning: Warning) => Effect.Effect<void>;
    readonly warnings: Effect.Effect<ReadonlyArray<Warning>>;
  }
>()("manufact/Output") {
  static readonly layer = Layer.effect(
    Output,
    Effect.gen(function* () {
      const mode = yield* Mode;
      const stdio = yield* Stdio.Stdio;
      const out = Render.makeTheme(mode.stdout);
      const err = Render.makeTheme(mode.stderr);
      const warnings: Array<Warning> = [];

      // A closed pipe (`manufact deployments list | head -1`) isn't an error
      // worth reporting: the reader has what it wanted.
      const write =
        (sink: typeof stdio.stdout) => (lines: ReadonlyArray<string>) =>
          lines.length === 0
            ? Effect.void
            : Stream.make(`${lines.join("\n")}\n`).pipe(
                Stream.run(sink()),
                Effect.ignore
              );
      const stdout = write(stdio.stdout);
      const stderr = write(stdio.stderr);

      const json = (document: object) =>
        stdout([
          JSON.stringify(document, null, mode.stdout.tty ? 2 : undefined),
        ]);

      const failure = (error: Failure) =>
        mode.json
          ? stderr([
              JSON.stringify({
                ...failureDocument(error),
                ...(warnings.length > 0 ? { warnings } : {}),
              }),
            ])
          : stderr(Render.failure(err, error));

      const warn = (item: Warning) =>
        Effect.suspend(() => {
          warnings.push(item);
          return mode.json
            ? Effect.void
            : stderr([Render.warning(err, item.message)]);
        });

      const info = (lines: ReadonlyArray<string>) =>
        mode.json ? Effect.void : stderr(lines);
      const identifier = (value: string) =>
        mode.json || (mode.interactive && mode.stdout.tty)
          ? Effect.void
          : stdout([value]);

      return Output.of({
        mode,
        out,
        err,
        stdout,
        stderr,
        info,
        identifier,
        json,
        failure,
        warn,
        warnings: Effect.sync(() => [...warnings]),
      });
    })
  );
}

/**
 * Write a command's result: the JSON document with `--json` (plus any
 * warnings), the human rendering otherwise.
 */
export const writeResult = <E, R>(options: {
  readonly json: () => object;
  readonly human: Effect.Effect<void, E, R>;
}) =>
  Effect.gen(function* () {
    const output = yield* Output;
    if (!output.mode.json) return yield* options.human;
    const warnings = yield* output.warnings;
    yield* output.json({
      ...options.json(),
      ...(warnings.length > 0 ? { warnings } : {}),
    });
  });
