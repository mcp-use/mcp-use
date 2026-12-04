/**
 * Help, version, and usage errors, rendered from the command metadata that
 * effect/cli parses with. Help goes to stdout, exits 0, and works offline.
 * A usage error goes to stderr as one error, with a pointer to help.
 */
import { Context, Effect, Layer, Option } from "effect";
import { type CliError, CliOutput, type HelpDoc } from "effect/cli";
import { Failure } from "../domain/Failure.ts";
import { Output } from "../services/Output.ts";
import type { Theme } from "./Render.ts";
import { displayWidth } from "./Text.ts";

/** Material behavior a command's help must mention: auth, waiting, paging. */
export const HelpNotes = Context.Reference<ReadonlyArray<string>>(
  "manufact/HelpNotes",
  {
    defaultValue: () => [],
  }
);

const LEARN_MORE = "https://docs.manufact.com";

interface OptionEntry {
  readonly syntax: string;
  readonly long: string;
  readonly short: string | undefined;
  readonly value: string | undefined;
  readonly description: string;
}

const optionEntry = (flag: HelpDoc.FlagDoc): OptionEntry => {
  const short = flag.aliases.find((alias) => /^-[A-Za-z]$/.test(alias));
  const value =
    flag.type === "boolean"
      ? undefined
      : `<${flag.type.replace(/^<|>$/g, "").toUpperCase()}>`;
  const long = `--${flag.name}`;
  return {
    syntax: [short ? `${short}, ${long}` : long, value]
      .filter(Boolean)
      .join(" "),
    long,
    short,
    value,
    description: Option.getOrElse(flag.description, () => ""),
  };
};

const sortOptions = (flags: ReadonlyArray<HelpDoc.FlagDoc>) =>
  flags.map(optionEntry).sort((a, b) => a.long.localeCompare(b.long));

const usageLine = (doc: HelpDoc.HelpDoc, path: ReadonlyArray<string>) => {
  const parts = [...path];
  if (doc.subcommands !== undefined && doc.subcommands.length > 0)
    parts.push("<command>");
  for (const arg of doc.args ?? []) {
    const name = arg.variadic ? `${arg.name}...` : arg.name;
    parts.push(arg.required ? `<${name}>` : `[${name}]`);
  }
  parts.push("[options]");
  return parts.join(" ");
};

/** Rows of `syntax  description`, the description moving below when it won't fit. */
const entries = (
  theme: Theme,
  items: ReadonlyArray<{
    readonly syntax: string;
    readonly description: string;
  }>,
  /** Align with other sections: the widest syntax across all of them. */
  minWidth = 0
): Array<string> => {
  const width =
    Math.max(minWidth, ...items.map((item) => displayWidth(item.syntax))) + 2;
  const columns = theme.mode.columns;
  return items.flatMap((item) => {
    const syntax = theme.bold(item.syntax);
    if (item.description === "") return [`  ${syntax}`];
    if (
      2 + width + displayWidth(item.description) <= columns ||
      2 + width < columns / 2
    ) {
      return [
        `  ${syntax}${" ".repeat(width - displayWidth(item.syntax))}${item.description}`,
      ];
    }
    return [`  ${syntax}`, `      ${item.description}`];
  });
};

const formatHelp = (
  doc: HelpDoc.HelpDoc,
  path: ReadonlyArray<string>,
  theme: Theme
): string => {
  // Help stays unstyled when color is only forced onto a pipe.
  const heading = (text: string) => theme.bold(theme.magenta(text));
  const root = path.length <= 1;
  const sections: Array<Array<string>> = [];
  const summary = doc.description.split("\n")[0] ?? "";
  sections.push([
    `${theme.bold("▲")} ${theme.bold(usageLine(doc, path))}`,
    ...(summary ? [theme.faint(summary)] : []),
  ]);

  const commandWidth = Math.max(
    0,
    ...(doc.subcommands ?? []).flatMap((group) =>
      group.commands.map((command) => displayWidth(command.name))
    )
  );
  for (const group of doc.subcommands ?? []) {
    sections.push([
      heading(group.group !== undefined ? `${group.group}:` : "Commands:"),
      ...entries(
        theme,
        group.commands.map((command) => ({
          syntax: command.name,
          description:
            command.shortDescription ??
            command.description.split("\n")[0] ??
            "",
        })),
        commandWidth
      ),
    ]);
  }

  const args = doc.args ?? [];
  if (args.length > 0) {
    sections.push([
      heading("Arguments:"),
      ...entries(
        theme,
        args.map((arg) => ({
          syntax: `<${arg.name}>`,
          description: Option.getOrElse(arg.description, () => ""),
        }))
      ),
    ]);
  }

  if (doc.flags.length > 0) {
    sections.push([
      heading("Options:"),
      ...entries(theme, sortOptions(doc.flags)),
    ]);
  }

  const globals = doc.globalFlags ?? [];
  if (root && globals.length > 0) {
    sections.push([
      heading("Global Options:"),
      ...entries(theme, sortOptions(globals)),
    ]);
  } else if (globals.length > 0) {
    sections.push([`${heading("Global Options:")} See \`manufact --help\``]);
  }

  const examples = doc.examples ?? [];
  if (examples.length > 0) {
    sections.push([
      heading("Examples:"),
      ...examples.flatMap((example, index) => [
        ...(index > 0 ? [""] : []),
        ...(example.description !== undefined
          ? [`  ${example.description}`]
          : []),
        `    ${theme.cyan(example.command)}`,
      ]),
    ]);
  }

  const notes = Context.get(
    doc.annotations as Context.Context<never>,
    HelpNotes
  );
  if (notes.length > 0) {
    sections.push([heading("Notes:"), ...notes.map((note) => `  ${note}`)]);
  }

  sections.push([`${heading("Learn more:")} ${LEARN_MORE}`]);
  return sections.map((lines) => lines.join("\n")).join("\n\n");
};

/** `--help --json`: the same metadata, as one document. */
const helpDocument = (doc: HelpDoc.HelpDoc, path: ReadonlyArray<string>) => ({
  path: path.join(" "),
  usage: usageLine(doc, path),
  summary: doc.description.split("\n")[0] ?? "",
  commands: (doc.subcommands ?? []).flatMap((group) =>
    group.commands.map((command) => ({
      name: command.name,
      group: group.group ?? null,
      summary:
        command.shortDescription ?? command.description.split("\n")[0] ?? "",
    }))
  ),
  arguments: (doc.args ?? []).map((arg) => ({
    name: arg.name,
    required: arg.required,
    variadic: arg.variadic,
    description: Option.getOrElse(arg.description, () => ""),
  })),
  options: sortOptions(doc.flags).map(jsonOption),
  globalOptions: sortOptions(doc.globalFlags ?? []).map(jsonOption),
  examples: (doc.examples ?? []).map((example) => ({
    command: example.command,
    description: example.description ?? null,
  })),
});

const jsonOption = (entry: OptionEntry) => ({
  name: entry.long,
  short: entry.short ?? null,
  value: entry.value ?? null,
  description: entry.description,
});

const commandName = (path: ReadonlyArray<string>) => path.join(" ");

/** Turn a parse error into a usage failure with one suggestion and a help pointer. */
export const usageFailure = (
  error: CliError.NonShowHelpErrors,
  path: ReadonlyArray<string>
): Failure => {
  const help = { instruction: "See usage", argv: [...path, "--help"] };
  const suggestion = (suggestions: ReadonlyArray<string>) =>
    suggestions[0] !== undefined ? ` Did you mean ${suggestions[0]}?` : "";
  switch (error._tag) {
    case "UnrecognizedOption":
      return new Failure({
        reason: "unknown_option",
        message: `Unknown option ${error.option} for ${commandName(path)}.${suggestion(error.suggestions)}`,
        next: [{ instruction: "See all options", argv: [...path, "--help"] }],
        ...(error.suggestions[0] !== undefined
          ? { data: { suggestion: error.suggestions[0] } }
          : {}),
      });
    case "UnknownSubcommand": {
      const parent = error.parent ?? path;
      return new Failure({
        reason: "unknown_command",
        message: `Unknown command ${error.subcommand} for ${commandName(parent)}.${suggestion(error.suggestions)}`,
        next: [
          { instruction: "See all commands", argv: [...parent, "--help"] },
        ],
        ...(error.suggestions[0] !== undefined
          ? { data: { suggestion: error.suggestions[0] } }
          : {}),
      });
    }
    case "MissingArgument":
      return new Failure({
        reason: "missing_argument",
        message: `Missing argument <${error.argument}> for ${commandName(path)}.`,
        next: [help],
      });
    case "MissingOption":
      return new Failure({
        reason: "missing_argument",
        message: `Missing option --${error.option} for ${commandName(path)}.`,
        next: [help],
      });
    case "UnexpectedArgument":
      return new Failure({
        reason: "invalid_arguments",
        message: `Unexpected argument ${error.arguments.join(" ")} for ${commandName(path)}.`,
        next: [help],
      });
    case "InvalidValue":
      return new Failure({
        reason: "invalid_arguments",
        message:
          error.kind === "argument"
            ? `Invalid <${error.option}> for ${commandName(path)}. ${error.expected.replace(/^Expected:?\s*/, "")}`
            : error.value === ""
              ? `Missing value for --${error.option}.`
              : `Invalid value for --${error.option}. ${error.expected.replace(/^Expected:?\s*/, "")}`,
        next: [help],
      });
    case "DuplicateOption":
    case "ValidationError":
    case "UserError":
      return new Failure({
        reason: "invalid_arguments",
        message: error.message,
        next: [help],
      });
    // no default
  }
};

/** Presents help, version, and usage errors through `Output`. */
export const presenterLayer = Layer.effect(
  CliOutput.Presenter,
  Effect.gen(function* () {
    const output = yield* Output;
    return {
      present: (event: CliOutput.Presenter.Event) => {
        switch (event._tag) {
          case "Help":
            return output.mode.json
              ? output.json(helpDocument(event.helpDoc, event.commandPath))
              : output.stdout([
                  formatHelp(event.helpDoc, event.commandPath, output.out),
                ]);
          case "Version":
            return output.mode.json
              ? output.json({ version: event.version })
              : output.stdout([event.version]);
          case "InvalidInvocation": {
            const first = event.errors[0];
            return first === undefined
              ? Effect.void
              : output.failure(usageFailure(first, event.commandPath));
          }
          // no default
        }
      },
    } satisfies CliOutput.Presenter;
  })
);
