"use client";

import { createTRPCReact } from "@trpc/react-query";
import type { inferRouterInputs, inferRouterOutputs } from "@trpc/server";
import type { JournalRouter } from "./router";

export const trpc: ReturnType<typeof createTRPCReact<JournalRouter>> =
  createTRPCReact<JournalRouter>();

export type RouterOutputs = inferRouterOutputs<JournalRouter>;
export type RouterInputs = inferRouterInputs<JournalRouter>;
