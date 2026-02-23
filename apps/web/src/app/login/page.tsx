import {getServerSession} from "next-auth";
import {redirect} from "next/navigation";
import { authOptions } from "@repo/auth";
import LoginForm from "@/app/login/ui/LoginForm";

export default async function LoginPage() {
  const session = await getServerSession(authOptions);
  if (session) redirect("/");
  return <LoginForm/>;
}