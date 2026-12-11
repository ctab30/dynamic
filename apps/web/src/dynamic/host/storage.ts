import { DYNAMIC_MOD_LIMITS } from "@t3tools/contracts";
import type { Json } from "@t3tools/shared/dynamic/hostApi";
import * as Schema from "effect/Schema";

/**
 * `useModState` values: loaded from the server once per mod, written through optimistically, and
 * updated by `storage` events from other windows. Last write wins, as on the server.
 */

export interface ModStorageTransport {
  readonly get: (modId: string) => Promise<Readonly<Record<string, Json>>>;
  readonly set: (modId: string, key: string, value: Json) => Promise<void>;
}

interface ModValues {
  readonly values: Map<string, Json>;
  readonly listeners: Set<() => void>;
  loading: Promise<void> | null;
}

export interface ModStorage {
  read(modId: string, key: string): Json | undefined;
  subscribe(modId: string, listener: () => void): () => void;
  write(modId: string, key: string, value: Json): void;
  /** A `storage` stream event: another client wrote `key`. Null removes it. */
  applyRemote(modId: string, key: string, value: Json): void;
  forget(modId: string): void;
}

export class DynamicStorageLimitError extends Schema.TaggedError<DynamicStorageLimitError>()(
  "DynamicStorageLimitError",
  { bytes: Schema.Number },
) {
  override get message(): string {
    return `useModState is limited to ${DYNAMIC_MOD_LIMITS.modStateBytes} bytes per mod; this write needs ${this.bytes}.`;
  }
}

export function createModStorage(
  transport: ModStorageTransport,
  onError: (modId: string, error: unknown) => void,
): ModStorage {
  const mods = new Map<string, ModValues>();
  const entry = (modId: string): ModValues => {
    let mod = mods.get(modId);
    if (!mod) {
      mod = { values: new Map(), listeners: new Set(), loading: null };
      mods.set(modId, mod);
    }
    return mod;
  };
  const notify = (mod: ModValues) => {
    for (const listener of mod.listeners) listener();
  };
  const load = (modId: string, mod: ModValues) => {
    mod.loading ??= transport.get(modId).then(
      (values) => {
        for (const [key, value] of Object.entries(values)) {
          // A write made while loading is newer than what the server sent.
          if (!mod.values.has(key)) mod.values.set(key, value);
        }
        notify(mod);
      },
      (error: unknown) => onError(modId, error),
    );
  };
  return {
    read: (modId, key) => mods.get(modId)?.values.get(key),
    subscribe(modId, listener) {
      const mod = entry(modId);
      mod.listeners.add(listener);
      load(modId, mod);
      return () => mod.listeners.delete(listener);
    },
    write(modId, key, value) {
      const mod = entry(modId);
      const next = new Map(mod.values);
      if (value === null) next.delete(key);
      else next.set(key, value);
      const bytes = new TextEncoder().encode(JSON.stringify(Object.fromEntries(next))).length;
      if (bytes > DYNAMIC_MOD_LIMITS.modStateBytes) {
        throw new DynamicStorageLimitError({ bytes });
      }
      if (value === null) mod.values.delete(key);
      else mod.values.set(key, value);
      notify(mod);
      transport.set(modId, key, value).catch((error: unknown) => onError(modId, error));
    },
    applyRemote(modId, key, value) {
      const mod = mods.get(modId);
      if (!mod) return;
      if (value === null) mod.values.delete(key);
      else mod.values.set(key, value);
      notify(mod);
    },
    forget(modId) {
      const mod = mods.get(modId);
      if (mod && mod.listeners.size === 0) mods.delete(modId);
    },
  };
}

const DEVICE_PREFIX = "dynamic:mod:";
const deviceListeners = new Set<() => void>();
const deviceCache = new Map<
  string,
  { readonly raw: string | null; readonly value: Json | undefined }
>();

export const deviceStateKey = (modId: string, key: string) => `${DEVICE_PREFIX}${modId}:${key}`;

/** A device value, parsed once per stored string so React sees a stable snapshot. */
export function readDeviceState(storageKey: string): Json | undefined {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(storageKey);
  } catch {
    raw = null;
  }
  const cached = deviceCache.get(storageKey);
  if (cached && cached.raw === raw) return cached.value;
  let value: Json | undefined;
  try {
    value = raw === null ? undefined : (JSON.parse(raw) as Json);
  } catch {
    value = undefined;
  }
  deviceCache.set(storageKey, { raw, value });
  return value;
}

export function writeDeviceState(storageKey: string, value: Json): void {
  localStorage.setItem(storageKey, JSON.stringify(value));
  for (const listener of deviceListeners) listener();
}

export function subscribeDeviceState(listener: () => void): () => void {
  deviceListeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith(DEVICE_PREFIX)) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    deviceListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}
