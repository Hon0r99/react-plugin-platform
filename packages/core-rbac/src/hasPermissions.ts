import type { GrantedPermissions, RequiredPermissions } from "./types";

export function hasPermissions(
  granted: GrantedPermissions,
  required: RequiredPermissions
): boolean {
  if (!required || required.length === 0) return true;
  if (!granted || granted.length === 0) return false;

  return required.every(p => granted.includes(p));
}