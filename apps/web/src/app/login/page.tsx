"use client";

import { signIn } from "next-auth/react";
import { useState } from "react";

export default function LoginPage() {
  const [email, setEmail] = useState("viewer@example.com");
  const [password, setPassword] = useState("viewer");

  return (
    <div style={{ padding: 24, maxWidth: 360 }}>
      <h1>Login</h1>

      <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
        <label>
          Email
          <input value={email} onChange={e => setEmail(e.target.value)} />
        </label>

        <label>
          Password
          <input
            value={password}
            type="password"
            onChange={e => setPassword(e.target.value)}
          />
        </label>

        <button
          onClick={() =>
            signIn("credentials", {
              email,
              password,
              callbackUrl: "/",
            })
          }
        >
          Sign in
        </button>

        <div style={{ fontSize: 12, opacity: 0.8 }}>
          Try: viewer@example.com / viewer or admin@example.com / admin
        </div>
      </div>
    </div>
  );
}