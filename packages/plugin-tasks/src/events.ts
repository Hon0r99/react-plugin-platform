import { z } from "zod";
import { defineEvent } from "@repo/trpc";

/**
 * Events this plugin emits (ROADMAP E5, ADR-005). This file is the public
 * contract: other plugins copy the parts they need into their own
 * `defineEvent` instead of importing it. Never change a published version's
 * payload in a breaking way -- add `version: 2` and emit both for a while.
 */

/** "#Run 5k #health" -> ["run", "health"]. Lowercased, unique, in order. */
export function extractTags(text: string): string[] {
  const tags = [...text.matchAll(/(?:^|\s)#([\p{L}\p{N}_-]+)/gu)].map(m => m[1]!.toLowerCase());
  return [...new Set(tags)];
}

/** A task moved into DONE (from any other status). */
export const taskCompleted = defineEvent(
  "tasks.task.completed",
  1,
  z.object({
    taskId: z.string(),
    title: z.string(),
    /** `#hashtags` from the title, see `extractTags`. */
    tags: z.array(z.string()),
    /** The user's local date when it was completed, "YYYY-MM-DD". */
    completedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
);
