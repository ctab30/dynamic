import { DynamicModBundle, DynamicModManifest, EnvironmentThemeFile } from "@t3tools/contracts";
import { fromJsonStringPretty } from "@t3tools/shared/schemaJson";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

import * as ServerConfig from "../config.ts";
import { DynamicHistoryEntry } from "./history.ts";
import {
  DynamicModRecord,
  DynamicPersistedState,
  DynamicRevisionMeta,
  type DynamicModRecord as DynamicModRecordType,
  type DynamicRevisionMeta as DynamicRevisionMetaType,
} from "./state.ts";

/**
 * Layout under `<stateDir>/dynamic` (docs/dynamic/ENGINE_SPEC.md §7.1):
 * `state.json`, `history.jsonl`, `mods/<id>/mod.json`,
 * `mods/<id>/rev-<n>/{manifest.json, files/<path>, compiled.json, meta.json}`,
 * `storage/<id>.json`, and `views/<id>.theme.json` for themes that came with a view package.
 */

export class DynamicUiStoreError extends Schema.TaggedError<DynamicUiStoreError>()(
  "DynamicUiStoreError",
  {
    operation: Schema.Literals(["read", "write", "remove", "list"]),
    path: Schema.String,
    cause: Schema.Defect(),
  },
) {
  override get message(): string {
    return `Dynamic could not ${this.operation} ${this.path}.`;
  }
}

const StorageValues = Schema.Record(Schema.String, Schema.Json);

const codec = <A, I>(schema: Schema.Codec<A, I>) => {
  const json = fromJsonStringPretty(schema);
  return {
    decode: Schema.decodeUnknownExit(json),
    encode: Schema.encodeSync(json),
  };
};

const stateCodec = codec(DynamicPersistedState);
const modCodec = codec(DynamicModRecord);
const metaCodec = codec(DynamicRevisionMeta);
const manifestCodec = codec(DynamicModManifest);
const bundleCodec = codec(DynamicModBundle);
const storageCodec = codec(StorageValues);
const themeCodec = codec(EnvironmentThemeFile);
const decodeHistoryLine = Schema.decodeUnknownExit(Schema.fromJsonString(DynamicHistoryEntry));
const encodeHistoryLine = Schema.encodeSync(Schema.fromJsonString(DynamicHistoryEntry));

const REVISION_DIR = /^rev-(\d+)$/;

export interface DynamicRevisionWrite {
  readonly modId: string;
  readonly revision: number;
  readonly manifest: DynamicModManifest;
  readonly files: Readonly<Record<string, string>>;
  readonly bundle: DynamicModBundle;
  readonly meta: DynamicRevisionMeta;
}

export class DynamicUiStore extends Context.Service<
  DynamicUiStore,
  {
    readonly dir: string;
    /** None when there is no state yet. A corrupt file is moved aside and reads as none. */
    readonly readState: Effect.Effect<DynamicPersistedState | null, DynamicUiStoreError>;
    readonly writeState: (state: DynamicPersistedState) => Effect.Effect<void, DynamicUiStoreError>;
    /** Unreadable lines are skipped. */
    readonly readHistory: Effect.Effect<ReadonlyArray<DynamicHistoryEntry>, DynamicUiStoreError>;
    readonly appendHistory: (
      entry: DynamicHistoryEntry,
    ) => Effect.Effect<void, DynamicUiStoreError>;
    readonly writeHistory: (
      entries: ReadonlyArray<DynamicHistoryEntry>,
    ) => Effect.Effect<void, DynamicUiStoreError>;
    /** Every readable `mod.json`; unreadable mods are logged and skipped. */
    readonly listMods: Effect.Effect<ReadonlyArray<DynamicModRecordType>, DynamicUiStoreError>;
    readonly writeMod: (record: DynamicModRecordType) => Effect.Effect<void, DynamicUiStoreError>;
    readonly removeMod: (modId: string) => Effect.Effect<void, DynamicUiStoreError>;
    readonly listRevisions: (
      modId: string,
    ) => Effect.Effect<ReadonlyArray<number>, DynamicUiStoreError>;
    /** Written to a staging folder and renamed, so a revision is all there or not at all. */
    readonly writeRevision: (
      input: DynamicRevisionWrite,
    ) => Effect.Effect<void, DynamicUiStoreError>;
    readonly removeRevision: (
      modId: string,
      revision: number,
    ) => Effect.Effect<void, DynamicUiStoreError>;
    readonly readMeta: (
      modId: string,
      revision: number,
    ) => Effect.Effect<DynamicRevisionMeta | null, DynamicUiStoreError>;
    readonly readManifest: (
      modId: string,
      revision: number,
    ) => Effect.Effect<DynamicModManifest | null, DynamicUiStoreError>;
    readonly readFiles: (
      modId: string,
      revision: number,
      paths: ReadonlyArray<string>,
    ) => Effect.Effect<Record<string, string>, DynamicUiStoreError>;
    readonly readBundle: (
      modId: string,
      revision: number,
    ) => Effect.Effect<DynamicModBundle | null, DynamicUiStoreError>;
    /** Replaces a stale bundle after a compiler or host manifest change. */
    readonly writeBundle: (
      modId: string,
      revision: number,
      bundle: DynamicModBundle,
      meta: DynamicRevisionMeta,
    ) => Effect.Effect<void, DynamicUiStoreError>;
    readonly readStorage: (
      modId: string,
    ) => Effect.Effect<Readonly<Record<string, Schema.Json>>, DynamicUiStoreError>;
    readonly writeStorage: (
      modId: string,
      values: Readonly<Record<string, Schema.Json>>,
    ) => Effect.Effect<void, DynamicUiStoreError>;
    readonly removeStorage: (modId: string) => Effect.Effect<void, DynamicUiStoreError>;
    readonly readViewTheme: (
      viewId: string,
    ) => Effect.Effect<EnvironmentThemeFile | null, DynamicUiStoreError>;
    readonly writeViewTheme: (
      viewId: string,
      theme: EnvironmentThemeFile,
    ) => Effect.Effect<void, DynamicUiStoreError>;
  }
>()("t3/dynamic/DynamicUiStore") {}

const make = Effect.gen(function* () {
  const { stateDir } = yield* ServerConfig.ServerConfig;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const dir = path.join(stateDir, "dynamic");
  const statePath = path.join(dir, "state.json");
  const historyPath = path.join(dir, "history.jsonl");
  const modsDir = path.join(dir, "mods");
  const storageDir = path.join(dir, "storage");
  const viewsDir = path.join(dir, "views");
  const modDir = (modId: string) => path.join(modsDir, modId);
  const revisionDir = (modId: string, revision: number) =>
    path.join(modDir(modId), `rev-${revision}`);

  const failWith =
    (operation: DynamicUiStoreError["operation"], target: string) => (cause: unknown) =>
      new DynamicUiStoreError({ operation, path: target, cause });

  /** Missing reads as null; other failures are errors. */
  const readText = (target: string) =>
    fs.readFileString(target).pipe(
      Effect.catchIf(
        (error) => error._tag === "PlatformError" && error.reason._tag === "NotFound",
        () => Effect.succeed(null),
      ),
      Effect.mapError(failWith("read", target)),
    );

  /** Same-directory staging file plus rename, so readers never see half a file. */
  const writeAtomic = (target: string, contents: string) => {
    const staging = `${target}.staging-${process.pid}`;
    return fs.makeDirectory(path.dirname(target), { recursive: true }).pipe(
      Effect.andThen(fs.writeFileString(staging, contents)),
      Effect.andThen(fs.rename(staging, target)),
      Effect.tapError(() => fs.remove(staging, { force: true }).pipe(Effect.ignore)),
      Effect.mapError(failWith("write", target)),
    );
  };

  const remove = (target: string) =>
    fs
      .remove(target, { recursive: true, force: true })
      .pipe(Effect.mapError(failWith("remove", target)));

  const readDecoded = Effect.fnUntraced(function* <A>(
    target: string,
    decode: (text: string) => Exit.Exit<A, unknown>,
  ) {
    const text = yield* readText(target);
    if (text === null) return null;
    const decoded = decode(text);
    if (Exit.isSuccess(decoded)) return decoded.value;
    yield* Effect.logWarning("ignoring unreadable dynamic file", { path: target });
    return null;
  });

  const listDirectory = (target: string) =>
    fs.readDirectory(target).pipe(
      Effect.catchIf(
        (error) => error._tag === "PlatformError" && error.reason._tag === "NotFound",
        () => Effect.succeed([] as Array<string>),
      ),
      Effect.mapError(failWith("list", target)),
    );

  yield* fs.makeDirectory(dir, { recursive: true }).pipe(Effect.ignoreCause({ log: true }));

  const readState = Effect.gen(function* () {
    const text = yield* readText(statePath);
    if (text === null) return null;
    const decoded = stateCodec.decode(text);
    if (Exit.isSuccess(decoded)) return decoded.value;
    // Keep the bad file for diagnosis instead of overwriting it with the fresh state.
    const aside = `${statePath}.corrupt-${yield* Clock.currentTimeMillis}`;
    yield* fs.rename(statePath, aside).pipe(Effect.ignore);
    yield* Effect.logWarning("dynamic state was unreadable and was moved aside", { path: aside });
    return null;
  });

  const readHistory = Effect.gen(function* () {
    const text = yield* readText(historyPath);
    if (text === null) return [];
    const entries: Array<DynamicHistoryEntry> = [];
    for (const line of text.split("\n")) {
      if (line.trim() === "") continue;
      const decoded = decodeHistoryLine(line);
      if (Exit.isSuccess(decoded)) entries.push(decoded.value);
    }
    return entries;
  });

  const appendHistory = (entry: DynamicHistoryEntry) =>
    fs
      .makeDirectory(dir, { recursive: true })
      .pipe(
        Effect.andThen(
          fs.writeFileString(historyPath, `${encodeHistoryLine(entry)}\n`, { flag: "a" }),
        ),
        Effect.mapError(failWith("write", historyPath)),
      );

  const listMods = Effect.gen(function* () {
    const records: Array<DynamicModRecordType> = [];
    for (const name of (yield* listDirectory(modsDir)).toSorted()) {
      const record = yield* readDecoded(path.join(modsDir, name, "mod.json"), modCodec.decode);
      if (record !== null && record.id === name) records.push(record);
    }
    return records;
  });

  const listRevisions = (modId: string) =>
    listDirectory(modDir(modId)).pipe(
      Effect.map((names) =>
        names
          .flatMap((name) => {
            const match = REVISION_DIR.exec(name);
            return match?.[1] === undefined ? [] : [Number(match[1])];
          })
          .toSorted((a, b) => a - b),
      ),
    );

  const writeRevision = Effect.fnUntraced(function* (input: DynamicRevisionWrite) {
    const target = revisionDir(input.modId, input.revision);
    const staging = `${target}.staging-${process.pid}`;
    const write = Effect.gen(function* () {
      yield* fs.remove(staging, { recursive: true, force: true });
      yield* fs.makeDirectory(path.join(staging, "files"), { recursive: true });
      for (const [filePath, contents] of Object.entries(input.files)) {
        const destination = path.join(staging, "files", filePath);
        yield* fs.makeDirectory(path.dirname(destination), { recursive: true });
        yield* fs.writeFileString(destination, contents);
      }
      yield* fs.writeFileString(
        path.join(staging, "manifest.json"),
        manifestCodec.encode(input.manifest),
      );
      yield* fs.writeFileString(
        path.join(staging, "compiled.json"),
        bundleCodec.encode(input.bundle),
      );
      yield* fs.writeFileString(path.join(staging, "meta.json"), metaCodec.encode(input.meta));
      yield* fs.remove(target, { recursive: true, force: true });
      yield* fs.rename(staging, target);
    });
    yield* write.pipe(
      Effect.tapError(() =>
        fs.remove(staging, { recursive: true, force: true }).pipe(Effect.ignore),
      ),
      Effect.mapError(failWith("write", target)),
    );
  });

  const readFiles = Effect.fnUntraced(function* (
    modId: string,
    revision: number,
    paths: ReadonlyArray<string>,
  ) {
    const files: Record<string, string> = {};
    for (const filePath of paths) {
      const target = path.join(revisionDir(modId, revision), "files", filePath);
      const text = yield* readText(target);
      if (text !== null) files[filePath] = text;
    }
    return files;
  });

  const op = <Args extends ReadonlyArray<unknown>, A>(
    name: string,
    body: (...args: Args) => Effect.Effect<A, DynamicUiStoreError>,
  ) =>
    Effect.fn(`DynamicUiStore.${name}`)(function* (...args: Args) {
      return yield* body(...args);
    });

  return DynamicUiStore.of({
    dir,
    readState,
    writeState: op("writeState", (state: DynamicPersistedState) =>
      writeAtomic(statePath, stateCodec.encode(state)),
    ),
    readHistory,
    appendHistory,
    writeHistory: op("writeHistory", (entries: ReadonlyArray<DynamicHistoryEntry>) =>
      writeAtomic(historyPath, entries.map((entry) => `${encodeHistoryLine(entry)}\n`).join("")),
    ),
    listMods,
    writeMod: op("writeMod", (record: DynamicModRecordType) =>
      writeAtomic(path.join(modDir(record.id), "mod.json"), modCodec.encode(record)),
    ),
    removeMod: op("removeMod", (modId: string) => remove(modDir(modId))),
    listRevisions,
    writeRevision,
    removeRevision: op("removeRevision", (modId: string, revision: number) =>
      remove(revisionDir(modId, revision)),
    ),
    readMeta: op("readMeta", (modId: string, revision: number) =>
      readDecoded(path.join(revisionDir(modId, revision), "meta.json"), metaCodec.decode),
    ),
    readManifest: op("readManifest", (modId: string, revision: number) =>
      readDecoded(path.join(revisionDir(modId, revision), "manifest.json"), manifestCodec.decode),
    ),
    readFiles,
    readBundle: op("readBundle", (modId: string, revision: number) =>
      readDecoded(path.join(revisionDir(modId, revision), "compiled.json"), bundleCodec.decode),
    ),
    writeBundle: op(
      "writeBundle",
      (modId: string, revision: number, bundle: DynamicModBundle, meta: DynamicRevisionMetaType) =>
        writeAtomic(
          path.join(revisionDir(modId, revision), "compiled.json"),
          bundleCodec.encode(bundle),
        ).pipe(
          Effect.andThen(
            writeAtomic(
              path.join(revisionDir(modId, revision), "meta.json"),
              metaCodec.encode(meta),
            ),
          ),
        ),
    ),
    readStorage: op("readStorage", (modId: string) =>
      readDecoded(path.join(storageDir, `${modId}.json`), storageCodec.decode).pipe(
        Effect.map((values) => values ?? {}),
      ),
    ),
    writeStorage: op(
      "writeStorage",
      (modId: string, values: Readonly<Record<string, Schema.Json>>) =>
        writeAtomic(path.join(storageDir, `${modId}.json`), storageCodec.encode(values)),
    ),
    removeStorage: op("removeStorage", (modId: string) =>
      remove(path.join(storageDir, `${modId}.json`)),
    ),
    readViewTheme: op("readViewTheme", (viewId: string) =>
      readDecoded(path.join(viewsDir, `${viewId}.theme.json`), themeCodec.decode),
    ),
    writeViewTheme: op("writeViewTheme", (viewId: string, theme: EnvironmentThemeFile) =>
      writeAtomic(path.join(viewsDir, `${viewId}.theme.json`), themeCodec.encode(theme)),
    ),
  });
});

export const layer = Layer.effect(DynamicUiStore, make);
