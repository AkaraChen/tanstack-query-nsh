import {
  QueryClient,
  keepPreviousData,
  skipToken,
  useIsFetching,
  useIsMutating,
  useMutation,
  useMutationState,
  useQueries,
  useQuery,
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
