"use client";

import { createTRPCReact } from "@trpc/react-query";
import type { inferRouterInputs, inferRouterOutputs } from "@trpc/server";
import type { ProfileRouter } from "./router";

export const trpc: ReturnType<typeof createTRPCReact<ProfileRouter>> =
  createTRPCReact<ProfileRouter>();

export type RouterOutputs = inferRouterOutputs<ProfileRouter>;
export type RouterInputs = inferRouterInputs<ProfileRouter>;
