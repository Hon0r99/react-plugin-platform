"use client";

import { Component, type ReactNode } from "react";

type Props = {
  routePath: string;
  children: ReactNode;
};

type State = {
  error: Error | null;
};

/**
 * Same idea as `WidgetErrorBoundary` but for a plugin's route page instead
 * of a dashboard widget (see ROADMAP.md P10's "still open" note: route
 * components weren't wrapped yet). A crashing page renders a fallback
 * instead of a host-wide 500.
 */
export class PluginRouteErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error(`Route "${this.props.routePath}" crashed:`, error);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex flex-col gap-2 p-6">
          <p className="text-destructive text-sm font-medium">Page failed to load</p>
          <p className="text-muted-foreground text-xs">
            “{this.props.routePath}” ran into an error. Try reloading, or go back.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}
