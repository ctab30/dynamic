import { Component, type ErrorInfo, type ReactNode } from "react";

import type { DynamicErrorReporter } from "../store";

interface ModBoundaryProps {
  readonly children: ReactNode;
  /** Rendered after a throw: the stock component for overrides, an error chip for items. */
  readonly fallback: ReactNode | ((error: unknown, retry: () => void) => ReactNode);
  readonly onError: DynamicErrorReporter;
  /** A change in any of these clears the error, e.g. a new revision of the mod. */
  readonly resetKeys?: ReadonlyArray<unknown>;
}

interface ModBoundaryState {
  readonly error: { readonly value: unknown } | null;
  readonly resetKeys: ReadonlyArray<unknown> | undefined;
}

const keysChanged = (
  a: ReadonlyArray<unknown> | undefined,
  b: ReadonlyArray<unknown> | undefined,
) =>
  a !== b &&
  (a?.length !== b?.length || (a ?? []).some((key, index) => !Object.is(key, b?.[index])));

/**
 * Catches a mod's render errors so they never reach the app, and reports them with the component
 * stack. Unlike RenderErrorBoundary it reports, and it resets when `resetKeys` change.
 */
export class ModBoundary extends Component<ModBoundaryProps, ModBoundaryState> {
  override state: ModBoundaryState = { error: null, resetKeys: this.props.resetKeys };

  static getDerivedStateFromError(error: unknown): Partial<ModBoundaryState> {
    return { error: { value: error } };
  }

  static getDerivedStateFromProps(
    props: ModBoundaryProps,
    state: ModBoundaryState,
  ): Partial<ModBoundaryState> | null {
    if (!keysChanged(props.resetKeys, state.resetKeys)) return null;
    return { error: null, resetKeys: props.resetKeys };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    this.props.onError(error, { componentStack: info.componentStack });
  }

  private readonly retry = () => {
    this.setState({ error: null });
  };

  override render(): ReactNode {
    const { error } = this.state;
    if (error === null) return this.props.children;
    const { fallback } = this.props;
    return typeof fallback === "function" ? fallback(error.value, this.retry) : fallback;
  }
}
