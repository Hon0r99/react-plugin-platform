"use client";

import { Button } from "@repo/ui/components/button"


export function HelloPage() {
  return (
    <div style={{ padding: 24 }}>
      <h1>Hello from plugin 🎉</h1>
      <Button onClick={() => alert("Plugin works!")}>Click</Button>
    </div>
  );
}