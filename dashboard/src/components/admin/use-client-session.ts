"use client";

import React from "react";

export function useClientSessionInfo() {
  const [info, setInfo] = React.useState<{ email: string; role: string }>({
    email: "",
    role: "",
  });

  React.useEffect(() => {
    const map = new Map<string, string>();
    for (const part of document.cookie.split(";")) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = decodeURIComponent(trimmed.slice(eq + 1).trim());
      map.set(key, val);
    }

    const email =
      map.get("orch_user_email") ||
      map.get("user_email") ||
      "";
    const role =
      map.get("orch_user_role") ||
      map.get("user_role") ||
      map.get("role") ||
      "";
    setInfo({ email, role });
  }, []);

  return info;
}
