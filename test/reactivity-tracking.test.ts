import {
  QueryClient,
  keepPreviousData,
  skipToken,
  useInfiniteQuery,
  useIsFetching,
  useIsMutating,
  useMutation,
  useMutationState,
  useQueries,
  useQuery,
  useQueryClientAccessor,
} from "../src/index";
import { effect, signal } from "nsh";
import { expect, test } from "nsh/test";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test("background refetch flipping isFetching does not re-trigger data-only effects", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  let resolveSecond: ((value: { items: number[] }) => void) | undefined;
  let call = 0;

  const query = useQuery(
    () => ({
      queryKey: ["ablation", "bg-refetch"],
      queryFn: async () => {
        call += 1;
        if (call === 1) return { items: [1, 2, 3] };
        return new Promise<{ items: number[] }>((resolve) => {
          resolveSecond = resolve;
        });
      },
    }),
    () => client,
  );

  try {
    await sleep(20);
    expect(query.isSuccess()).toBe(true);
    expect(query()).toEqual({ items: [1, 2, 3] });
    expect(query.data).toBe(query);

    let dataRuns = 0;
    let fetchingRuns = 0;
    const fetchingHistory: boolean[] = [];

    effect(() => {
      void query();
      dataRuns += 1;
    });

    effect(() => {
      fetchingHistory.push(query.isFetching());
      fetchingRuns += 1;
    });

    expect(dataRuns).toBe(1);
    expect(fetchingRuns).toBe(1);
    expect(fetchingHistory).toEqual([false]);

    const refetchPromise = query.refetch();
    await sleep(5);
    expect(query.isFetching()).toBe(true);
    expect(fetchingRuns).toBe(2);
    expect(dataRuns).toBe(1);

    // Resolve structurally identical data; query-core structural sharing preserves reference.
    resolveSecond?.({ items: [1, 2, 3] });
    await refetchPromise;
    await sleep(5);

    expect(query.isFetching()).toBe(false);
    expect(fetchingHistory).toEqual([false, true, false]);
    expect(fetchingRuns).toBe(3);
    expect(dataRuns).toBe(1);
  } finally {
    client.clear();
  }
});

test("destructured lazy Accessor methods stay reactive and alias data directly", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  let resolveQuery: ((val: string) => void) | undefined;
  const q = useQuery(
    () => ({
      queryKey: ["ablation", "destructure"],
      queryFn: () =>
        new Promise<string>((resolve) => {
          resolveQuery = resolve;
        }),
    }),
    () => client,
  );

  let resolveMut: ((val: string) => void) | undefined;
  const mut = useMutation(
    () => ({
      mutationFn: async (input: string) =>
        new Promise<string>((resolve) => {
          resolveMut = resolve;
        }),
    }),
    () => client,
  );

  try {
    expect(q.data).toBe(q);
    expect(mut.data).toBe(mut);

    const { data, isPending, isFetching } = q;
    const {
      data: mutData,
      isPending: mutPending,
      mutate,
    } = mut;

    const pendingSeen: boolean[] = [];
    const dataSeen: Array<string | undefined> = [];
    const mutPendingSeen: boolean[] = [];

    effect(() => {
      pendingSeen.push(isPending());
    });
    effect(() => {
      dataSeen.push(data());
    });
    effect(() => {
      mutPendingSeen.push(mutPending());
    });

    expect(pendingSeen).toEqual([true]);
    expect(dataSeen).toEqual([undefined]);
    expect(isFetching()).toBe(true);

    resolveQuery?.("loaded-destructured");
    await sleep(15);

    expect(pendingSeen).toEqual([true, false]);
    expect(dataSeen).toEqual([undefined, "loaded-destructured"]);
    expect(isFetching()).toBe(false);

    mutate("ok");
    await sleep(5);
    expect(mutPendingSeen).toEqual([false, true]);

    resolveMut?.("mut-done");
    await sleep(15);
    expect(mutPendingSeen).toEqual([false, true, false]);
    expect(mutData()).toBe("mut-done");
  } finally {
    client.clear();
  }
});

test("dynamic first read of isFetching mid-flight observes true and tracks completion", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  let resolveSecond: ((value: string) => void) | undefined;
  let call = 0;

  const query = useQuery(
    () => ({
      queryKey: ["ablation", "late-read"],
      queryFn: async () => {
        call += 1;
        if (call === 1) return "initial";
        return new Promise<string>((resolve) => {
          resolveSecond = resolve;
        });
      },
    }),
    () => client,
  );

  try {
    await sleep(20);
    expect(query()).toBe("initial");

    // Start background refetch BEFORE `query.isFetching()` has ever been called.
    const refetchPromise = query.refetch();
    await sleep(5);

    const seen: boolean[] = [];
    effect(() => {
      seen.push(query.isFetching());
    });
    expect(seen).toEqual([true]);

    resolveSecond?.("updated");
    await refetchPromise;
    await sleep(5);

    expect(seen).toEqual([true, false]);
    expect(query()).toBe("updated");
  } finally {
    client.clear();
  }
});

test("reactive queryKey switch with keepPreviousData and skipToken tracks accurately", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const id = signal<string | undefined>("a");
  let resolveB: ((val: string) => void) | undefined;

  const query = useQuery(
    () => ({
      queryKey: ["item", id()],
      queryFn:
        id() !== undefined
          ? async () => {
              const current = id()!;
              if (current === "a") return "alpha";
              return new Promise<string>((resolve) => {
                resolveB = resolve;
              });
            }
          : skipToken,
      placeholderData: keepPreviousData,
    }),
    () => client,
  );

  try {
    await sleep(20);
    expect(query()).toBe("alpha");
    expect(query.isPlaceholderData()).toBe(false);

    const placeholderSeen: boolean[] = [];
    effect(() => {
      placeholderSeen.push(query.isPlaceholderData());
    });

    id.set("b");
    await sleep(5);
    expect(query.isPlaceholderData()).toBe(true);
    expect(query()).toBe("alpha");

    resolveB?.("second-value");
    await sleep(20);
    expect(query.isPlaceholderData()).toBe(false);
    expect(query()).toBe("second-value");
    expect(placeholderSeen).toEqual([false, true, false]);

    // Switching key to undefined disables fetch via skipToken.
    id.set(undefined);
    expect(query.isEnabled()).toBe(false);
  } finally {
    client.clear();
  }
});

test("useQueries isolates per-slot updates and supports combine, while cache hooks stay live", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  let call0 = 0;
  let resolve0Second: ((v: string) => void) | undefined;

  const queries = useQueries(
    () => ({
      queries: [
        {
          queryKey: ["slot", 0],
          queryFn: async () => {
            call0 += 1;
            if (call0 === 1) return "s0-v1";
            return new Promise<string>((resolve) => {
              resolve0Second = resolve;
            });
          },
        },
        {
          queryKey: ["slot", 1],
          queryFn: async () => "s1-v1",
        },
      ],
    }),
    () => client,
  );

  const combined = useQueries(
    () => ({
      queries: [
        { queryKey: ["comb", 0], queryFn: async () => 10 },
        { queryKey: ["comb", 1], queryFn: async () => 32 },
      ],
      combine: (results) => ({
        total: results.reduce((sum, r) => sum + (r() ?? 0), 0),
        pending: results.some((r) => r.isPending()),
      }),
    }),
    () => client,
  );

  const fetchingCount = useIsFetching(undefined, () => client);
  const mutatingCount = useIsMutating(undefined, () => client);
  const pendingMutations = useMutationState(
    () => ({
      filters: { status: "pending" },
      select: (m) => m.state.variables,
    }),
    () => client,
  );

  let resolveMut: ((v: string) => void) | undefined;
  const mut = useMutation(
    () => ({
      mutationFn: async (_name: string) =>
        new Promise<string>((resolve) => {
          resolveMut = resolve;
        }),
    }),
    () => client,
  );

  try {
    await sleep(25);
    expect(queries()[0]!()).toBe("s0-v1");
    expect(queries()[1]!()).toBe("s1-v1");
    expect(combined().total).toBe(42);
    expect(combined().pending).toBe(false);
    expect(fetchingCount()).toBe(0);
    expect(mutatingCount()).toBe(0);

    const slot1Ref = queries()[1];
    let slot0Runs = 0;
    let slot1Runs = 0;
    effect(() => {
      void queries()[0]!();
      slot0Runs += 1;
    });
    effect(() => {
      void queries()[1]!();
      slot1Runs += 1;
    });
    expect(slot0Runs).toBe(1);
    expect(slot1Runs).toBe(1);

    const p0 = queries()[0]!.refetch();
    await sleep(5);
    expect(fetchingCount()).toBe(1);

    resolve0Second?.("s0-v2");
    await p0;
    await sleep(10);

    expect(queries()[0]!()).toBe("s0-v2");
    expect(slot0Runs).toBe(2);
    expect(slot1Runs).toBe(1);
    expect(queries()[1]).toBe(slot1Ref);
    expect(fetchingCount()).toBe(0);

    mut.mutate("task-alpha");
    await sleep(5);
    expect(mut.isPending()).toBe(true);
    expect(mut.variables()).toBe("task-alpha");
    expect(mutatingCount()).toBe(1);
    expect(pendingMutations()).toEqual(["task-alpha"]);

    resolveMut?.("done-alpha");
    await sleep(15);
    expect(mut.isSuccess()).toBe(true);
    expect(mut()).toBe("done-alpha");
    expect(mutatingCount()).toBe(0);
    expect(pendingMutations()).toEqual([]);
  } finally {
    client.clear();
  }
});

test("useQuery, useInfiniteQuery, useMutation, and useQueries evaluate options() once on mount", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  const qKey = signal(1);
  const infKey = signal(1);
  const mutTag = signal("a");
  const listKey = signal(1);
  const combKey = signal(1);

  let qEvals = 0;
  let infEvals = 0;
  let mutEvals = 0;
  let listEvals = 0;
  let combEvals = 0;

  useQuery(
    () => {
      qEvals += 1;
      return {
        queryKey: ["single-eval", "q", qKey()],
        queryFn: async () => "ok",
      };
    },
    () => client,
  );

  useInfiniteQuery(
    () => {
      infEvals += 1;
      return {
        queryKey: ["single-eval", "inf", infKey()],
        queryFn: async ({ pageParam }: { pageParam: number }) => ({ pageParam }),
        initialPageParam: 0,
        getNextPageParam: () => null,
      };
    },
    () => client,
  );

  useMutation(
    () => {
      mutEvals += 1;
      return {
        mutationKey: ["single-eval", "mut", mutTag()],
        mutationFn: async () => "ok",
      };
    },
    () => client,
  );

  useQueries(
    () => {
      listEvals += 1;
      return {
        queries: [
          {
            queryKey: ["single-eval", "list", listKey()],
            queryFn: async () => 1,
          },
        ],
      };
    },
    () => client,
  );

  useQueries(
    () => {
      combEvals += 1;
      return {
        queries: [
          {
            queryKey: ["single-eval", "comb", combKey()],
            queryFn: async () => 2,
          },
        ],
        combine: (results) => results[0]() ?? 0,
      };
    },
    () => client,
  );

  try {
    expect(qEvals).toBe(1);
    expect(infEvals).toBe(1);
    expect(mutEvals).toBe(1);
    expect(listEvals).toBe(1);
    expect(combEvals).toBe(1);

    qKey.set(2);
    infKey.set(2);
    mutTag.set("b");
    listKey.set(2);
    combKey.set(2);

    expect(qEvals).toBe(2);
    expect(infEvals).toBe(2);
    expect(mutEvals).toBe(2);
    expect(listEvals).toBe(2);
    expect(combEvals).toBe(2);
  } finally {
    await sleep(10);
    client.clear();
  }
});

test("useQueries tracks external nsh signals read inside combine() with structural sharing", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const multiplier = signal(2);
  const includeBonus = signal(false);
  const bonus = signal(100);
  const caseInsensitiveTag = signal("alpha");

  let optionsEvals = 0;
  let fetches = 0;

  const combined = useQueries(
    () => {
      optionsEvals += 1;
      return {
        queries: [
          {
            queryKey: ["combine-ext", 0],
            queryFn: async () => {
              fetches += 1;
              return 10;
            },
          },
          {
            queryKey: ["combine-ext", 1],
            queryFn: async () => {
              fetches += 1;
              return 5;
            },
          },
        ],
        combine: (results) => {
          const base = results.reduce((sum, r) => sum + (r() ?? 0), 0);
          const extra = includeBonus() ? bonus() : 0;
          return {
            score: base * multiplier() + extra,
            tag: caseInsensitiveTag().toUpperCase(),
          };
        },
      };
    },
    () => client,
  );

  try {
    await sleep(25);
    expect(optionsEvals).toBe(1);
    expect(fetches).toBe(2);

    const seen: Array<{ score: number; tag: string }> = [];
    effect(() => {
      seen.push(combined());
    });

    expect(seen).toEqual([{ score: 30, tag: "ALPHA" }]);

    multiplier.set(3);
    expect(combined()).toEqual({ score: 45, tag: "ALPHA" });
    expect(seen.length).toBe(2);

    includeBonus.set(true);
    expect(combined()).toEqual({ score: 145, tag: "ALPHA" });
    expect(seen.length).toBe(3);

    bonus.set(250);
    expect(combined()).toEqual({ score: 295, tag: "ALPHA" });
    expect(seen.length).toBe(4);

    // Same normalized output preserves reference via replaceEqualDeep and skips downstream effect.
    const refBefore = combined();
    caseInsensitiveTag.set("ALPHA");
    expect(combined()).toBe(refBefore);
    expect(seen.length).toBe(4);

    // Updating query options or refetching was never triggered by combine-only signals.
    expect(optionsEvals).toBe(1);
    expect(fetches).toBe(2);
  } finally {
    client.clear();
  }
});

test("useQueryClientAccessor throws without provider and resolves explicit client or accessor", () => {
  expect(() => useQueryClientAccessor()).toThrow(
    "No QueryClient set, use QueryClientProvider to set one",
  );

  const clientA = new QueryClient();
  const clientB = new QueryClient();
  const active = signal(clientA);

  const direct = useQueryClientAccessor(clientA);
  expect(direct()).toBe(clientA);

  const reactive = useQueryClientAccessor(active);
  const seen: QueryClient[] = [];
  effect(() => {
    seen.push(reactive());
  });
  expect(seen).toEqual([clientA]);

  active.set(clientB);
  expect(seen).toEqual([clientA, clientB]);
});
