import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import { compare, hash } from "bcryptjs";
import { profileRouter } from "./router";

const { db } = vi.hoisted(() => ({
  db: {
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  },
}));

// Low bcrypt cost keeps the real hash/compare calls fast.
vi.mock("@repo/db", () => ({ db, BCRYPT_COST: 4 }));

function callerFor(userId: string) {
  return profileRouter.createCaller({
    session: { userId, roles: [], permissions: [] },
  });
}

const anonymous = profileRouter.createCaller({ session: null });

async function errorCode(promise: Promise<unknown>) {
  const err = await promise.catch((e: unknown) => e);
  expect(err).toBeInstanceOf(TRPCError);
  return (err as TRPCError).code;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("auth", () => {
  it("rejects every procedure without a session", async () => {
    expect(await errorCode(anonymous.me())).toBe("UNAUTHORIZED");
    expect(await errorCode(anonymous.updateProfile({ name: "A", email: "a@x.io" }))).toBe(
      "UNAUTHORIZED"
    );
    expect(
      await errorCode(anonymous.changePassword({ currentPassword: "x", newPassword: "12345678" }))
    ).toBe("UNAUTHORIZED");
    expect(db.user.findUnique).not.toHaveBeenCalled();
  });
});

describe("me", () => {
  it("looks up the session's own user", async () => {
    const user = { id: "u1", name: "Ann", email: "ann@x.io", createdAt: new Date(), roles: [] };
    db.user.findUnique.mockResolvedValue(user);

    await expect(callerFor("u1").me()).resolves.toEqual(user);
    expect(db.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "u1" } })
    );
  });

  it("never selects the password hash", async () => {
    db.user.findUnique.mockResolvedValue({ id: "u1" });
    await callerFor("u1").me();
    const { select } = db.user.findUnique.mock.calls[0]![0];
    expect(select).not.toHaveProperty("passwordHash");
  });

  it("returns NOT_FOUND when the user row is gone", async () => {
    db.user.findUnique.mockResolvedValue(null);
    expect(await errorCode(callerFor("u1").me())).toBe("NOT_FOUND");
  });
});

describe("updateProfile", () => {
  it("updates only the session's own user", async () => {
    db.user.findUnique.mockResolvedValue(null);
    db.user.update.mockResolvedValue({ id: "u1" });

    await callerFor("u1").updateProfile({ name: "Ann", email: "ann@x.io" });

    expect(db.user.update).toHaveBeenCalledWith({
      where: { id: "u1" },
      data: { name: "Ann", email: "ann@x.io" },
    });
  });

  it("allows keeping the caller's current email", async () => {
    db.user.findUnique.mockResolvedValue({ id: "u1", email: "ann@x.io" });
    db.user.update.mockResolvedValue({ id: "u1" });

    await callerFor("u1").updateProfile({ name: "Ann B", email: "ann@x.io" });

    expect(db.user.update).toHaveBeenCalled();
  });

  it("rejects an email owned by another user with CONFLICT", async () => {
    db.user.findUnique.mockResolvedValue({ id: "u2", email: "taken@x.io" });

    expect(await errorCode(callerFor("u1").updateProfile({ name: "Ann", email: "taken@x.io" }))).toBe(
      "CONFLICT"
    );
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("rejects invalid input before touching the db", async () => {
    expect(await errorCode(callerFor("u1").updateProfile({ name: "", email: "ann@x.io" }))).toBe(
      "BAD_REQUEST"
    );
    expect(await errorCode(callerFor("u1").updateProfile({ name: "Ann", email: "nope" }))).toBe(
      "BAD_REQUEST"
    );
    expect(db.user.findUnique).not.toHaveBeenCalled();
  });
});

describe("changePassword", () => {
  it("stores a new hash when the current password matches", async () => {
    db.user.findUnique.mockResolvedValue({ id: "u1", passwordHash: await hash("old-pass", 4) });
    db.user.update.mockResolvedValue({ id: "u1" });

    const result = await callerFor("u1").changePassword({
      currentPassword: "old-pass",
      newPassword: "new-password",
    });

    expect(result).toEqual({ success: true });
    const call = db.user.update.mock.calls[0]![0];
    expect(call.where).toEqual({ id: "u1" });
    expect(call.data.passwordHash).not.toBe("new-password");
    expect(await compare("new-password", call.data.passwordHash)).toBe(true);
  });

  it("rejects a wrong current password with BAD_REQUEST", async () => {
    db.user.findUnique.mockResolvedValue({ id: "u1", passwordHash: await hash("old-pass", 4) });

    expect(
      await errorCode(
        callerFor("u1").changePassword({ currentPassword: "wrong", newPassword: "new-password" })
      )
    ).toBe("BAD_REQUEST");
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("rejects a user with no password hash (e.g. OAuth-only)", async () => {
    db.user.findUnique.mockResolvedValue({ id: "u1", passwordHash: null });

    expect(
      await errorCode(
        callerFor("u1").changePassword({ currentPassword: "anything", newPassword: "new-password" })
      )
    ).toBe("BAD_REQUEST");
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it("rejects a new password shorter than 8 characters", async () => {
    expect(
      await errorCode(callerFor("u1").changePassword({ currentPassword: "old-pass", newPassword: "short" }))
    ).toBe("BAD_REQUEST");
    expect(db.user.findUnique).not.toHaveBeenCalled();
  });
});
