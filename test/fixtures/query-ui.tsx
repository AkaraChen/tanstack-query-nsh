import {
  ErrorBoundary,
  Text,
  View,
  computed,
  mount,
  signal,
} from "nsh";
import type { Signal } from "nsh";
import {
  IsRestoringProvider,
  QueryClient,
  QueryClientProvider,
  createInfiniteQuery,
  createMutation,
  createQueries,
  createQuery,
  keepPreviousData,
  queryOptions,
  useIsFetching,
  useIsMutating,
  useMutationState,
  useQueryClient,
  useQueryClientAccessor,
} from "../../src/index";

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (err: Error) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (err: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

export function createTestClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: 10_000,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

function Probe(props: {
  keyName: () => string;
  onFetch: (k: string) => Promise<string>;
  label: string;
}) {
  const client = useQueryClient();
  const query = createQuery(() => ({
    queryKey: ["ui", props.keyName()],
    queryFn: () => props.onFetch(props.keyName()),
    placeholderData: keepPreviousData,
  }));

  return (
    <View>
      <Text>
        {props.label}:
        {query.isPending()
          ? "pending"
          : query.isError()
            ? `error:${query.error()!.message}`
            : `val:${query()}`}
      </Text>
      <Text>
        {props.label}Placeholder:{String(query.isPlaceholderData())}
      </Text>
      <Text>
        {props.label}Fetching:{String(query.isFetching())}
      </Text>
      <Text>hasClient:{String(Boolean(client))}</Text>
    </View>
  );
}

function ThrowProbe(props: {
  shouldFail: () => boolean;
  trigger: () => number;
}) {
  const q = createQuery(() => ({
    queryKey: ["throw-probe", props.trigger()],
    queryFn: async () => {
      if (props.shouldFail()) {
        throw new Error("query-boom");
      }
      return "safe-ok";
    },
    throwOnError: true,
  }));

  return <Text>throwQuery:{q() ?? "loading"}</Text>;
}

function MutationThrowProbe() {
  const m = createMutation(() => ({
    mutationFn: async () => {
      throw new Error("mutation-boom");
    },
    throwOnError: true,
  }));

  return (
    <View>
      <Text>mutSafe:idle</Text>
      <Text onPress={() => m.mutate()}>Trigger throwing mutation</Text>
    </View>
  );
}

let childAccessorMounts = 0;

function ClientAccessorProbe(props: { primaryClient: QueryClient }) {
  childAccessorMounts += 1;
  const clientAccessor = useQueryClientAccessor();

  return (
    <View>
      <Text>childMounts:{childAccessorMounts}</Text>
      <Text>
        activeClientTag:
        {clientAccessor() === props.primaryClient ? "primary" : "secondary"}
      </Text>
    </View>
  );
}

function EvalCountProbe() {
  let qEvals = 0;
  let infEvals = 0;
  let mutEvals = 0;
  let queriesEvals = 0;

  createQuery(() => {
    qEvals += 1;
    return {
      queryKey: ["ui-eval", "q"],
      queryFn: async () => "ok",
      enabled: false,
    };
  });

  createInfiniteQuery(() => {
    infEvals += 1;
    return {
      queryKey: ["ui-eval", "inf"],
      queryFn: async () => ({ items: [] as string[] }),
      initialPageParam: 0,
      getNextPageParam: () => null,
      enabled: false,
    };
  });

  createMutation(() => {
    mutEvals += 1;
    return {
      mutationKey: ["ui-eval", "mut"],
      mutationFn: async () => "ok",
    };
  });

  createQueries(() => {
    queriesEvals += 1;
    return {
      queries: [
        {
          queryKey: ["ui-eval", "list"],
          queryFn: async () => "ok",
          enabled: false,
        },
      ],
    };
  });

  return (
    <Text>
      evalCounts:{qEvals},{infEvals},{mutEvals},{queriesEvals}
    </Text>
  );
}

function InnerFixture(props: {
  activeClient: Signal<QueryClient>;
  primaryClient: QueryClient;
  secondaryClient: QueryClient;
  restoring: Signal<boolean>;
}) {
  const keyName = signal("first");
  const mountThird = signal(false);
  const queryFetches = signal(0);
  const infiniteFetches = signal(0);
  const mountSecondInf = signal(false);
  const secondPending = signal<Deferred<string> | null>(null);
  const extraIds = signal<number[]>([1, 2]);
  const throwMode = signal(false);
  const throwTick = signal(0);
  const optimisticItem = signal("initial-name");
  const mutDeferred = signal<Deferred<string> | null>(null);
  const showRestoredProbe = signal(false);

  const fetchItem = async (key: string) => {
    queryFetches.update((n) => n + 1);
    if (key === "second") {
      const def = secondPending();
      if (def) return def.promise;
    }
    return key;
  };

  const infOptions = () => ({
    queryKey: ["infinite"] as const,
    queryFn: async ({ pageParam }: { pageParam: number }) => {
      infiniteFetches.update((n) => n + 1);
      if (pageParam === 0) {
        return { items: ["p0-a", "p0-b"], next: 1 as number | null };
      }
      return { items: ["p1-c"], next: null as number | null };
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage: { items: string[]; next: number | null }) =>
      lastPage.next,
  });

  const infQuery = createInfiniteQuery(infOptions);
  const infQuery2 = createInfiniteQuery(() => ({
    ...infOptions(),
    enabled: mountSecondInf(),
  }));

  const multiQueries = createQueries(() => ({
    queries: extraIds().map((id) =>
      queryOptions({
        queryKey: ["multi", id],
        queryFn: async () => `q${id}`,
      }),
    ),
  }));

  const combinedQueries = createQueries(() => ({
    queries: extraIds().map((id) =>
      queryOptions({
        queryKey: ["multi-comb", id],
        queryFn: async () => `c${id}`,
      }),
    ),
    combine: (results) => ({
      text: results.map((r) => r() ?? "?").join("+"),
    }),
  }));

  const saveMutation = createMutation(() => ({
    mutationKey: ["save-item"],
    mutationFn: async (_next: string) => {
      const def = deferred<string>();
      mutDeferred.set(def);
      return def.promise;
    },
    onMutate: async (next: string) => {
      const previous = optimisticItem();
      optimisticItem.set(next);
      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx) optimisticItem.set(ctx.previous);
    },
  }));

  const isFetchingAll = useIsFetching();
  const isMutatingAll = useIsMutating();
  const pendingSaveVars = useMutationState(() => ({
    filters: { mutationKey: ["save-item"], status: "pending" },
    select: (m) => m.state.variables as string,
  }));

  const infLabel = computed(() => {
    const pagesData = infQuery();
    return pagesData
      ? pagesData.pages.map((p) => p.items.join(",")).join("|")
      : "inf-loading";
  });

  return (
    <View>
      <ClientAccessorProbe primaryClient={props.primaryClient} />
      <EvalCountProbe />
      <Probe keyName={keyName} onFetch={fetchItem} label="q1" />
      <Probe keyName={keyName} onFetch={fetchItem} label="q2" />
      <If when={mountThird()}>
        <Probe keyName={keyName} onFetch={fetchItem} label="q3" />
      </If>
      <Text>itemFetches:{queryFetches()}</Text>

      <Text>inf:{infLabel()}</Text>
      <Text>infHasNext:{String(Boolean(infQuery.hasNextPage()))}</Text>
      <Text>infFetches:{String(infiniteFetches())}</Text>
      <Text>inf2Ok:{String(infQuery2.isSuccess())}</Text>
      <Text>multi:{multiQueries().map((q) => q() ?? "?").join("+")}</Text>
      <Text>combined:{combinedQueries().text}</Text>
      <Text>isFetchingCount:{isFetchingAll()}</Text>
      <Text>isMutatingCount:{isMutatingAll()}</Text>
      <Text>pendingVars:{pendingSaveVars().join(",") || "none"}</Text>
      <Text>optimistic:{optimisticItem()}</Text>
      <Text>
        mutState:
        {saveMutation.isIdle()
          ? "idle"
          : saveMutation.isPending()
            ? "pending"
            : saveMutation.isError()
              ? `error:${saveMutation.error()!.message}`
              : `ok:${saveMutation()}`}
      </Text>

      <If when={showRestoredProbe()}>
        <Probe
          keyName={() => "restored-item"}
          onFetch={fetchItem}
          label="restored"
        />
      </If>

      <ErrorBoundary
        fallback={(err, reset) => (
          <Text
            onPress={() => {
              throwMode.set(false);
              throwTick.update((n) => n + 1);
              reset();
            }}
          >
            queryBoundary:{err instanceof Error ? err.message : String(err)}
          </Text>
        )}
      >
        <ThrowProbe shouldFail={throwMode} trigger={throwTick} />
      </ErrorBoundary>

      <ErrorBoundary
        fallback={(err, reset) => (
          <Text onPress={reset}>
            mutBoundary:{err instanceof Error ? err.message : String(err)}
          </Text>
        )}
      >
        <MutationThrowProbe />
      </ErrorBoundary>

      <Text onPress={() => mountThird.set(true)}>Mount third</Text>
      <Text
        onPress={() => {
          secondPending.set(deferred<string>());
          keyName.set("second");
        }}
      >
        Switch second deferred
      </Text>
      <Text onPress={() => secondPending()?.resolve("second")}>Resolve second</Text>
      <Text onPress={() => infQuery.fetchNextPage()}>Fetch next page</Text>
      <Text onPress={() => mountSecondInf.set(true)}>Mount second inf</Text>
      <Text onPress={() => extraIds.set([1, 2, 3])}>Add q3</Text>
      <Text onPress={() => saveMutation.mutate("optimistic-name")}>
        Start mutation
      </Text>
      <Text onPress={() => mutDeferred()?.resolve("saved-name")}>
        Resolve mutation
      </Text>
      <Text onPress={() => mutDeferred()?.reject(new Error("save-rejected"))}>
        Reject mutation
      </Text>
      <Text
        onPress={() => {
          throwMode.set(true);
          throwTick.update((n) => n + 1);
        }}
      >
        Trigger query error
      </Text>
      <Text
        onPress={() => {
          props.restoring.set(true);
          showRestoredProbe.set(true);
        }}
      >
        Mount while restoring
      </Text>
      <Text onPress={() => props.restoring.set(false)}>Finish restore</Text>
      <Text onPress={() => props.activeClient.set(props.secondaryClient)}>
        Switch client
      </Text>
    </View>
  );
}

export default function QueryUiFixture() {
  childAccessorMounts = 0;
  const primaryClient = createTestClient();
  const secondaryClient = createTestClient();
  const activeClient = signal<QueryClient>(primaryClient);
  const restoring = signal(false);

  return (
    <QueryClientProvider client={activeClient}>
      <IsRestoringProvider value={restoring}>
        <InnerFixture
          activeClient={activeClient}
          primaryClient={primaryClient}
          secondaryClient={secondaryClient}
          restoring={restoring}
        />
      </IsRestoringProvider>
    </QueryClientProvider>
  );
}

mount(QueryUiFixture);
