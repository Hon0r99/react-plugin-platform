"use client";

import { createTRPCReact } from "@trpc/react-query";
import type { inferRouterInputs, inferRouterOutputs } from "@trpc/server";
import type { AnnouncementsRouter } from "./router";

export const trpc: ReturnType<typeof createTRPCReact<AnnouncementsRouter>> =
  createTRPCReact<AnnouncementsRouter>();

export type RouterOutputs = inferRouterOutputs<AnnouncementsRouter>;
export type RouterInputs = inferRouterInputs<AnnouncementsRouter>;
