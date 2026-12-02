import { mkdir, readdir, stat, writeFile } from "node:fs/promises";
import { extname, join, sep } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";

import { cloudHelp } from "../help.js";
import { parseCommandArgs, runCommand } from "../../core/command.js";
import { CommandError, UsageError } from "../../core/errors.js";
import { fields, plain } from "../../core/format.js";
import { confirm } from "../../core/prompt.js";
import { withProgress } from "../../core/progress.js";
import { cloudWebUrl } from "../cloud-api.js";
import { connectProject, PROJECT_OPTIONS } from "../project/resolve.js";
import { startRuns, type UnstartedSuite } from "./start.js";
import {
  createBody,
  exportWarning,
  needsMigration,
  HARNESSES,
  parseSuiteFile,
  readSuiteFileText,
  SuiteFileError,
  suiteFileText,
  updateBody,
  type CreateBody,
  type SuiteFile,
  type UpdateBody,
} from "./config.js";
import {
  createLiveReport,
  duration,
  finished,
  formatReport,
  formatRunList,
  formatRunsMarkdown,
  formatRunsStarted,
  formatRuntimeOptions,
  formatSuite,
  formatSuiteList,
  selectRuntimeOptions,
  verdict,
  type Run,
  type Suite,
} from "./output.js";

const USAGE =
  "mcp-use evals <push|list|get|export|create|update|rm|run|runs|report|cancel|migrate|options|models> [options]";
const COMMANDS = [
  "push",
  "list",
  "get",
  "export",
  "create",
  "update",
  "rm",
  "run",
  "runs",
  "report",
  "cancel",
  "migrate",
  "options",
  "models",
];
const SUITE_FILE_EXTENSIONS = new Set([".yaml", ".yml", ".json"]);
/** Default `--wait` limit, in seconds. */
const WAIT_TIMEOUT = 1800;

type Connected = Awaited<ReturnType<typeof connectProject>>;
type Cloud = Connected["cloud"];

/** Define eval suites as files, run them on Cloud, and read results. */
export async function runEvals(argv: readonly string[]): Promise<number> {
  const help = cloudHelp("evals", argv);
  if (argv.includes("--help") || argv.includes("-h")) {
    process.stdout.write(help);
    return 0;
  }
  // Set when a command prints its result but must still exit 1: a file that
  // failed to push, or a run that did not pass under --wait.
  let failed = false;
  const code = await runCommand(argv, help, async (output) => {
    const command = argv[0] === "remove" ? "rm" : argv[0];
    if (!COMMANDS.includes(command ?? ""))
      throw new UsageError(`Usage: ${USAGE}`);
    const args = argv.slice(1);
    if (command === "models") return output.result(...(await models(args)));

    const { values, positionals } = parse(command!, args);
    const limit = Number(values.limit ?? 30),
      skip = Number(values.skip ?? 0);
    if (
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      !Number.isSafeInteger(skip) ||
      skip < 0
    )
      throw new UsageError(
        "Pass --limit between 1 and 100 and a non-negative --skip."
      );
    const timeout = Number(values.timeout ?? WAIT_TIMEOUT);
    if (!Number.isSafeInteger(timeout) || timeout < 1)
      throw new UsageError("Pass --timeout as a positive number of seconds.");
    const harness =
      typeof values.harness === "string" ? values.harness : undefined;
    if (
      harness !== undefined &&
      !(HARNESSES as readonly string[]).includes(harness)
    )
      throw new UsageError(
        `Pass --harness as one of: ${HARNESSES.join(", ")}.`
      );
    if (command === "run" && (values.all === true) === positionals.length > 0)
      throw new UsageError(
        "Pass suite IDs (UUID or slug) or --all, not both.\nUsage: mcp-use evals run <suite-id...>|--all"
      );
    const jsonFile =
      typeof values["json-file"] === "string" ? values["json-file"] : undefined;
    const markdownFile =
      typeof values["markdown-file"] === "string"
        ? values["markdown-file"]
        : undefined;
    if (markdownFile !== undefined && values.wait !== true)
      throw new UsageError("--markdown-file needs --wait.");
    const profile =
      typeof values.profile === "string" ? values.profile.trim() : undefined;
    if (profile === "") throw new UsageError("Pass --profile as a profile ID.");
    if (markdownFile !== undefined && markdownFile === jsonFile)
      throw new UsageError(
        "--json-file and --markdown-file must use different paths."
      );
    if (
      (command === "create" || command === "update") &&
      typeof values.file !== "string"
    )
      throw new UsageError("Pass --file <suite.yaml>.");

    // Read and validate every file before connecting, so a missing path
    // never reaches Cloud. Push reports invalid files once it has also
    // checked each `id` against the server's suites.
    const files =
      command === "push"
        ? await Promise.all((await suiteFiles(positionals)).map(loadSuiteFile))
        : [];
    // Suites selected on the command line by ID (UUID or slug): names aren't unique.
    const ids = ["get", "export", "update", "rm", "run", "migrate"].includes(
      command!
    )
      ? positionals
      : typeof values.suite === "string"
        ? [values.suite]
        : [];
    const file =
      typeof values.file === "string"
        ? await requireSuiteFile(values.file)
        : undefined;
    if (
      (command === "rm" &&
        !(await confirm(`Delete eval suite ${ids[0]} and all of its runs?`, {
          yes: values.yes === true,
          json: output.json,
        }))) ||
      (command === "cancel" &&
        !(await confirm(
          `Cancel the remaining executions of run ${positionals[0]}?`,
          {
            yes: values.yes === true,
            json: output.json,
          }
        )))
    )
      return;

    const project = await connectProject(values);
    const { cloud } = project;
    const found = await cloud.call(
      cloud.client.GET("/api/v1/servers/{id}", {
        params: { path: { id: project.server } },
      })
    );
    const serverId = found.id;
    const serverName = found.name ?? found.slug ?? serverId;
    const dashboardUrl = `${cloudWebUrl()}/cloud/${encodeURIComponent(cloud.organization.slug ?? cloud.organization.id)}/servers/${encodeURIComponent(serverId)}/evals/suites`;
    const api = evalApi(cloud, serverId);
    const suites = ids.length > 0 ? await resolveSuites(api, ids) : [];

    if (command === "push") {
      const dryRun = values["dry-run"] === true;
      const { plans, errors } = planWrites(
        files,
        requireSlugs(await api.suites())
      );
      if (errors.length > 0) {
        // Nothing is written until every file is valid and names its own suite.
        failed = true;
        return output.result(
          { results: errors, written: false, dashboardUrl },
          [
            ...errors.map(
              (result) => `✗ ${plain(result.path)}\n  ${plain(result.message)}`
            ),
            "",
            "Nothing was pushed: fix these files and push again.",
          ].join("\n")
        );
      }
      const verb = (action: "created" | "updated") =>
        dryRun
          ? action === "created"
            ? "Would create"
            : "Would update"
          : action === "created"
            ? "Created"
            : "Updated";
      // Each suite is its own request: one Cloud rejects doesn't stop the rest.
      const results: PushResult[] = [];
      for (const plan of plans) {
        const action = plan.target ? "updated" : "created";
        if (dryRun) {
          results.push({
            path: plan.path,
            action,
            suite: {
              id: plan.target?.id ?? null,
              slug: plan.target?.slug ?? plan.file.id,
              name: plan.file.name,
            },
          });
          continue;
        }
        try {
          const saved = plan.target
            ? await api.update(
                plan.target.id,
                updateBody(plan.file, plan.target)
              )
            : await api.create(createBody(plan.file));
          results.push({
            path: plan.path,
            action,
            suite: { id: saved.id, slug: saved.slug, name: saved.name },
          });
        } catch (error) {
          if (!(error instanceof CommandError)) throw error;
          failed = true;
          results.push({
            path: plan.path,
            code: error.code,
            message: error.message,
          });
        }
      }
      const notPushed = results.filter((result) => "message" in result).length;
      return output.result(
        { results, dryRun, dashboardUrl },
        [
          ...results.map((result) =>
            "message" in result
              ? `✗ ${plain(result.path)}\n  ${plain(result.message)}`
              : `✓ ${verb(result.action)} ${plain(result.suite.slug)} (“${plain(result.suite.name)}”) from ${plain(result.path)}`
          ),
          ...(notPushed > 0
            ? [
                "",
                notPushed === results.length
                  ? notPushed === 1
                    ? "The file was not pushed."
                    : `None of the ${notPushed} files were pushed.`
                  : `${notPushed} of ${results.length} files ${notPushed === 1 ? "was" : "were"} not pushed; the others were.`,
              ]
            : []),
        ].join("\n")
      );
    }
    if (command === "migrate") {
      const dryRun = values["dry-run"] === true;
      // Without IDs, every suite still in the old format; named suites are all reported.
      const targets =
        positionals.length > 0
          ? suites
          : (await api.suites()).filter((suite) => needsMigration(suite));
      const results: Array<{
        id: string;
        slug: string;
        name: string;
        migrated: boolean;
        code?: string;
        message?: string;
      }> = [];
      // One suite Cloud rejects doesn't stop the others; it's reported and the command exits 1.
      for (const suite of targets) {
        const ref = { id: suite.id, slug: suite.slug, name: suite.name };
        if (!needsMigration(suite) || dryRun) {
          results.push({ ...ref, migrated: false });
          continue;
        }
        try {
          const { migrated } = await api.migrate(suite.id);
          results.push({ ...ref, migrated });
        } catch (error) {
          if (!(error instanceof CommandError)) throw error;
          failed = true;
          results.push({
            ...ref,
            migrated: false,
            code: error.code,
            message: error.message,
          });
        }
      }
      const label = (result: (typeof results)[number]) =>
        `${plain(result.slug || result.id)} (“${plain(result.name)}”)`;
      const pending = new Set(
        targets.filter((suite) => needsMigration(suite)).map((s) => s.id)
      );
      return output.result(
        { results, dryRun, dashboardUrl },
        results.length === 0
          ? "No suites use the old multi-turn format."
          : results
              .map((result) =>
                result.message !== undefined
                  ? `✗ ${label(result)}\n  ${plain(result.message)}`
                  : result.migrated
                    ? `✓ Migrated ${label(result)}: its turns are now the task, and their checks are required tools.`
                    : dryRun && pending.has(result.id)
                      ? `Would migrate ${label(result)}`
                      : `· ${label(result)} is already in the new format.`
              )
              .join("\n")
      );
    }
    if (command === "list") {
      const suites = await api.suites();
      return output.result(
        { suites: suites.map(publicSuite), dashboardUrl },
        formatSuiteList(suites, serverName)
      );
    }
    if (command === "get" || command === "export") {
      const suite = suites[0]!;
      if (needsMigration(suite)) throw migrationError(suite, command);
      const yaml = suiteFileText(readableSuite(suite));
      if (command === "get")
        return output.result(
          { suite: publicSuite(suite), dashboardUrl },
          formatSuite(suite, yaml)
        );
      // The YAML starts with the same warning as a comment.
      const warning = exportWarning(readableSuite(suite));
      const warned = warning === undefined ? {} : { warning };
      if (typeof values.out !== "string")
        return output.result({ id: suite.id, yaml, ...warned }, yaml.trimEnd());
      // A directory gets the file `<slug>.yaml`.
      const toDirectory =
        values.out.endsWith("/") ||
        values.out.endsWith(sep) ||
        (await stat(values.out).then(
          (found) => found.isDirectory(),
          () => false
        ));
      const out = toDirectory
        ? join(values.out, `${suite.slug}.yaml`)
        : values.out;
      try {
        if (toDirectory) await mkdir(values.out, { recursive: true });
        await writeFile(out, yaml);
      } catch (error) {
        throw new CommandError(
          "write_failed",
          `Could not write ${out}: ${(error as NodeJS.ErrnoException).code ?? messageOf(error)}.`
        );
      }
      return output.result(
        { id: suite.id, path: out, ...warned },
        `✓ Wrote ${plain(out)}${warning === undefined ? "" : `\n! ${plain(warning)}`}`
      );
    }
    if (command === "create" || command === "update") {
      const path = String(values.file);
      const { plans, errors } = planWrites(
        [{ path, file: file! }],
        requireSlugs(await api.suites())
      );
      if (errors.length > 0)
        throw new UsageError(`${plain(path)}: ${plain(errors[0]!.message)}`);
      const { target } = plans[0]!;
      if (command === "create" && target)
        throw new CommandError(
          "eval_suite_exists",
          `An eval suite with the ID “${file!.id}” already exists (“${target.name}”).`,
          undefined,
          [
            {
              description: "Replace it",
              command: `mcp-use evals update ${target.slug} --file ${path}`,
            },
          ]
        );
      if (command === "update" && target?.id !== suites[0]!.id)
        throw new UsageError(
          `${plain(path)} has the ID “${plain(file!.id)}”, not suite ${plain(ids[0]!)}. A file updates the suite its id names; use mcp-use evals push.`
        );
      const saved = target
        ? await api.update(target.id, updateBody(file!, target))
        : await api.create(createBody(file!));
      return output.result(
        { id: saved.id, slug: saved.slug, name: saved.name, dashboardUrl },
        `✓ ${command === "create" ? "Created" : "Updated"} eval suite “${plain(saved.name)}”\n${fields(
          [
            ["ID", saved.slug],
            ["UUID", saved.id],
          ]
        )}`
      );
    }
    if (command === "rm") {
      const { id, slug, name } = suites[0]!;
      await api.remove(id);
      return output.result(
        { id, slug, name, deleted: true },
        `✓ Deleted eval suite “${plain(name)}”\n${fields([
          ["ID", slug],
          ["UUID", id],
        ])}`
      );
    }
    if (command === "run") {
      const selected =
        values.all === true
          ? (await api.suites()).filter((suite) => suite.enabled)
          : suites;
      const ids = [...new Set(selected.map((suite) => suite.id))];
      if (ids.length === 0)
        throw new CommandError(
          "no_eval_suites",
          "No enabled eval suites to run.",
          undefined,
          [
            {
              description: "Create a suite",
              command: "mcp-use evals push <suite.yaml>",
            },
          ]
        );
      const branch =
        typeof values.branch === "string" ? values.branch : undefined;
      const names = new Map(selected.map((suite) => [suite.id, suite.name]));
      // Old multi-turn suites still run, with the command that migrates them.
      const migrate = selected.filter(needsMigration).map((suite) => {
        const ref = suite.slug || suite.id;
        return {
          id: suite.id,
          slug: suite.slug,
          name: suite.name,
          editUrl: `${dashboardUrl}/${encodeURIComponent(suite.id)}/edit`,
          command: `mcp-use evals migrate ${ref} --server ${serverId}`,
        };
      });
      const migrateField =
        migrate.length > 0 ? { needsMigration: migrate } : {};
      if (migrate.length > 0)
        process.stderr.write(
          `${[
            ...migrate.map(
              (suite) =>
                `! Eval suite ${plain(suite.slug || suite.id)} uses the deprecated multi-turn format. Migrate it now by running: ${suite.command}`
            ),
            ...(migrate.length > 1
              ? [
                  `! To migrate every suite on this server still in the old format, run: mcp-use evals migrate --server ${serverId}`,
                ]
              : []),
            `! What migrating changes: ${MIGRATION_DOCS_URL}`,
          ].join("\n")}\n`
        );
      // Named in every output, so a log says which account the results are for.
      const runProfile =
        profile === undefined
          ? undefined
          : { id: profile, name: await api.profileName(profile) };
      // One suite that can't start doesn't stop the others; see start.ts.
      const { started, notStarted, firstError } = await startRuns(api, ids, {
        branch,
        profile,
        names,
      });
      // Lets CI read the result while the log keeps the readable report.
      const writeJson = async (value: unknown) => {
        if (jsonFile !== undefined)
          await writeFile(jsonFile, `${JSON.stringify(value)}\n`);
      };
      const writeMarkdown = async (runs: readonly Run[]) => {
        if (markdownFile !== undefined)
          await writeFile(
            markdownFile,
            `${formatRunsMarkdown(runs, { serverName, dashboardUrl, branch, names, profile: runProfile?.name, notStarted })}\n`
          );
      };
      if (started.length === 0) {
        // The files still list every suite, so a CI report shows why none ran.
        await writeJson({
          runs: [],
          notStarted,
          dashboardUrl,
          ...(runProfile ? { profile: runProfile } : {}),
          ...migrateField,
        });
        if (values.wait === true) await writeMarkdown([]);
        // One error accounts for every suite when the first failure stopped the rest.
        const single =
          firstError !== undefined &&
          notStarted.slice(1).every((suite) => suite.attempts === 0);
        throw new CommandError(
          firstError?.code ?? "eval_start_failed",
          single
            ? firstError.message
            : `Could not start any of the ${notStarted.length} eval suites:\n${formatNotStarted(notStarted)}`,
          undefined,
          single ? firstError.nextSteps : []
        );
      }
      // Suites that didn't start fail the command once the started runs are reported.
      if (notStarted.length > 0) failed = true;
      const notStartedField = notStarted.length > 0 ? { notStarted } : {};
      if (values.wait !== true) {
        await writeJson({
          runs: started,
          ...notStartedField,
          dashboardUrl,
          ...(runProfile ? { profile: runProfile } : {}),
          ...migrateField,
        });
        return output.result(
          {
            runs: started,
            ...notStartedField,
            dashboardUrl,
            ...(runProfile ? { profile: runProfile } : {}),
            ...migrateField,
          },
          [
            ...started.map(
              (run) =>
                `✓ Started run ${run.id} (${plain(names.get(run.suiteId) ?? run.suiteId)})`
            ),
            ...(runProfile ? [`  Profile: ${plain(runProfile.name)}`] : []),
            ...(notStarted.length > 0
              ? [
                  "",
                  notStartedHeading(notStarted),
                  formatNotStarted(notStarted),
                ]
              : []),
            "",
            `Results: mcp-use evals report ${started.map((run) => run.id).join(" ")}`,
          ].join("\n")
        );
      }
      // The readable output streams: run links now, then a line per finished
      // execution, so a CI log shows progress while the runs go on.
      const startedAt = Date.now();
      const live = createLiveReport({ names, dashboardUrl, startedAt });
      let printedEvents = false;
      if (!output.json)
        process.stdout.write(
          `${formatRunsStarted(started, { serverName, dashboardUrl, branch, names, profile: runProfile?.name })}\n\n`
        );
      // Stopping the command (Ctrl+C, or a cancelled CI job) cancels the runs it started.
      let polledRuns: readonly Run[] = [];
      const stopCancellingOnSignal = cancelRunsOnSignal(api, () =>
        started
          .filter(
            (run) =>
              !polledRuns.some(
                (polled) => polled.id === run.id && finished(polled)
              )
          )
          .map((run) => ({
            id: run.id,
            name: names.get(run.suiteId) ?? run.suiteId,
          }))
      );
      const runs = await withProgress(
        `Waiting for ${started.length} eval run${started.length === 1 ? "" : "s"}`,
        output.json,
        (progress) =>
          waitForRuns(
            api,
            started.map((run) => run.id),
            timeout * 1000,
            (polled) => {
              polledRuns = polled;
              if (output.json) return;
              const now = Date.now();
              for (const line of live.update(polled, now)) {
                progress.print(line);
                printedEvents = true;
              }
              const done = polled.filter(finished).length;
              progress.update(
                `${done} of ${polled.length} suite${polled.length === 1 ? "" : "s"} done · ${duration(now - startedAt)}`
              );
            }
          )
      );
      stopCancellingOnSignal();
      if (!output.json)
        process.stdout.write(
          `${printedEvents ? "\n" : ""}${live.summary(runs, Date.now())}\n\n`
        );
      // On a timeout the files still get the runs as they stand.
      await writeJson({
        runs,
        ...notStartedField,
        dashboardUrl,
        ...(runProfile ? { profile: runProfile } : {}),
        ...migrateField,
      });
      await writeMarkdown(runs);
      const pending = runs.filter((run) => !finished(run));
      if (pending.length > 0)
        throw new CommandError(
          "eval_wait_timeout",
          `Timed out waiting for ${pending.length} eval run(s): ${pending.map(verdict).join(", ")}. They keep running on Cloud.`,
          undefined,
          [
            {
              description: "Check the results later",
              command: `mcp-use evals report ${pending.map((run) => run.id).join(" ")}`,
            },
          ]
        );
      failed = failed || !runs.every((run) => run.pass === true);
      return output.result(
        {
          runs,
          ...notStartedField,
          dashboardUrl,
          ...(runProfile ? { profile: runProfile } : {}),
          ...migrateField,
        },
        [
          ...runs.map((run) => formatReport(run, { names, dashboardUrl })),
          ...(notStarted.length > 0
            ? [
                `${notStartedHeading(notStarted)}\n${formatNotStarted(notStarted)}`,
              ]
            : []),
        ].join("\n")
      );
    }
    if (command === "runs") {
      const page = await api.runs({
        limit,
        skip,
        suiteId: suites[0]?.id,
      });
      // Human output names each suite; JSON keeps the API page as is.
      const names = output.json
        ? new Map<string, string>()
        : new Map((await api.suites()).map((item) => [item.id, item.name]));
      return output.result(page, formatRunList(page.items, page.total, names));
    }
    if (command === "report") {
      const runs: Run[] = [];
      for (const runId of new Set(positionals)) runs.push(await api.run(runId));
      // Human output names each suite; JSON keeps the runs as Cloud returns them.
      const names = output.json
        ? new Map<string, string>()
        : new Map((await api.suites()).map((item) => [item.id, item.name]));
      return output.result(
        { runs },
        runs.map((run) => formatReport(run, { names, dashboardUrl })).join("\n")
      );
    }
    if (command === "cancel") {
      const runId = positionals[0]!;
      const result = await api.cancel(runId);
      return output.result(
        { id: runId, ...result },
        `✓ Cancelled run\n${fields([["ID", runId]])}`
      );
    }
    const filter = {
      harness,
      query: typeof values.query === "string" ? values.query : undefined,
    };
    const options = selectRuntimeOptions(await api.options(), filter);
    return output.result(options, formatRuntimeOptions(options, filter));
  });
  return code === 0 && failed ? 1 : code;
}

/** Parse one subcommand's flags; push, run and report take several IDs or paths. */
function parse(command: string, argv: readonly string[]) {
  const options = {
    ...PROJECT_OPTIONS,
    json: { type: "boolean" },
    ...(command === "export" ? { out: { type: "string" as const } } : {}),
    ...(command === "push" || command === "migrate"
      ? { "dry-run": { type: "boolean" as const } }
      : {}),
    ...(command === "create" || command === "update"
      ? { file: { type: "string" as const } }
      : {}),
    ...(command === "options"
      ? {
          harness: { type: "string" as const },
          query: { type: "string" as const },
        }
      : {}),
    ...(command === "rm" || command === "cancel"
      ? { yes: { type: "boolean" as const } }
      : {}),
    ...(command === "run"
      ? {
          all: { type: "boolean" as const },
          branch: { type: "string" as const },
          wait: { type: "boolean" as const },
          timeout: { type: "string" as const },
          "json-file": { type: "string" as const },
          "markdown-file": { type: "string" as const },
          profile: { type: "string" as const },
        }
      : {}),
    ...(command === "runs"
      ? {
          suite: { type: "string" as const },
          limit: { type: "string" as const },
          skip: { type: "string" as const },
        }
      : {}),
  } as const;
  const usage = `mcp-use evals ${command} --help`;
  if (
    command === "push" ||
    command === "run" ||
    command === "migrate" ||
    command === "report"
  ) {
    let parsed;
    try {
      parsed = parseArgs({
        args: [...argv],
        options,
        allowPositionals: true,
        strict: true,
      });
    } catch (error) {
      throw new UsageError(`${messageOf(error)}\nUsage: ${usage}`);
    }
    if (
      command !== "run" &&
      command !== "migrate" &&
      parsed.positionals.length === 0
    )
      throw new UsageError(
        `Usage: mcp-use evals ${command} ${command === "push" ? "<path...>" : "<run-id...>"}`
      );
    return parsed;
  }
  return parseCommandArgs(argv, {
    options,
    positionals: ["get", "export", "update", "rm", "cancel"].includes(command)
      ? 1
      : 0,
    usage,
  });
}

/** Typed eval routes for one server. */
/**
 * Fail when Cloud returns suites without slugs: an older Cloud can't match a
 * file's `id`, so writing to it would create a duplicate on every push.
 */
function requireSlugs<T extends { slug?: string | null }>(
  suites: T[]
): Array<T & { slug: string }> {
  if (suites.some((suite) => typeof suite.slug !== "string" || !suite.slug))
    throw new CommandError(
      "eval_suite_ids_unsupported",
      "This Manufact Cloud doesn't support suite IDs (slugs) yet, so suite files can't be written to it. Selecting suites by UUID still works."
    );
  return suites as Array<T & { slug: string }>;
}

function evalApi(cloud: Cloud, serverId: string) {
  const path = { serverId };
  const suiteNotFound = {
    notFound: {
      code: "eval_suite_not_found",
      nextSteps: [
        { description: "List eval suites", command: "mcp-use evals list" },
      ],
    },
  };
  const runNotFound = {
    notFound: {
      code: "eval_run_not_found",
      nextSteps: [
        { description: "List eval runs", command: "mcp-use evals runs" },
      ],
    },
  };
  const api = {
    suites: () =>
      cloud.call(
        cloud.client.GET("/api/v1/server-evals/{serverId}/suites", {
          params: { path },
        })
      ),
    create: async (body: CreateBody) =>
      requireSlugs([
        await cloud.call(
          cloud.client.POST("/api/v1/server-evals/{serverId}/suites", {
            params: { path },
            body,
          })
        ),
      ])[0]!,
    update: async (suiteId: string, body: UpdateBody) =>
      requireSlugs([
        await cloud.call(
          cloud.client.PATCH(
            "/api/v1/server-evals/{serverId}/suites/{suiteId}",
            {
              params: { path: { ...path, suiteId } },
              body,
            }
          ),
          suiteNotFound
        ),
      ])[0]!,
    migrate: (suiteId: string) =>
      cloud.call(
        cloud.client.POST(
          "/api/v1/server-evals/{serverId}/suites/{suiteId}/migrate",
          { params: { path: { ...path, suiteId } } }
        ),
        suiteNotFound
      ),
    remove: (suiteId: string) =>
      cloud.call(
        cloud.client.DELETE(
          "/api/v1/server-evals/{serverId}/suites/{suiteId}",
          {
            params: { path: { ...path, suiteId } },
          }
        ),
        suiteNotFound
      ),
    start: (
      suiteId: string,
      branch: string | undefined,
      profileId: string | undefined
    ) =>
      cloud.call(
        cloud.client.POST(
          "/api/v1/server-evals/{serverId}/suites/{suiteId}/runs",
          {
            params: {
              path: { ...path, suiteId },
              ...(branch === undefined && profileId === undefined
                ? {}
                : {
                    query: {
                      ...(branch === undefined ? {} : { branch }),
                      ...(profileId === undefined ? {} : { profileId }),
                    },
                  }),
            },
          }
        ),
        suiteNotFound
      ),
    runs: (query: {
      limit: number;
      skip: number;
      suiteId?: string | undefined;
    }) =>
      cloud.call(
        cloud.client.GET("/api/v1/server-evals/{serverId}/runs", {
          params: {
            path,
            query: {
              limit: query.limit,
              skip: query.skip,
              ...(query.suiteId === undefined
                ? {}
                : { suiteId: query.suiteId }),
            },
          },
        })
      ),
    run: (runId: string) =>
      cloud.call(
        cloud.client.GET("/api/v1/server-evals/{serverId}/runs/{runId}", {
          params: { path: { ...path, runId } },
        }),
        runNotFound
      ),
    cancel: (runId: string) =>
      cloud.call(
        cloud.client.POST(
          "/api/v1/server-evals/{serverId}/runs/{runId}/cancel",
          {
            params: { path: { ...path, runId } },
          }
        ),
        runNotFound
      ),
    options: () =>
      cloud.call(
        cloud.client.GET("/api/v1/server-evals/{serverId}/runtime-options", {
          params: { path },
        })
      ),
    /**
     * How outputs name a profile: its label or account name, with the
     * account's email. Falls back to the ID when the profile can't be read
     * (another organization's, or no permission): naming it is best effort.
     */
    profileName: async (profileId: string): Promise<string> => {
      try {
        const { items } = await cloud.call(
          cloud.client.GET("/api/v1/organizations/{id}/profiles", {
            params: { path: { id: cloud.organization.id } },
          })
        );
        const found = items.find((item) => item.id === profileId);
        const name = found?.label || found?.account?.name || "";
        const email = found?.account?.email || "";
        if (name && email && name !== email) return `${name} (${email})`;
        return name || email || profileId;
      } catch {
        return profileId;
      }
    },
  };
  return api;
}
type EvalApi = ReturnType<typeof evalApi>;

/**
 * The suites `ids` select, in order. A suite ID is a UUID or a slug; a UUID
 * match wins. Fails on an ID no suite has.
 */
async function resolveSuites(
  api: EvalApi,
  ids: readonly string[]
): Promise<Suite[]> {
  const suites = await api.suites();
  return ids.map((id) => {
    const found =
      suites.find((suite) => suite.id === id) ??
      suites.find((suite) => suite.slug === id);
    if (found) return found;
    throw new CommandError(
      "eval_suite_not_found",
      `No eval suite has the ID “${id}”. Pass suite IDs (UUID or slug); names and files aren't accepted.`,
      undefined,
      [{ description: "List eval suites", command: "mcp-use evals list" }]
    );
  });
}

/** A suite file read and validated, or why it can't be used. */
type LoadedSuiteFile =
  | { path: string; file: SuiteFile }
  | { path: string; message: string };

/** Read and validate one suite file; an invalid one is returned with its error. */
async function loadSuiteFile(path: string): Promise<LoadedSuiteFile> {
  try {
    return { path, file: parseSuiteFile(await readSuiteFileText(path)) };
  } catch (error) {
    if (!(error instanceof SuiteFileError)) throw error;
    return { path, message: error.message };
  }
}

/** Read and validate the suite file `create` and `update` take. */
async function requireSuiteFile(path: string): Promise<SuiteFile> {
  const loaded = await loadSuiteFile(path);
  if ("message" in loaded)
    throw new UsageError(`${plain(path)}: ${plain(loaded.message)}`);
  return loaded.file;
}

/** One file's result from `push`. */
type PushResult =
  | {
      path: string;
      action: "created" | "updated";
      suite: { id: string | null; slug: string; name: string };
    }
  | { path: string; code: string; message: string };

/**
 * The suite each valid file writes: the existing suite its `id` names (a
 * UUID match wins over a slug), or a new one with that slug. A UUID no suite
 * has, or a suite two files name, is an error. Errors follow file order.
 */
function planWrites(
  files: readonly LoadedSuiteFile[],
  suites: readonly Suite[]
): {
  plans: Array<{ path: string; file: SuiteFile; target: Suite | undefined }>;
  errors: Array<{ path: string; message: string }>;
} {
  const byRef = new Map<string, Suite>();
  for (const suite of suites) byRef.set(suite.slug, suite);
  for (const suite of suites) byRef.set(suite.id, suite);
  const claimed = new Map<string, string>();
  const plans: Array<{
    path: string;
    file: SuiteFile;
    target: Suite | undefined;
  }> = [];
  const errors: Array<{ path: string; message: string }> = [];
  for (const loaded of files) {
    if ("message" in loaded) {
      errors.push(loaded);
      continue;
    }
    const { path, file } = loaded;
    const target = byRef.get(file.id);
    if (!target && file.idIsUuid) {
      errors.push({
        path,
        message: `id: no suite on this server has the UUID ${file.id}`,
      });
      continue;
    }
    const key = target?.id ?? `slug:${file.id}`;
    const other = claimed.get(key);
    if (other !== undefined) {
      errors.push({ path, message: `id: ${other} already names this suite` });
      continue;
    }
    claimed.set(key, path);
    plans.push({ path, file, target });
  }
  return { plans, errors };
}

/**
 * A suite with the fields a file holds. A server-bound CI token lists suites
 * without them, so `get` and `export` need a signed-in account.
 */
function readableSuite(suite: Suite) {
  if (!Array.isArray((suite as Partial<Suite>).clients))
    throw new CommandError(
      "eval_suite_unreadable",
      "This credential can list suites but not read their definitions. Sign in with an account, or use an API key, to get or export a suite."
    );
  return suite;
}

/** Expand files and directories (one level deep) into suite files, in a stable order. */
async function suiteFiles(paths: readonly string[]): Promise<string[]> {
  const files: string[] = [];
  for (const path of paths) {
    const info = await stat(path).catch(() => undefined);
    if (info === undefined)
      throw new UsageError(`No such file or directory: ${path}`);
    if (!info.isDirectory()) {
      files.push(path);
      continue;
    }
    const entries = (await readdir(path, { withFileTypes: true }))
      .filter(
        (entry) =>
          entry.isFile() &&
          SUITE_FILE_EXTENSIONS.has(extname(entry.name).toLowerCase())
      )
      .map((entry) => join(path, entry.name))
      .sort();
    if (entries.length === 0)
      throw new UsageError(`No .yaml, .yml, or .json files in ${path}.`);
    files.push(...entries);
  }
  return [...new Set(files)];
}

/** How long cancelling may take after a signal: CI sends SIGTERM 7.5 s after SIGINT. */
const CANCEL_TIMEOUT_MS = 5000;

/**
 * On SIGINT or SIGTERM (Ctrl+C, or a cancelled CI job), cancel the runs
 * `open` returns, report it on stderr, then exit 130 or 143. Signals that
 * arrive while cancelling are ignored: CI can deliver the same signal twice
 * (to the job's process group and through a wrapper), and cancelling is
 * capped at CANCEL_TIMEOUT_MS. Returns a function that removes the handlers.
 */
function cancelRunsOnSignal(
  api: EvalApi,
  open: () => Array<{ id: string; name: string }>
): () => void {
  let stopping = false;
  const onSignal = (signal: NodeJS.Signals) => {
    if (stopping) return;
    stopping = true;
    const runs = open();
    const exit = () => process.exit(signal === "SIGINT" ? 130 : 143);
    if (runs.length === 0) return exit();
    process.stderr.write(
      `\nCancelling ${runs.length} eval run${runs.length === 1 ? "" : "s"}…\n`
    );
    // Each run's answer, kept as it arrives: one slow cancel doesn't hide the others.
    const results: Array<PromiseSettledResult<unknown> | undefined> = runs.map(
      () => undefined
    );
    const cancels = Promise.all(
      runs.map((run, i) =>
        api.cancel(run.id).then(
          (value) => (results[i] = { status: "fulfilled", value }),
          (reason: unknown) => (results[i] = { status: "rejected", reason })
        )
      )
    );
    const timeout = delay(CANCEL_TIMEOUT_MS);
    void Promise.race([cancels, timeout]).then(() => {
      const label = (run: { id: string; name: string }) =>
        `${run.id} (${plain(run.name)})`;
      const lines: string[] = [];
      const unanswered: Array<{ id: string; name: string }> = [];
      runs.forEach((run, i) => {
        const result = results[i];
        if (result === undefined) unanswered.push(run);
        else if (result.status === "fulfilled")
          lines.push(`Cancelled ${label(run)}.`);
        else
          lines.push(
            `Could not cancel ${label(run)}: ${messageOf(result.reason)}`
          );
      });
      // Cloud's cancel can take longer than CI waits after a signal. The
      // request was sent; it usually completes after the command exits.
      if (unanswered.length > 0)
        lines.push(
          `Cancel requested; Cloud hadn't answered before this command stopped waiting (cancelling can take several seconds, and usually completes anyway):`,
          ...unanswered.map((run) => `  ${label(run)}`),
          `To check: mcp-use evals report ${unanswered.map((run) => run.id).join(" ")}`
        );
      process.stderr.write(`${lines.join("\n")}\n`);
      exit();
    });
  };
  process.on("SIGINT", onSignal);
  process.on("SIGTERM", onSignal);
  return () => {
    process.off("SIGINT", onSignal);
    process.off("SIGTERM", onSignal);
  };
}

/**
 * Poll runs until each finishes or the time runs out, and return them as
 * they stand; runs keep going on Cloud after a timeout.
 */
/** "2 eval suites did not start:" */
function notStartedHeading(notStarted: readonly UnstartedSuite[]): string {
  return `✗ ${notStarted.length} eval suite${notStarted.length === 1 ? "" : "s"} did not start:`;
}

/** One line per suite that did not start, with its error. */
function formatNotStarted(notStarted: readonly UnstartedSuite[]): string {
  return notStarted
    .map((suite) => `  ${plain(suite.name)}: ${plain(suite.error)}`)
    .join("\n");
}

async function waitForRuns(
  api: EvalApi,
  runIds: readonly string[],
  timeoutMs: number,
  onPoll: (runs: readonly Run[]) => void = () => {}
): Promise<Run[]> {
  const deadline = Date.now() + timeoutMs;
  const configured = process.env["MCP_USE_POLL_INTERVAL_MS"];
  const interval =
    configured === undefined ? 5000 : Math.max(0, Number(configured) || 0);
  for (;;) {
    const runs: Run[] = [];
    for (const runId of runIds) runs.push(await api.run(runId));
    onPoll(runs);
    const remaining = deadline - Date.now();
    if (runs.every(finished) || remaining <= 0) return runs;
    // Don't sleep past the deadline, and don't poll once it has passed.
    await delay(Math.min(interval, remaining));
    if (Date.now() >= deadline) return runs;
  }
}

/** List model IDs for clients.manufact-inspector. Needs no server. */
async function models(argv: readonly string[]): Promise<[unknown, string]> {
  const { values } = parseCommandArgs(argv, {
    options: {
      org: { type: "string" },
      json: { type: "boolean" },
      query: { type: "string" },
      provider: { type: "string" },
      limit: { type: "string" },
      skip: { type: "string" },
    },
    positionals: 0,
    usage: "mcp-use evals models [options]",
  });
  const limit = Number(values.limit ?? 30),
    skip = Number(values.skip ?? 0);
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isSafeInteger(skip) ||
    skip < 0
  )
    throw new UsageError(
      "Pass --limit between 1 and 100 and a non-negative --skip."
    );
  const { connectCloud } = await import("../api/client.js");
  const cloud = await connectCloud({
    organization: values.org ?? process.env["MANUFACT_ORG"],
  });
  const catalog = await cloud.call(cloud.client.GET("/api/v1/models"));
  const query = values.query?.toLowerCase();
  const matching = catalog.models.filter(
    (model) =>
      (values.provider === undefined ||
        model.id.startsWith(`${values.provider}/`)) &&
      (query === undefined ||
        model.id.toLowerCase().includes(query) ||
        model.name.toLowerCase().includes(query))
  );
  const page = matching.slice(skip, skip + limit);
  return [
    {
      defaultModelId: catalog.defaultModelId,
      total: matching.length,
      models: page.map(({ id, name, provider }) => ({ id, name, provider })),
    },
    page.length === 0
      ? "No matching models."
      : page
          .map(
            (model) =>
              `${plain(model.id)}  ${plain(model.name)}${model.id === catalog.defaultModelId ? " (default)" : ""}`
          )
          .join("\n"),
  ];
}

/** A suite's definition plus the fields only Cloud knows. */
/**
 * Why a command can't use a suite in the old multi-turn format, with the
 * command that migrates it, so a person or an agent can run it and retry.
 */
/** The docs section on migrating old multi-turn suites. */
const MIGRATION_DOCS_URL =
  "https://docs.manufact.com/dashboard/testing#migrate-multi-turn-suites";

function migrationError(
  suite: { id: string; slug: string },
  command: string
): CommandError {
  const ref = suite.slug || suite.id;
  const migrate = `mcp-use evals migrate ${ref}`;
  return new CommandError(
    "eval_suite_needs_migration",
    `Eval suite ${ref} uses the old multi-turn format, which a suite file can't hold. Run \`${migrate}\` to migrate it to the new format (its turns become the task and their checks become required tools), then run \`mcp-use evals ${command} ${ref}\` again. What migrating changes: ${MIGRATION_DOCS_URL}`,
    undefined,
    [{ description: "Migrate the suite to the new format", command: migrate }]
  );
}

function publicSuite(suite: Suite) {
  return {
    id: suite.id,
    slug: suite.slug,
    name: suite.name,
    task: suite.task,
    judge: suite.judge,
    threshold: suite.threshold,
    requiredTools: suite.requiredTools,
    disallowedTools: suite.disallowedTools,
    clients: suite.clients,
    enabled: suite.enabled,
    latestRun: suite.runs?.[0] ?? null,
  };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
