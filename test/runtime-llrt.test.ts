import {
  QueryClient,
  environmentManager,
  focusManager,
  installQueryRuntime,
  onlineManager,
  useQuery,
} from "../src/index";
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
    expect(query.isSuccess).toBe(true);
    expect(query.data).toBe("v1");
    expect(fetches).toBe(1);

    // Focus blur -> focus triggers refetchOnWindowFocus on stale query.
    focusManager.setFocused(false);
    expect(focusManager.isFocused()).toBe(false);
    focusManager.setFocused(true);
    expect(focusManager.isFocused()).toBe(true);
    await sleep(20);
    expect(fetches).toBe(2);
    expect(query.data).toBe("v2");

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
