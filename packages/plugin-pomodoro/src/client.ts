"use client";

import { createTRPCReact } from "@trpc/react-query";
import type { inferRouterInputs, inferRouterOutputs } from "@trpc/server";
import type { PomodoroRouter } from "./router";

export const trpc: ReturnType<typeof createTRPCReact<PomodoroRouter>> =
  createTRPCReact<PomodoroRouter>();

export type RouterOutputs = inferRouterOutputs<PomodoroRouter>;
export type RouterInputs = inferRouterInputs<PomodoroRouter>;
