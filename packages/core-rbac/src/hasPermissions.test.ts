import { describe, expect, it } from "vitest";
import { hasPermissions } from "./hasPermissions";

describe("hasPermissions", () => {
  it("allows access when no permissions are required", () => {
    expect(hasPermissions([], undefined)).toBe(true);
    expect(hasPermissions(undefined, [])).toBe(true);
  });

  it("denies access when permissions are required but none are granted", () => {
    expect(hasPermissions(undefined, ["users.read"])).toBe(false);
    expect(hasPermissions([], ["users.read"])).toBe(false);
  });

  it("allows access when all required permissions are granted", () => {
    expect(hasPermissions(["users.read", "users.write"], ["users.read"])).toBe(true);
    expect(
      hasPermissions(["users.read", "users.write"], ["users.read", "users.write"])
    ).toBe(true);
  });

  it("denies access when only some required permissions are granted", () => {
    expect(hasPermissions(["users.read"], ["users.read", "users.write"])).toBe(false);
  });

  it("is unaffected by extra granted permissions", () => {
    expect(hasPermissions(["users.read", "admin.manage"], ["users.read"])).toBe(true);
  });
});
