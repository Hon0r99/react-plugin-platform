"use client";

import { signIn } from "next-auth/react";
import { useState } from "react";
import { Button } from "@repo/ui";

export default function LoginPage() {
  const [username, setUsername] = useState("viewer");
  const [password, setPassword] = useState("viewer");

  return (
    <div style={{ padding: 24, maxWidth: 360 }}>
      <h1>Login</h1>

      <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
        <label>
          Username
          <input value={username} onChange={e => setUsername(e.target.value)} />
        </label>

        <label>
          Password
          <input
            value={password}
            type="password"
            onChange={e => setPassword(e.target.value)}
          />
        </label>

        <Button
          onClick={() =>
            signIn("credentials", {
              username,
              password,
              callbackUrl: "/",
            })
          }
        >
          Sign in
        </Button>

        <div style={{ fontSize: 12, opacity: 0.8 }}>
          Try: viewer/viewer or admin/admin
        </div>
      </div>
    </div>
  );
}