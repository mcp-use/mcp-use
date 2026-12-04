/**
 * Options every command accepts, before or after the command path.
 *
 * `--json`, `--non-interactive`, and `--no-color` shape output before parsing
 * finishes, so `Mode` reads them too (see `scanSwitches`); they are declared
 * here so the parser accepts them and help lists them.
 */
import { Option } from "effect";
import { Flag, GlobalFlag } from "effect/cli";

const Json = GlobalFlag.Setting("json")({
  flag: Flag.Boolean("json").pipe(
    Flag.withDescription("Print the result as JSON"),
    Flag.withDefault(false)
  ),
});

const NonInteractive = GlobalFlag.Setting("non-interactive")({
  flag: Flag.Boolean("non-interactive").pipe(
    Flag.withDescription("Never prompt; fail with the required inputs instead"),
    Flag.withDefault(false)
  ),
});

const NoColor = GlobalFlag.Setting("no-color")({
  flag: Flag.Boolean("no-color").pipe(
    Flag.withoutNegation,
    Flag.withDescription("Disable color"),
    Flag.withDefault(false)
  ),
});

export const Debug = GlobalFlag.Setting("debug")({
  flag: Flag.Boolean("debug").pipe(
    Flag.withAlias("d"),
    Flag.withDescription("Print requests and timings to stderr"),
    Flag.withDefault(false)
  ),
});

const ORG =
  /^(?:[a-z0-9][a-z0-9-]{0,62}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

export const Org = GlobalFlag.Setting("org")({
  flag: Flag.String("org").pipe(
    Flag.withMetavar("ORG"),
    Flag.withDescription(
      "Organization to act in, by slug or ID (default: MANUFACT_ORG, then the current one)"
    ),
    Flag.filterMap(
      (value) => (ORG.test(value) ? Option.some(value) : Option.none()),
      () => "Organization slugs use lowercase letters, numbers, and hyphens."
    ),
    Flag.optional
  ),
});

export const Token = GlobalFlag.Setting("token")({
  flag: Flag.Redacted("token").pipe(
    Flag.withAlias("t"),
    Flag.withMetavar("TOKEN"),
    Flag.withDescription(
      "API key to use; prefer MANUFACT_TOKEN, which stays out of process lists"
    ),
    Flag.optional
  ),
});

export const GlobalConfig = GlobalFlag.Setting("global-config")({
  flag: Flag.String("global-config").pipe(
    Flag.withAlias("Q"),
    Flag.withMetavar("DIR"),
    Flag.withDescription(
      "Path to the CLI config directory (default: ~/.manufact)"
    ),
    Flag.optional
  ),
});

export const all = [
  Json,
  NonInteractive,
  NoColor,
  Debug,
  Org,
  Token,
  GlobalConfig,
] as const;

export const isOrgSelector = (value: string) => ORG.test(value);
