import { Component, type ReactNode } from 'react';

/**
 * Keeps one part of the screen's failure to itself.
 *
 * When something inside cannot be drawn, React takes away everything up to the nearest one of these — and with
 * none, the whole page, which on a wall means a blank screen until somebody restarts it. This shows `fallback`
 * (nothing, unless one is given) in place of what failed, and says so to whoever put it there.
 */
export class Boundary extends Component<
  {
    children: ReactNode;
    fallback?: ReactNode;
    onCatch?: (error: unknown) => void;
    /** When this changes, what failed is tried again. */
    resetKey?: unknown;
  },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    this.props.onCatch?.(error);
  }

  override componentDidUpdate(before: { resetKey?: unknown }): void {
    if (this.state.failed && before.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  override render(): ReactNode {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}
