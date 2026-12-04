/**
 * Prompts render on stderr, so stdout keeps only the result even when a
 * person answers questions along the way.
 */
import { BunTerminal } from "@effect/platform-bun";
import { Effect, Layer, Terminal } from "effect";
import { Prompt } from "effect/cli";
import { Failure } from "../domain/Failure.ts";

/** The Bun terminal, drawing prompts on stderr instead of stdout. */
export const stderrTerminal = Layer.effect(
  Terminal.Terminal,
  Effect.map(BunTerminal.make(), (terminal) =>
    Terminal.make({
      ...terminal,
      columns: Effect.sync(() => process.stderr.columns ?? 80),
      display: (text) =>
        Effect.callback<void>((resume) => {
          process.stderr.write(text, () => resume(Effect.void));
        }),
    })
  )
);

/** Run a prompt. Ctrl+C or Escape cancels the command (exit 130). */
export const promptOrCancel = <A>(prompt: Prompt.Prompt<A>) =>
  Prompt.run(prompt).pipe(
    Effect.catchTag("QuitError", () =>
      Effect.fail(new Failure({ reason: "canceled", message: "Canceled." }))
    )
  );
