import {
  environmentManager,
  focusManager,
  notifyManager,
  onlineManager,
} from "@tanstack/query-core";
import { batch, effect, lifecycle, network, signal, untracked } from "nsh";
import type { Accessor, Signal } from "nsh";

interface SourceBinding {
  readonly source: Accessor<boolean>;
  disposed: boolean;
}

interface SourceStackConfig {
  defaultSource: Accessor<boolean>;
  isActive: Accessor<boolean>;
  sourceSignal: Signal<Accessor<boolean>>;
  restoreWhenInactive: (nextSource: Accessor<boolean> | undefined) => void;
}

function createSourceStack(config: SourceStackConfig) {
  const bindings: SourceBinding[] = [];
  let appliedOverride = false;

  const currentSource = (): Accessor<boolean> =>
    bindings.length > 0
      ? bindings[bindings.length - 1]!.source
      : config.defaultSource;

  return {
    markOverrideApplied: () => {
      if (bindings.length > 0) appliedOverride = true;
    },
    bind(source: Accessor<boolean>): () => void {
      const entry: SourceBinding = { source, disposed: false };
      bindings.push(entry);
      config.sourceSignal.set(currentSource());

      return () => {
        if (entry.disposed) return;
        entry.disposed = true;
        const prevTop = currentSource();
        const idx = bindings.lastIndexOf(entry);
        if (idx !== -1) {
          bindings.splice(idx, 1);
        }
        const nextSource = currentSource();
        if (nextSource !== prevTop) {
          config.sourceSignal.set(nextSource);
        }

        if (!untracked(config.isActive) && appliedOverride) {
          if (bindings.length === 0) {
            appliedOverride = false;
            config.restoreWhenInactive(undefined);
          } else if (nextSource !== prevTop) {
            config.restoreWhenInactive(nextSource);
          }
        }
      };
    },
  };
}

const defaultFocusSource: Accessor<boolean> = () => lifecycle() === "active";
const defaultOnlineSource: Accessor<boolean> = () => network().online;

const focusActive = signal(false);
const onlineActive = signal(false);
const focusSourceSignal = signal<Accessor<boolean>>(defaultFocusSource, {
  equals: false,
});
const onlineSourceSignal = signal<Accessor<boolean>>(defaultOnlineSource, {
  equals: false,
});

const focusStack = createSourceStack({
  defaultSource: defaultFocusSource,
  isActive: focusActive,
  sourceSignal: focusSourceSignal,
  restoreWhenInactive: (nextSource) => {
    focusManager.setFocused(nextSource ? untracked(nextSource) : undefined);
  },
});

const onlineStack = createSourceStack({
  defaultSource: defaultOnlineSource,
  isActive: onlineActive,
  sourceSignal: onlineSourceSignal,
  restoreWhenInactive: (nextSource) => {
    onlineManager.setOnline(
      untracked(nextSource ?? defaultOnlineSource),
    );
  },
});

let focusForwarder: ((focused: boolean) => void) | undefined;
let onlineForwarder: ((online: boolean) => void) | undefined;
let runtimeInstalled = false;

/**
 * Pushes a LIFO-stackable online state source onto `onlineManager`.
 * Calling the returned disposer removes that entry and restores the previous or default `network().online` source.
 */
export function bindOnlineSource(online: Accessor<boolean>): () => void {
  return onlineStack.bind(online);
}

/**
 * Pushes a LIFO-stackable focus state source onto `focusManager`.
 * Calling the returned disposer removes that entry and restores the previous or default `lifecycle() === "active"` source.
 */
export function bindFocusSource(focused: Accessor<boolean>): () => void {
  return focusStack.bind(focused);
}

/**
 * Installs `@tanstack/query-core` runtime bridges for `nsh` (Web + LLRT native).
 * Sets `isServer` and batch notification immediately; `lifecycle()` and `network()` watchers
 * activate lazily via `focusManager` and `onlineManager` subscription refcounts.
 */
export function installQueryRuntime(): void {
  environmentManager.setIsServer(() => false);
  notifyManager.setBatchNotifyFunction(batch);
  if (runtimeInstalled) return;
  runtimeInstalled = true;

  // Create root effects once outside any component owner so unmounting a provider cannot dispose them.
  // While inactive, returning before reading sourceSignal keeps zero subscriptions to lifecycle/network/sources.
  effect(() => {
    if (!focusActive()) return;
    const readFocused = focusSourceSignal();
    const focused = readFocused();
    focusStack.markOverrideApplied();
    if (focusManager.isFocused() !== focused) {
      focusForwarder?.(focused);
    }
  });

  effect(() => {
    if (!onlineActive()) return;
    const readOnline = onlineSourceSignal();
    const online = readOnline();
    onlineStack.markOverrideApplied();
    if (onlineManager.isOnline() !== online) {
      onlineForwarder?.(online);
    }
  });

  focusManager.setEventListener((handleFocus) => {
    if (!focusManager.hasListeners()) {
      return undefined;
    }
    focusForwarder = handleFocus;
    focusActive.set(true);
    return () => {
      if (focusForwarder === handleFocus) {
        focusForwarder = undefined;
        focusActive.set(false);
      }
    };
  });

  onlineManager.setEventListener((setOnline) => {
    if (!onlineManager.hasListeners()) {
      return undefined;
    }
    onlineForwarder = setOnline;
    onlineActive.set(true);
    return () => {
      if (onlineForwarder === setOnline) {
        onlineForwarder = undefined;
        onlineActive.set(false);
      }
    };
  });
}

installQueryRuntime();
