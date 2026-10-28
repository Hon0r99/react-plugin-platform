"use client";

import { Component, createContext, useContext, type ReactNode } from "react";

/**
 * Slots, the UI half of plugin-to-plugin communication (ROADMAP E5,
 * ADR-005). A plugin declares a slot in its manifest (`slots`) and renders
 * `<Slot name="..." />` where it wants other plugins' UI; other plugins list
 * `contributions` in theirs. The host decides what goes in (enabled
 * plugins, permissions) and hands it over through `SlotProvider`, so the
 * declaring plugin never imports a contributor.
 *
 * A separate subpath (`@repo/plugin-contract/slots`) because it creates a
 * React context, which server-only code importing the main entry can't load.
 */

/** One contribution, already rendered by the host. */
export type SlotItem = { id: string; node: ReactNode };

/** Slot id -> its contributions, in order. */
export type SlotContents = Record<string, SlotItem[]>;

const SlotContext = createContext<SlotContents>({});

/** Host-only: wraps a plugin page with the contents of the slots it declares. */
export function SlotProvider({ slots, children }: { slots: SlotContents; children: ReactNode }) {
  return <SlotContext.Provider value={slots}>{children}</SlotContext.Provider>;
}

/** The contributions for `name`, for a plugin that wants to lay them out itself. */
export function useSlot(name: string): SlotItem[] {
  return useContext(SlotContext)[name] ?? [];
}

/**
 * Renders every contribution to `name`, each behind its own error boundary
 * (one broken contributor doesn't take the page down). Renders `fallback`
 * (default: nothing) when there are none.
 */
export function Slot({
  name,
  fallback = null,
  className,
}: {
  name: string;
  fallback?: ReactNode;
  className?: string;
}) {
  const items = useSlot(name);
  if (items.length === 0) return <>{fallback}</>;
  return (
    <div className={className} data-slot={name}>
      {items.map(item => (
        <ContributionBoundary key={item.id} label={`${name}/${item.id}`}>
          {item.node}
        </ContributionBoundary>
      ))}
    </div>
  );
}

class ContributionBoundary extends Component<
  { label: string; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error) {
    console.error(`Slot contribution "${this.props.label}" crashed:`, error);
  }

  render() {
    if (this.state.failed) {
      return (
        <p className="text-destructive text-xs">
          “{this.props.label}” failed to load and was hidden.
        </p>
      );
    }
    return this.props.children;
  }
}
