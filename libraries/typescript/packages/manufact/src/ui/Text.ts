/**
 * Pure text helpers shared by every renderer: sanitizing remote text,
 * times, durations, and shell quoting.
 */
import { DateTime, Option } from "effect";
import { CliOutput } from "effect/cli";

export const displayWidth = CliOutput.displayWidth;

export const padEnd = (text: string, width: number): string =>
  text + " ".repeat(Math.max(0, width - displayWidth(text)));

/* eslint-disable no-control-regex -- matching control characters is the point */
const ESCAPES =
  /\u001B(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007\u001B]*(?:\u0007|\u001B\\)|[@-Z\\-_])/g;
const CONTROLS = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F]/g;
/* eslint-enable no-control-regex */

/**
 * Make text from Cloud safe to print: drop terminal escape sequences and
 * control characters, so a deployment name or an API message can't move the
 * cursor or recolor the terminal. Keeps only the first line.
 */
export const sanitize = (text: string, maxLength = 300): string => {
  const line = (text.split(/\r?\n/, 1)[0] ?? "")
    .replace(ESCAPES, "")
    .replace(CONTROLS, "");
  return line.length > maxLength ? `${line.slice(0, maxLength - 1)}…` : line;
};

/** Compact duration for tables and status lines: `42ms`, `3.4s`, `2m 10s`, `1h 5m`. */
export const compactDuration = (millis: number): string => {
  if (millis < 1000) return `${Math.max(0, Math.round(millis))}ms`;
  const seconds = millis / 1000;
  if (seconds < 10) return `${(Math.floor(seconds * 10) / 10).toString()}s`;
  if (seconds < 60) return `${Math.floor(seconds)}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    const rest = Math.floor(seconds % 60);
    return rest === 0 ? `${minutes}m` : `${minutes}m ${rest}s`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
};

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** Table age: relative under 7 days (`2m`, `5h`, `3d`), then `Mar 5, 2026`. */
export const age = (at: DateTime.Utc, now: DateTime.Utc): string => {
  const millis = DateTime.toEpochMillis(now) - DateTime.toEpochMillis(at);
  const minutes = Math.floor(millis / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  const date = DateTime.toDate(DateTime.toUtc(at));
  return `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
};

/** Detail view time: local time with its zone, plus the age. */
export const localTime = (at: DateTime.Utc, now: DateTime.Utc): string => {
  const date = DateTime.toDate(at);
  const parts = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZoneName: "short",
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";
  const stamp = `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")} ${part("timeZoneName")}`;
  const ago = age(at, now);
  // Past a week, `age` is a date, which the stamp already says.
  if (ago === "now") return `${stamp} (just now)`;
  return /^\d+[mhd]$/.test(ago) ? `${stamp} (${ago} ago)` : stamp;
};

/** Parse an API timestamp. Unparseable input reads as absent, never as now. */
export const parseTime = (
  value: string | null | undefined
): Option.Option<DateTime.Utc> =>
  value ? DateTime.make(value).pipe(Option.map(DateTime.toUtc)) : Option.none();

/** ISO 8601 UTC, for non-TTY output. */
export const isoTime = (at: DateTime.Utc): string => DateTime.formatIso(at);

const SAFE_ARG = /^[A-Za-z0-9_@%+=:,./-]+$/;

/** Quote one argument for POSIX shells. Placeholders stay readable. */
const quoteArg = (arg: string): string =>
  SAFE_ARG.test(arg) || /^<[A-Z_]+>$/.test(arg)
    ? arg
    : `'${arg.replace(/'/g, `'\\''`)}'`;

export const commandLine = (argv: ReadonlyArray<string>): string =>
  argv.map(quoteArg).join(" ");
