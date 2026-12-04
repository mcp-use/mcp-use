#!/usr/bin/env bun
/**
 * The `manufact` executable: wires the platform, presentation, and help
 * layers around `Cli.run`.
 */
import { BunRuntime, BunServices } from "@effect/platform-bun";
import { Effect, Layer } from "effect";
import { CliConfig, GlobalFlag } from "effect/cli";
import { run } from "./Cli.ts";
import { Mode } from "./services/Mode.ts";
import { Output } from "./services/Output.ts";
import { stderrTerminal } from "./services/Prompts.ts";
import { presenterLayer } from "./ui/Help.ts";

/** `manufact help deployments list` is `manufact deployments list --help`. */
const normalize = (argv: ReadonlyArray<string>): ReadonlyArray<string> =>
  argv[0] === "help" ? [...argv.slice(1), "--help"] : argv;

const argv = normalize(process.argv.slice(2));

// On a duplicate service the outer layer wins, so `stderrTerminal` replaces
// the platform's stdout terminal for prompts.
const MainLayer = Layer.mergeAll(
  presenterLayer,
  stderrTerminal,
  CliConfig.layer({ builtIns: [GlobalFlag.Help, GlobalFlag.Version] })
).pipe(
  Layer.provideMerge(Output.layer),
  Layer.provideMerge(Mode.layer(argv)),
  Layer.provideMerge(BunServices.layer)
);

run(argv).pipe(
  Effect.provide(MainLayer),
  BunRuntime.runMain({ disableErrorReporting: true })
);
