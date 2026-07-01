"use client";

import { createTRPCReact } from "@trpc/react-query";
import type { inferRouterInputs, inferRouterOutputs } from "@trpc/server";
import type { AdminRouter } from "./router";

/**
 * Type-only imports above — `AdminRouter` is erased at compile time, so
 * `./router` (which pulls in @repo/db) never ends up in the client bundle.
 * See docs/PLUGINS.md for why this matters.
 */
export const trpc: ReturnType<typeof createTRPCReact<AdminRouter>> =
  createTRPCReact<AdminRouter>();

export type RouterOutputs = inferRouterOutputs<AdminRouter>;
export type RouterInputs = inferRouterInputs<AdminRouter>;
