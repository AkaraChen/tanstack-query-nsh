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

const setupFocus: Parameters<typeof focusManager.setEventListener>[0] = (
  handleFocus,
) => {
  focusForwarder = handleFocus;
  handleFocus(untracked(lifecycle) === "active");
  return () => {
    if (focusForwarder === handleFocus) {
      focusForwarder = undefined;
    }
  };
};

const setupOnline: Parameters<typeof onlineManager.setEventListener>[0] = (
  setOnline,
) => {
  onlineForwarder = setOnline;
  setOnline(untracked(network).online);
  return () => {
    if (onlineForwarder === setOnline) {
      onlineForwarder = undefined;
    }
  };
};

/**
 * Installs `@tanstack/query-core` runtime bridges for `nsh` (Web + QuickJS/LLRT native).
 * Idempotent across repeated calls and restores bridges after custom listener overrides.
 */
export function installQueryRuntime(): void {
  environmentManager.setIsServer(() => false);
  ensureWatchers();
  notifyManager.setBatchNotifyFunction(batch);

  if (!focusForwarder) {
    focusManager.setEventListener(setupFocus);
  }

  if (!onlineForwarder) {
    onlineManager.setEventListener(setupOnline);
  }
}

installQueryRuntime();
