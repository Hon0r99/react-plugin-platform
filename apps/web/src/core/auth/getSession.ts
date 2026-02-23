import { getServerSession } from "next-auth";
import { authOptions } from "@repo/auth";

export async function getSession() {
  return await getServerSession(authOptions);
}