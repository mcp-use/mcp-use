/**
 * The CLI config directory (`~/.manufact`, or `--global-config`): the stored
 * login and a pending device login.
 *
 * `auth.json` has the same shape the `mcp-use` CLI writes, so a login with
 * either CLI works for both. Files holding secrets are owner-only (0600) and
 * replaced atomically: a temporary file, then a rename.
 */
import { homedir } from "node:os";
import {
  Context,
  Effect,
  FileSystem,
  Layer,
  Option,
  Path,
  Schema,
} from "effect";
import { Failure } from "../domain/Failure.ts";
import * as GlobalOptions from "../GlobalOptions.ts";

export const StoredAuth = Schema.Struct({
  apiKey: Schema.optionalKey(Schema.String),
  keyId: Schema.optionalKey(Schema.String),
  keyName: Schema.optionalKey(Schema.String),
  orgId: Schema.optionalKey(Schema.String),
  orgName: Schema.optionalKey(Schema.String),
  orgSlug: Schema.optionalKey(Schema.String),
});
export type StoredAuth = typeof StoredAuth.Type;

/** A device login started with `--no-wait`, finished by the next `login`. */
export const PendingLogin = Schema.Struct({
  deviceCode: Schema.String,
  userCode: Schema.String,
  verificationUri: Schema.String,
  verificationUriComplete: Schema.optionalKey(Schema.String),
  /** Epoch milliseconds. */
  expiresAt: Schema.Number,
  intervalSeconds: Schema.Number,
  org: Schema.optionalKey(Schema.String),
});
export type PendingLogin = typeof PendingLogin.Type;

const decodeAuth = Schema.decodeUnknownEffect(
  Schema.fromJsonString(StoredAuth)
);
const decodePending = Schema.decodeUnknownEffect(
  Schema.fromJsonString(PendingLogin)
);

export class CredentialStore extends Context.Service<
  CredentialStore,
  {
    /** Where `auth.json` lives, for receipts and errors. */
    readonly authPath: string;
    /** Display form, with the home directory as `~`. */
    readonly authDisplayPath: string;
    readonly read: Effect.Effect<StoredAuth, Failure>;
    readonly write: (auth: StoredAuth) => Effect.Effect<void, Failure>;
    /** Remove `auth.json`. Succeeds with whether there was one. */
    readonly remove: Effect.Effect<boolean, Failure>;
    readonly readPending: Effect.Effect<Option.Option<PendingLogin>>;
    readonly writePending: (
      pending: PendingLogin
    ) => Effect.Effect<void, Failure>;
    readonly removePending: Effect.Effect<void>;
  }
>()("manufact/CredentialStore") {
  static readonly layer = Layer.effect(
    CredentialStore,
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const configured = yield* GlobalOptions.GlobalConfig;
      const home = homedir();
      const directory = Option.getOrElse(configured, () =>
        path.join(home, ".manufact")
      );
      const authPath = path.join(directory, "auth.json");
      const pendingPath = path.join(directory, "pending-login.json");
      const display = (file: string) =>
        file.startsWith(`${home}${path.sep}`)
          ? `~${file.slice(home.length)}`
          : file;
      const authDisplayPath = display(authPath);

      const brokenFile = (file: string) =>
        new Failure({
          reason: "invalid_config",
          message: `${display(file)} isn't a valid login file.`,
          rows: [{ label: "File", value: display(file) }],
          next: [
            {
              instruction: "Log in again to replace it",
              argv: ["manufact", "login"],
            },
          ],
        });

      const unwritable = (file: string) =>
        new Failure({
          reason: "invalid_config",
          message: `Couldn't write ${display(file)}.`,
          hint: `Check that ${display(directory)} is a directory you can write to.`,
        });

      /** Write owner-only, through a temporary file, so readers never see half a file. */
      const writeSecret = (file: string, contents: string) =>
        Effect.gen(function* () {
          yield* fs.makeDirectory(directory, { recursive: true, mode: 0o700 });
          const temporary = `${file}.${process.pid}.tmp`;
          yield* fs.writeFileString(temporary, contents, { mode: 0o600 });
          yield* fs.chmod(temporary, 0o600);
          yield* fs.rename(temporary, file);
        }).pipe(Effect.mapError(() => unwritable(file)));

      const readText = (file: string) =>
        fs.readFileString(file).pipe(
          Effect.map(Option.some),
          Effect.catchIf(
            (error) => error.reason._tag === "NotFound",
            () => Effect.succeed(Option.none<string>())
          ),
          Effect.mapError(() => brokenFile(file))
        );

      const read = readText(authPath).pipe(
        Effect.flatMap(
          Option.match({
            onNone: () => Effect.succeed<StoredAuth>({}),
            onSome: (text) =>
              decodeAuth(text).pipe(
                Effect.mapError(() => brokenFile(authPath))
              ),
          })
        )
      );

      const remove = fs.exists(authPath).pipe(
        Effect.flatMap((exists) =>
          exists ? Effect.as(fs.remove(authPath), true) : Effect.succeed(false)
        ),
        Effect.mapError(() => unwritable(authPath))
      );

      const readPending = readText(pendingPath).pipe(
        Effect.flatMap(
          Option.match({
            onNone: () => Effect.succeed(Option.none<PendingLogin>()),
            onSome: (text) => decodePending(text).pipe(Effect.map(Option.some)),
          })
        ),
        // A broken pending login only means starting a new one.
        Effect.orElseSucceed(() => Option.none<PendingLogin>())
      );

      return CredentialStore.of({
        authPath,
        authDisplayPath,
        read,
        write: (auth) =>
          writeSecret(authPath, `${JSON.stringify(auth, null, 2)}\n`),
        remove,
        readPending,
        writePending: (pending) =>
          writeSecret(pendingPath, `${JSON.stringify(pending)}\n`),
        removePending: fs.remove(pendingPath).pipe(Effect.ignore),
      });
    })
  );
}
