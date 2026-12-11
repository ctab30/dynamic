/**
 * `effect` contributions (docs/dynamic/ENGINE_SPEC.md §6.5): `setup(host)` may return a disposer
 * or a promise of one. An async setup that takes over 5 s is reported; its disposer still runs.
 */

const DYNAMIC_SETUP_TIMEOUT_MS = 5_000;

export type Disposer = () => void;

export interface EffectRun {
  /** Settles once setup finished, failed or timed out. */
  readonly ready: Promise<{ readonly ok: boolean }>;
  dispose(): void;
}

const asDisposer = (value: unknown): Disposer | null =>
  typeof value === "function" ? (value as Disposer) : null;

export function runEffect(
  setup: (host: unknown) => unknown,
  host: unknown,
  options: {
    readonly onError: (error: unknown) => void;
    readonly timeoutMs?: number;
    readonly setTimer?: (callback: () => void, ms: number) => () => void;
  },
): EffectRun {
  let disposer: Disposer | null = null;
  let disposed = false;
  const runDisposer = (next: Disposer) => {
    try {
      next();
    } catch (error) {
      options.onError(error);
    }
  };
  let result: unknown;
  try {
    result = setup(host);
  } catch (error) {
    options.onError(error);
    return { ready: Promise.resolve({ ok: false }), dispose: () => {} };
  }
  if (!(result instanceof Promise)) {
    disposer = asDisposer(result);
    return {
      ready: Promise.resolve({ ok: true }),
      dispose() {
        if (disposed) return;
        disposed = true;
        if (disposer) runDisposer(disposer);
      },
    };
  }
  const setTimer =
    options.setTimer ??
    ((callback: () => void, ms: number) => {
      const id = globalThis.setTimeout(callback, ms);
      return () => globalThis.clearTimeout(id);
    });
  const ready = new Promise<{ readonly ok: boolean }>((resolve) => {
    const cancelTimer = setTimer(() => {
      options.onError(
        new Error(
          `setup() did not finish within ${options.timeoutMs ?? DYNAMIC_SETUP_TIMEOUT_MS} ms.`,
        ),
      );
      resolve({ ok: false });
    }, options.timeoutMs ?? DYNAMIC_SETUP_TIMEOUT_MS);
    result.then(
      (value: unknown) => {
        cancelTimer();
        const next = asDisposer(value);
        if (disposed) {
          if (next) runDisposer(next);
        } else {
          disposer = next;
        }
        resolve({ ok: true });
      },
      (error: unknown) => {
        cancelTimer();
        options.onError(error);
        resolve({ ok: false });
      },
    );
  });
  return {
    ready,
    dispose() {
      if (disposed) return;
      disposed = true;
      if (disposer) runDisposer(disposer);
    },
  };
}
