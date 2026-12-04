/**
 * Human output layouts: the status gutter, label/value rows, receipts,
 * warnings, next steps, tables, and errors. Every renderer takes the
 * destination stream's mode, so rich and plain presentation stay in one place.
 *
 * Rich output puts a glyph or a space in column 0 and content from column 2.
 * Labels take a 16-character column, so values start at column 18. Plain
 * output, for pipes and `TERM=dumb`, drops the glyphs: status lines start at
 * column 0 with words (`Warning:`, `Error:`).
 */
import type { Failure, NextStep, Row } from "../domain/Failure.ts";
import type { StreamMode } from "../services/Mode.ts";
import { commandLine, displayWidth, padEnd } from "./Text.ts";

export interface Theme {
  readonly mode: StreamMode;
  readonly bold: (text: string) => string;
  readonly faint: (text: string) => string;
  readonly red: (text: string) => string;
  readonly green: (text: string) => string;
  readonly yellow: (text: string) => string;
  readonly cyan: (text: string) => string;
  readonly magenta: (text: string) => string;
  readonly underline: (text: string) => string;
}

const sgr = (open: number, close: number) => (text: string) =>
  `\u001B[${open}m${text}\u001B[${close}m`;
const plain = (text: string) => text;

export const makeTheme = (mode: StreamMode): Theme => {
  const styled = mode.rich && mode.color;
  return {
    mode,
    bold: styled ? sgr(1, 22) : plain,
    faint: styled ? sgr(2, 22) : plain,
    red: styled ? sgr(31, 39) : plain,
    green: styled ? sgr(32, 39) : plain,
    yellow: styled ? sgr(33, 39) : plain,
    cyan: styled ? sgr(36, 39) : plain,
    magenta: styled ? sgr(35, 39) : plain,
    underline: styled ? sgr(4, 24) : plain,
  };
};

const LABEL_WIDTH = 16;

/** Content lines on the gutter: column 2 in rich output, column 0 in plain. */
const indent = (theme: Theme) => (theme.mode.rich ? "  " : "");

/** A line of prose on the gutter: a heading, a preview sentence, a progress line. */
export const text = (theme: Theme, line: string): string =>
  `${indent(theme)}${line}`;

export const rows = (theme: Theme, items: ReadonlyArray<Row>): Array<string> =>
  items.map(
    (row) => `${indent(theme)}${padEnd(row.label, LABEL_WIDTH)}${row.value}`
  );

/** The one primary result of a completed operation: `✓ Deleted         <id>`. */
export const receipt = (theme: Theme, verb: string, value: string): string =>
  theme.mode.rich
    ? `${theme.green("✓")} ${theme.bold(value === "" ? verb : padEnd(verb, LABEL_WIDTH))}${value}`
    : `${verb} ${value}`.trimEnd();

export const warning = (theme: Theme, text: string): string =>
  theme.mode.rich ? `${theme.yellow("!")} ${text}` : `Warning: ${text}`;

/** Production, once, beside the primary Production destination. */
export const production = (
  theme: Theme,
  label: string,
  value: string
): string =>
  theme.mode.rich
    ? `${theme.bold("▲")} ${padEnd(label, LABEL_WIDTH)}${value}`
    : `${padEnd(label, LABEL_WIDTH)}${value}`;

/** `Benefit:` then the command on its own line, 4 spaces in. */
export const nextSteps = (
  theme: Theme,
  steps: ReadonlyArray<NextStep>
): Array<string> =>
  steps.flatMap((step) => [
    `${indent(theme)}${step.instruction}:`,
    `${indent(theme)}  ${theme.cyan(commandLine(step.argv))}`,
  ]);

export const failure = (theme: Theme, error: Failure): Array<string> => {
  // Canceling is the user's own choice, not an error to flag.
  if (error.reason === "canceled") return [error.message];
  const head = theme.mode.rich
    ? `${theme.red("✗")} ${error.message}`
    : `Error: ${error.message}`;
  const lines = [head];
  for (const detail of error.details ?? []) lines.push(`  ${detail}`);
  lines.push(
    ...rows({ ...theme, mode: { ...theme.mode, rich: true } }, error.rows ?? [])
  );
  const next = (error.next ?? []).slice(0, 2);
  if (next.length > 0) {
    lines.push(
      "",
      ...nextSteps({ ...theme, mode: { ...theme.mode, rich: true } }, next)
    );
  } else if (error.hint !== undefined) {
    lines.push("", `  ${error.hint}`);
  }
  return lines;
};

interface Column<A> {
  readonly header: string;
  readonly value: (row: A) => string;
  /** Shortened with `…` first when the table is too wide. Never an ID. */
  readonly shrink?: boolean;
}

/**
 * A table. On a TTY, aligned columns that shrink optional columns to fit, or
 * compact records when even that is too wide. On a pipe, one tab between columns, a header, and nothing padded or cut, so
 * `cut`, `grep`, and agents read it reliably.
 */
export const table = <A>(
  theme: Theme,
  columns: ReadonlyArray<Column<A>>,
  items: ReadonlyArray<A>
): Array<string> => {
  const cells = items.map((item) =>
    columns.map((column) => column.value(item))
  );
  if (!theme.mode.tty) {
    return [columns.map((column) => column.header), ...cells].map((line) =>
      line.join("\t")
    );
  }
  const gap = 3;
  const widths = columns.map((column, index) =>
    Math.max(
      displayWidth(column.header),
      ...cells.map((line) => displayWidth(line[index] ?? ""))
    )
  );
  const total = () =>
    widths.reduce((sum, width) => sum + width, 0) +
    gap * (widths.length - 1) +
    2;
  for (
    let index = columns.length - 1;
    index >= 0 && total() > theme.mode.columns;
    index--
  ) {
    if (columns[index]?.shrink !== true) continue;
    const over = total() - theme.mode.columns;
    widths[index] = Math.max(
      displayWidth(columns[index]?.header ?? ""),
      (widths[index] ?? 0) - over,
      8
    );
  }
  // Too narrow even with optional columns shortened: one block per row, so no
  // ID or status is ever cut.
  if (total() > theme.mode.columns) {
    return cells.flatMap((line, row) => [
      ...(row > 0 ? [""] : []),
      ...columns.map((column, index) =>
        `  ${padEnd(column.header, LABEL_WIDTH)}${line[index] ?? ""}`.trimEnd()
      ),
    ]);
  }
  const fit = (text: string, width: number) =>
    displayWidth(text) <= width
      ? padEnd(text, width)
      : `${text.slice(0, Math.max(0, width - 1))}…`;
  const line = (values: ReadonlyArray<string>) =>
    `  ${values.map((value, index) => fit(value, widths[index] ?? 0)).join(" ".repeat(gap))}`.trimEnd();
  return [line(columns.map((column) => column.header)), ...cells.map(line)];
};
