import { z } from "zod";

/**
 * Pomodoro's settings (ROADMAP E4). Declared on the manifest, so the host
 * renders the form on /settings; read server-side by the router via
 * `getPluginSettings`, which is what decides each session's length.
 */
export const pomodoroSettings = z.object({
  workMinutes: z
    .number()
    .int()
    .min(1)
    .max(120)
    .default(25)
    .meta({ title: "Focus length (minutes)" }),
  breakMinutes: z
    .number()
    .int()
    .min(1)
    .max(60)
    .default(5)
    .meta({ title: "Break length (minutes)" }),
});

export type PomodoroSettings = z.output<typeof pomodoroSettings>;
