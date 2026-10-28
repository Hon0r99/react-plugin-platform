import { describe, expect, it } from "vitest";
import { TRPCError } from "@trpc/server";
import type { SessionUser } from "@repo/auth";
import { procedure, protectedProcedure, router, withPermission } from "./trpc";

const testRouter = router({
  open: procedure.query(() => "ok"),
  whoami: protectedProcedure.query(({ ctx }) => ctx.session.userId),
  gated: withPermission("tasks.read").query(({ ctx }) => ctx.session.userId),
});

function caller(session: SessionUser | null) {
  return testRouter.createCaller({ session });
}

function session(permissions: string[]): SessionUser {
  return { userId: "u1", roles: [], permissions };
}

async function errorCode(promise: Promise<unknown>) {
  const err = await promise.catch((e: unknown) => e);
  expect(err).toBeInstanceOf(TRPCError);
  return (err as TRPCError).code;
}

describe("procedure", () => {
  it("runs without a session", async () => {
    await expect(caller(null).open()).resolves.toBe("ok");
  });
});

describe("protectedProcedure", () => {
  it("rejects a missing session with UNAUTHORIZED", async () => {
    expect(await errorCode(caller(null).whoami())).toBe("UNAUTHORIZED");
  });

  it("passes the session through to the resolver", async () => {
    await expect(caller(session([])).whoami()).resolves.toBe("u1");
  });
});

describe("withPermission", () => {
  it("rejects a missing session with UNAUTHORIZED, not FORBIDDEN", async () => {
    expect(await errorCode(caller(null).gated())).toBe("UNAUTHORIZED");
  });

  it("rejects a session without the permission with FORBIDDEN", async () => {
    expect(await errorCode(caller(session([])).gated())).toBe("FORBIDDEN");
  });

  it("rejects a session that only has other permissions", async () => {
    expect(await errorCode(caller(session(["tasks.write", "admin.access"])).gated())).toBe(
      "FORBIDDEN"
    );
  });

  it("matches the permission string exactly, not by prefix", async () => {
    expect(await errorCode(caller(session(["tasks.read.own", "tasks"])).gated())).toBe(
      "FORBIDDEN"
    );
  });

  it("lets a session with the permission through", async () => {
    await expect(caller(session(["tasks.write", "tasks.read"])).gated()).resolves.toBe("u1");
  });
});
