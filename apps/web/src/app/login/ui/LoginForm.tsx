"use client";

import { signIn } from "next-auth/react";
import { useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";

import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@repo/ui/components/card";

function getErrorMessage(code: string | null) {
  if (!code) return null;
  if (code === "CredentialsSignin") return "Неверный email или пароль.";
  if (code === "TooManyAttempts") {
    return "Слишком много неудачных попыток. Попробуй снова через минуту.";
  }
  return "Не удалось войти. Попробуй ещё раз.";
}

export default function LoginForm() {
  const params = useSearchParams();
  const error = getErrorMessage(params.get("error"));

  const [email, setEmail] = useState("viewer@example.com");
  const [password, setPassword] = useState("viewer");
  const [isPending, startTransition] = useTransition();

  return (
    <div className="min-h-svh flex items-center justify-center p-6">
      <div className="w-full max-w-105">
        <Card>
          <CardHeader>
            <CardTitle>Sign in</CardTitle>
            <CardDescription>
              Use seeded accounts: <span className="font-mono">viewer@example.com</span> / <span className="font-mono">viewer</span>
              <br />
              or <span className="font-mono">admin@example.com</span> / <span className="font-mono">admin</span>
            </CardDescription>
          </CardHeader>

          <CardContent className="grid gap-4">
            {error ? (
              <div className="rounded-md border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm">
                {error}
              </div>
            ) : null}

            <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                value={email}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                value={password}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setPassword(e.target.value)}
                type="password"
                autoComplete="current-password"
              />
            </div>
          </CardContent>

          <CardFooter className="flex gap-2">
            <Button
              className="w-full"
              disabled={isPending}
              onClick={() =>
                startTransition(() => {
                  signIn("credentials", {
                    email,
                    password,
                    callbackUrl: "/",
                  });
                })
              }
            >
              {isPending ? "Signing in..." : "Sign in"}
            </Button>
          </CardFooter>
        </Card>

        <div className="mt-4 text-center text-xs text-muted-foreground">
          Unauthorized users can only access <span className="font-mono">/login</span>.
        </div>
      </div>
    </div>
  );
}