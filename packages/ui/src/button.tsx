"use client";

import * as React from "react";

export function Button(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      style={{
        padding: "8px 12px",
        borderRadius: 10,
        border: "1px solid #333",
        background: "transparent",
        color: "inherit",
        cursor: "pointer",
      }}
    />
  );
}