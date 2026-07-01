"use client";

import { createTRPCReact } from "@trpc/react-query";
import type { inferRouterInputs, inferRouterOutputs } from "@trpc/server";
import type { HabitsRouter } from "./router";

export const trpc: ReturnType<typeof createTRPCReact<HabitsRouter>> =
  createTRPCReact<HabitsRouter>();

export type RouterOutputs = inferRouterOutputs<HabitsRouter>;
export type RouterInputs = inferRouterInputs<HabitsRouter>;
