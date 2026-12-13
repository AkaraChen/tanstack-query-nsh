import {
  QueryClient,
  environmentManager,
  focusManager,
  installQueryRuntime,
  notifyManager,
  onlineManager,
  useQuery,
} from "../src/index";
import { effect, signal } from "nsh";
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

test("installQueryRuntime restores nsh focus, online, and batch bridges after custom overrides and remains idempotent", async () => {
  installQueryRuntime();

  let customFocusCleanups = 0;
  let customOnlineCleanups = 0;
  let customBatchCalls = 0;

  focusManager.setEventListener((handleFocus) => {
    handleFocus(false);
    return () => {
      customFocusCleanups += 1;
    };
  });
  onlineManager.setEventListener((setOnline) => {
    setOnline(false);
    return () => {
      customOnlineCleanups += 1;
    };
  });
  notifyManager.setBatchNotifyFunction((cb) => {
    customBatchCalls += 1;
    cb();
  });

  expect(focusManager.isFocused()).toBe(false);
  expect(onlineManager.isOnline()).toBe(false);

  try {
    installQueryRuntime();
    expect(customFocusCleanups).toBe(1);
    expect(customOnlineCleanups).toBe(1);
    expect(focusManager.isFocused()).toBe(true);
    expect(onlineManager.isOnline()).toBe(true);

    // Repeated call while active must not tear down or duplicate active listeners.
    let activeListenerCalls = 0;
    const origFocusSet = focusManager.setEventListener.bind(focusManager);
    const origOnlineSet = onlineManager.setEventListener.bind(onlineManager);
    focusManager.setEventListener = ((setup) => {
      activeListenerCalls += 1;
      return origFocusSet(setup);
    }) as typeof focusManager.setEventListener;
    onlineManager.setEventListener = ((setup) => {
      activeListenerCalls += 1;
      return origOnlineSet(setup);
    }) as typeof onlineManager.setEventListener;
    try {
      installQueryRuntime();
      expect(activeListenerCalls).toBe(0);
    } finally {
      focusManager.setEventListener = origFocusSet;
      onlineManager.setEventListener = origOnlineSet;
    }
    expect(customFocusCleanups).toBe(1);
    expect(customOnlineCleanups).toBe(1);

    // Restored notifyManager batch function uses nsh batch() instead of custom wrapper.
    const a = signal(0);
    const b = signal(0);
    let effectRuns = 0;
    effect(() => {
      void a();
      void b();
      effectRuns += 1;
    });
    expect(effectRuns).toBe(1);

    notifyManager.batch(() => {
      notifyManager.schedule(() => a.set(1));
      notifyManager.schedule(() => b.set(1));
    });
    await sleep(15);
    expect(customBatchCalls).toBe(0);
    expect(effectRuns).toBe(2);
  } finally {
    focusManager.setFocused(undefined);
    onlineManager.setOnline(true);
    installQueryRuntime();
  }
});
