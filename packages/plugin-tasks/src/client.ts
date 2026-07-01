"use client";

import { createTRPCReact } from "@trpc/react-query";
import type { inferRouterInputs, inferRouterOutputs } from "@trpc/server";
import type { TasksRouter } from "./router";

export const trpc: ReturnType<typeof createTRPCReact<TasksRouter>> =
  createTRPCReact<TasksRouter>();

export type RouterOutputs = inferRouterOutputs<TasksRouter>;
export type RouterInputs = inferRouterInputs<TasksRouter>;
