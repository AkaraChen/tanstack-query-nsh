import {
  QueryClient,
  bindFocusSource,
  bindOnlineSource,
  environmentManager,
  focusManager,
  installQueryRuntime,
  onlineManager,
  useQuery,
} from "../src/index";
import { signal } from "nsh";
import { expect, test } from "nsh/test";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("installQueryRuntime enforces client mode in windowless LLRT runtime and activates timers", async () => {
  expect(typeof (globalThis as { window?: unknown }).window).toBe("undefined");

  // Simulate an unbridged LLRT runtime reset to server mode.
  environmentManager.setIsServer(() => true);
  expect(environmentManager.isServer()).toBe(true);

  installQueryRuntime();
  expect(environmentManager.isServer()).toBe(false);

  // Repeated calls are idempotent and preserve non-server mode.
  installQueryRuntime();
  expect(environmentManager.isServer()).toBe(false);

  const client = new QueryClient();
  try {
    let calls = 0;
    const key = ["runtime", "timers"] as const;
    const value = await client.fetchQuery({
      queryKey: key,
      queryFn: async () => {
        calls += 1;
        return `tick-${calls}`;
      },
      staleTime: 20,
      gcTime: 45,
    });

    expect(value).toBe("tick-1");
    expect(
      client.getQueryCache().find({ queryKey: key })?.isStaleByTime(20),
    ).toBe(false);

    await sleep(30);
    const staleEntry = client.getQueryCache().find({ queryKey: key });
    expect(staleEntry).toBeDefined();
    expect(staleEntry?.isStaleByTime(20)).toBe(true);

    // Waiting past gcTime (45ms from settle) must garbage-collect unmounted queries.
    await sleep(55);
    expect(client.getQueryCache().find({ queryKey: key })).toBeUndefined();
  } finally {
    client.clear();
  }
});

test("focusManager and onlineManager bridge nsh lifecycle and drive refetch/pause transitions", async () => {
  installQueryRuntime();
  expect(focusManager.isFocused()).toBe(true);
  expect(onlineManager.isOnline()).toBe(true);

  const client = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: 0,
      },
    },
  });
  client.mount();

  let fetches = 0;
  const query = useQuery(
    () => ({
      queryKey: ["runtime", "focus-online"],
      queryFn: async () => {
        fetches += 1;
        return `v${fetches}`;
      },
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
    }),
    () => client,
  );

  try {
    await sleep(20);
    expect(query.isSuccess()).toBe(true);
    expect(query()).toBe("v1");
    expect(fetches).toBe(1);

    // Focus blur -> focus triggers refetchOnWindowFocus on stale query.
    focusManager.setFocused(false);
    expect(focusManager.isFocused()).toBe(false);
    focusManager.setFocused(true);
    expect(focusManager.isFocused()).toBe(true);
    await sleep(20);
    expect(fetches).toBe(2);
    expect(query()).toBe("v2");

    // Offline pauses fetches; online reconnect resumes and refetches stale query.
    onlineManager.setOnline(false);
    expect(onlineManager.isOnline()).toBe(false);
    void query.refetch();
    await sleep(15);
    expect(fetches).toBe(2);

    onlineManager.setOnline(true);
    expect(onlineManager.isOnline()).toBe(true);
    await sleep(25);
    expect(fetches).toBeGreaterThanOrEqual(3);
  } finally {
    focusManager.setFocused(undefined);
    onlineManager.setOnline(true);
    client.unmount();
    client.clear();
  }
});

test("runtime watchers activate lazily via focusManager/onlineManager subscription refcounts", () => {
  installQueryRuntime();

  const onlineSig = signal(true);
  const focusSig = signal(true);
  let onlineReads = 0;
  let focusReads = 0;

  const disposeOnline = bindOnlineSource(() => {
    onlineReads += 1;
    return onlineSig();
  });
  const disposeFocus = bindFocusSource(() => {
    focusReads += 1;
    return focusSig();
  });

  const client1 = new QueryClient();
  const client2 = new QueryClient();

  try {
    // Zero mounted clients: binding and mutating sources must do zero reactive tracking.
    onlineSig.set(false);
    focusSig.set(false);
    expect(onlineReads).toBe(0);
    expect(focusReads).toBe(0);

    // 0 -> 1 mount activates both watchers and syncs current bound values.
    client1.mount();
    expect(onlineReads).toBe(1);
    expect(focusReads).toBe(1);
    expect(onlineManager.isOnline()).toBe(false);
    expect(focusManager.isFocused()).toBe(false);

    // 1 -> 2 -> 1 mount keeps watchers active.
    client2.mount();
    client1.unmount();
    onlineSig.set(true);
    focusSig.set(true);
    expect(onlineReads).toBe(2);
    expect(focusReads).toBe(2);
    expect(onlineManager.isOnline()).toBe(true);
    expect(focusManager.isFocused()).toBe(true);

    // 1 -> 0 unmount tears down watchers: further signal updates do zero reads.
    client2.unmount();
    const onlineReadsAfterUnmount = onlineReads;
    const focusReadsAfterUnmount = focusReads;
    onlineSig.set(false);
    onlineSig.set(true);
    focusSig.set(false);
    focusSig.set(true);
    expect(onlineReads).toBe(onlineReadsAfterUnmount);
    expect(focusReads).toBe(focusReadsAfterUnmount);

    // 0 -> 1 remount reactivates watchers and picks up the latest signal values.
    onlineSig.set(false);
    focusSig.set(false);
    client1.mount();
    expect(onlineReads).toBe(onlineReadsAfterUnmount + 1);
    expect(focusReads).toBe(focusReadsAfterUnmount + 1);
    expect(onlineManager.isOnline()).toBe(false);
    expect(focusManager.isFocused()).toBe(false);
  } finally {
    client1.unmount();
    client2.unmount();
    // Disposing while unmounted must restore default focus/online state without leaving overrides stuck.
    disposeOnline();
    disposeFocus();
    client1.clear();
    client2.clear();
  }

  expect(onlineManager.isOnline()).toBe(true);
  expect(focusManager.isFocused()).toBe(true);
});

test("bindOnlineSource and bindFocusSource stack LIFO and cleanly restore previous/default sources", async () => {
  installQueryRuntime();

  const client = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: 0,
      },
    },
  });
  client.mount();

  let fetches = 0;
  const query = useQuery(
    () => ({
      queryKey: ["runtime", "lifo-sources"],
      queryFn: async () => {
        fetches += 1;
        return `run-${fetches}`;
      },
      refetchOnReconnect: true,
      refetchOnWindowFocus: true,
    }),
    () => client,
  );

  const online1 = signal(false);
  const online2 = signal(true);
  const focus1 = signal(false);
  const focus2 = signal(true);

  let disposeOnline1: (() => void) | undefined;
  let disposeOnline2: (() => void) | undefined;
  let disposeFocus1: (() => void) | undefined;
  let disposeFocus2: (() => void) | undefined;

  try {
    await sleep(20);
    expect(fetches).toBe(1);

    // Push online1 (offline): pauses fetches.
    disposeOnline1 = bindOnlineSource(online1);
    expect(onlineManager.isOnline()).toBe(false);
    void query.refetch();
    await sleep(15);
    expect(fetches).toBe(1);

    // Push online2 (online) over online1: overrides online1 and triggers reconnect refetch.
    disposeOnline2 = bindOnlineSource(online2);
    expect(onlineManager.isOnline()).toBe(true);
    await sleep(20);
    expect(fetches).toBeGreaterThanOrEqual(2);

    // Mutating occluded online1 has no effect while online2 is on top.
    online1.set(true);
    online1.set(false);
    expect(onlineManager.isOnline()).toBe(true);

    // Dispose online2 -> restores online1 (false). Second dispose call is a safe no-op.
    disposeOnline2();
    disposeOnline2();
    expect(onlineManager.isOnline()).toBe(false);

    // Dispose online1 -> restores default network().online (true).
    disposeOnline1();
    expect(onlineManager.isOnline()).toBe(true);
    await sleep(20);

    // Push focus1 (unfocused), then focus2 (focused) -> blur/focus refetch fires on reconnect to active.
    const fetchesBeforeFocus = fetches;
    disposeFocus1 = bindFocusSource(focus1);
    expect(focusManager.isFocused()).toBe(false);

    disposeFocus2 = bindFocusSource(focus2);
    expect(focusManager.isFocused()).toBe(true);
    await sleep(20);
    expect(fetches).toBeGreaterThanOrEqual(fetchesBeforeFocus + 1);

    // Mutating occluded focus1 has no effect while focus2 is on top.
    focus1.set(true);
    focus1.set(false);
    expect(focusManager.isFocused()).toBe(true);

    // Dispose focus2 -> restores focus1 (false); idempotent second dispose.
    disposeFocus2();
    disposeFocus2();
    expect(focusManager.isFocused()).toBe(false);

    // Dispose focus1 -> restores default lifecycle() === "active" (true).
    disposeFocus1();
    expect(focusManager.isFocused()).toBe(true);
  } finally {
    disposeOnline2?.();
    disposeOnline1?.();
    disposeFocus2?.();
    disposeFocus1?.();
    client.unmount();
    client.clear();
  }
});
