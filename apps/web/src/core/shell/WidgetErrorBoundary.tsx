"use client";

import { Component, type ReactNode } from "react";

type Props = {
  widgetId: string;
  children: ReactNode;
};

type State = {
  error: Error | null;
};

/**
 * React error boundaries only exist as class components — there's no hook
 * equivalent. Keeps one crashing plugin widget from taking down the whole
 * `/` page (see ROADMAP.md P10); the rest of the dashboard keeps rendering.
 */
export class WidgetErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error(`Widget "${this.props.widgetId}" crashed:`, error);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="border-destructive/30 flex flex-col gap-2 rounded-lg border p-4">
          <p className="text-destructive text-sm font-medium">Widget failed to load</p>
          <p className="text-muted-foreground text-xs">
            “{this.props.widgetId}” ran into an error and was hidden so the
            rest of the dashboard could still render.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}
