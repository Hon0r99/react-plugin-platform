export type MockRole = "viewer" | "admin";

export const MOCK_ROLE: MockRole = "admin";

export function getGrantedPermissions(): string[] {
  if (MOCK_ROLE === "viewer") {
    return ["hello.read", "admin.access"];
  }
  return ["hello.read"];
}