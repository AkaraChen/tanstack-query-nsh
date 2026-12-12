import {
  environmentManager,
  focusManager,
  notifyManager,
  onlineManager,
} from "@tanstack/query-core";
import { batch, effect, lifecycle, network, untracked } from "nsh";

let focusForwarder: ((focused: boolean) => void) | undefined;
let onlineForwarder: ((online: boolean) => void) | undefined;
let watchersStarted = false;
let runtimeInstalled = false;

function ensureWatchers(): void {
  if (watchersStarted) return;
  watchersStarted = true;

  effect(() => {
    const focused = lifecycle() === "active";
    focusForwarder?.(focused);
  });

  effect(() => {
    const online = network().online;
    onlineForwarder?.(online);
  });
}

/**
 * Installs `@tanstack/query-core` runtime bridges for `nsh` (Web + LLRT native).
 * Idempotent across repeated calls and reactive client mounts.
 */
export function installQueryRuntime(): void {
  environmentManager.setIsServer(() => false);
  ensureWatchers();
  if (runtimeInstalled) return;
  runtimeInstalled = true;

  notifyManager.setBatchNotifyFunction(batch);

  focusManager.setEventListener((handleFocus) => {
    focusForwarder = handleFocus;
    handleFocus(untracked(lifecycle) === "active");
    return () => {
      if (focusForwarder === handleFocus) {
        focusForwarder = undefined;
      }
    };
  });

  onlineManager.setEventListener((setOnline) => {
    onlineForwarder = setOnline;
    setOnline(untracked(network).online);
    return () => {
      if (onlineForwarder === setOnline) {
        onlineForwarder = undefined;
      }
    };
  });
}

installQueryRuntime();
