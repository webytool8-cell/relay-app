"use client";

import { Cloud, CloudAlert, CloudOff, RefreshCw } from "lucide-react";
import { useStore } from "@/lib/store";
import { useSync } from "@/lib/sync";
import { Link } from "./ui";

/** Small status link to Settings; hidden when no sheet is set up. */
export function SyncIndicator() {
  const { mode, busy, error } = useSync();
  const pending = useStore()?.pending.size ?? 0;
  if (mode === "device" || mode === "checking") return null;
  const [Icon, label] = busy
    ? [RefreshCw, "Syncing"]
    : mode === "signed_out"
      ? [CloudAlert, "Sign in to sync"]
      : error
        ? [CloudAlert, "Sync problem"]
        : mode === "unreachable" || pending
          ? [CloudOff, "Not synced yet"]
          : [Cloud, "Synced"];
  return (
    <Link to="/settings" className="flex min-h-11 items-center gap-1.5 px-1 text-sm text-muted">
      <Icon size={18} aria-hidden />
      {label}
    </Link>
  );
}
