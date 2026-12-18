import { effect, signal } from "nsh";
import { expect, test } from "nsh/test";
import {
  QueryClient,
  createQuery,
  infiniteQueryOptions,
  keepPreviousData,
  queryOptions,
  skipToken,
  useInfiniteQuery,
  useQuery,
} from "../src/index";
import type {
  DefinedUseQueryResult,
  InfiniteData,
  QueryFunction,
  UseQueryOptions,
  UseQueryResult,
} from "../src/index";

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B
  ? 1
  : 2
  ? true
  : false;

function assertType<T extends true>(_?: T) {}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface Post {
  id: number;
  title: string;
}

interface CustomError {
  code: number;
  message: string;
}

interface PageItem {
  items: number[];
  next: number | undefined;
}

test("queryOptions and infiniteQueryOptions contextually infer AbortSignal, pageParam, and keepPreviousData", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const postOpts = queryOptions({
    queryKey: ["inference-post", 1] as const,
    queryFn: async ({ signal }) => {
      assertType<Equal<typeof signal, AbortSignal>>();
      return { id: 1, title: signal.aborted ? "aborted" : "ok" };
    },
    placeholderData: keepPreviousData,
  });

  const postData = client.getQueryData(postOpts.queryKey);
  assertType<Equal<typeof postData, Post | undefined>>();

  const infOpts = infiniteQueryOptions({
    queryKey: ["inference-feed", 1] as const,
    queryFn: async ({ signal, pageParam }) => {
      assertType<Equal<typeof signal, AbortSignal>>();
      assertType<Equal<typeof pageParam, number>>();
      return {
        items: [pageParam],
        next: pageParam < 1 ? pageParam + 1 : undefined,
      };
    },
    initialPageParam: 0,
    getNextPageParam: (last) => {
      assertType<Equal<typeof last, PageItem>>();
      return last.next;
    },
    placeholderData: keepPreviousData,
  });

  const infCached = client.getQueryData(infOpts.queryKey);
  assertType<Equal<typeof infCached, InfiniteData<PageItem, unknown> | undefined>>();

  // Runtime check: keepPreviousData retains previous value while aborting superseded AbortSignal.
  const page = signal(1);
  let abortedCount = 0;
  let resolveSecond: ((value: Post) => void) | undefined;

  const q = useQuery(
    () =>
      queryOptions({
        queryKey: ["inference-page", page()] as const,
        queryFn: async ({ signal: abortSignal }) => {
          assertType<Equal<typeof abortSignal, AbortSignal>>();
          const currentPage = page();
          if (currentPage === 1) {
            return { id: 1, title: "page-1" };
          }
          if (currentPage === 2) {
            return new Promise<Post>((resolve, reject) => {
              abortSignal.addEventListener("abort", () => {
                abortedCount += 1;
                reject(new Error("aborted"));
              });
              resolveSecond = resolve;
            });
          }
          return { id: 3, title: "page-3" };
        },
        placeholderData: keepPreviousData,
      }),
    () => client,
  );

  try {
    await sleep(20);
    expect(q()).toEqual({ id: 1, title: "page-1" });
    expect(q.isPlaceholderData()).toBe(false);

    page.set(2);
    await sleep(5);
    expect(q.isPlaceholderData()).toBe(true);
    expect(q()).toEqual({ id: 1, title: "page-1" });

    // Superseding page 2 triggers abort on its AbortSignal.
    page.set(3);
    await sleep(20);
    expect(abortedCount).toBe(1);
    expect(q.isPlaceholderData()).toBe(false);
    expect(q()).toEqual({ id: 3, title: "page-3" });
    resolveSecond?.({ id: 2, title: "late" });

    const infRes = useInfiniteQuery(() => infOpts, () => client);
    await sleep(20);
    expect(infRes()?.pages).toEqual([{ items: [0], next: 1 }]);
  } finally {
    client.clear();
  }
});

test("UnusedSkipTokenOptions excludes SkipToken from queryFn and works cleanly with fetchQuery/fetchInfiniteQuery", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const postOpts = queryOptions({
    queryKey: ["unused-skip-post", 7] as const,
    queryFn: async ({ signal }) => {
      assertType<Equal<typeof signal, AbortSignal>>();
      return { id: 7, title: "fetched" };
    },
  });

  assertType<
    Equal<
      Exclude<typeof postOpts.queryFn, undefined>,
      QueryFunction<Post, readonly ["unused-skip-post", 7], never>
    >
  >();

  // Directly callable after checking undefined — no SkipToken symbol union.
  let directResult: Post | undefined;
  if (postOpts.queryFn) {
    directResult = await postOpts.queryFn({
      client,
      queryKey: ["unused-skip-post", 7],
      signal: new AbortController().signal,
      meta: undefined,
    });
  }

  const fetchPromise = client.fetchQuery(postOpts);
  assertType<Equal<typeof fetchPromise, Promise<Post>>>();

  const infOpts = infiniteQueryOptions({
    queryKey: ["unused-skip-inf"] as const,
    queryFn: async ({ signal, pageParam }) => {
      assertType<Equal<typeof signal, AbortSignal>>();
      assertType<Equal<typeof pageParam, number>>();
      return {
        items: [pageParam],
        next: pageParam < 1 ? pageParam + 1 : undefined,
      };
    },
    initialPageParam: 0,
    getNextPageParam: (last) => last.next,
  });

  assertType<
    Equal<
      Exclude<typeof infOpts.queryFn, undefined>,
      QueryFunction<PageItem, readonly ["unused-skip-inf"], number>
    >
  >();

  if (infOpts.queryFn) {
    const firstPage = await infOpts.queryFn({
      client,
      queryKey: ["unused-skip-inf"],
      signal: new AbortController().signal,
      pageParam: 0,
      direction: "forward",
      meta: undefined,
    });
    expect(firstPage).toEqual({ items: [0], next: 1 });
  }

  const infPromise = client.fetchInfiniteQuery(infOpts);
  assertType<Equal<typeof infPromise, Promise<InfiniteData<PageItem, number>>>>();

  // Conditional skipToken still selects UndefinedInitialDataQueryOptions / UndefinedInitialDataInfiniteQueryOptions.
  const maybeId = signal<number | undefined>(undefined);
  const conditionalQuery = useQuery(
    () =>
      queryOptions({
        queryKey: ["cond-skip", maybeId()] as const,
        queryFn:
          maybeId() !== undefined
            ? async ({ signal: s }) => {
                assertType<Equal<typeof s, AbortSignal>>();
                return { id: maybeId()!, title: "enabled" };
              }
            : skipToken,
      }),
    () => client,
  );

  const conditionalInf = useInfiniteQuery(
    () =>
      infiniteQueryOptions({
        queryKey: ["cond-inf-skip", maybeId()] as const,
        queryFn:
          maybeId() !== undefined
            ? async ({ signal: s, pageParam }) => {
                assertType<Equal<typeof s, AbortSignal>>();
                assertType<Equal<typeof pageParam, number>>();
                return { items: [pageParam], next: undefined };
              }
            : skipToken,
        initialPageParam: 0,
        getNextPageParam: (last) => last.next,
      }),
    () => client,
  );

  try {
    expect(directResult).toEqual({ id: 7, title: "fetched" });
    expect(await fetchPromise).toEqual({ id: 7, title: "fetched" });
    expect(await infPromise).toEqual({
      pages: [{ items: [0], next: 1 }],
      pageParams: [0],
    });
    expect(conditionalQuery.isEnabled()).toBe(false);
    expect(conditionalInf.isEnabled()).toBe(false);

    maybeId.set(9);
    await sleep(20);
    expect(conditionalQuery()).toEqual({ id: 9, title: "enabled" });
    expect(conditionalInf()?.pages).toEqual([{ items: [0], next: undefined }]);
  } finally {
    client.clear();
  }
});

test("useQuery distributive union overload infers union data/error types and switches reactively at runtime", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const cond = signal(true);
  const mode = (): "a" | "b" | "c" | "d" => "a";

  const optsA = queryOptions({
    queryKey: ["union-a"] as const,
    queryFn: async ({ signal: s }) => {
      assertType<Equal<typeof s, AbortSignal>>();
      return { kind: "a" as const, value: 1 };
    },
  });

  const optsB = queryOptions({
    queryKey: ["union-b"] as const,
    queryFn: async () => ({ raw: "hello" }),
    select: (data) => ({ kind: "b" as const, length: data.raw.length }),
  });

  const optsC = queryOptions({
    queryKey: ["union-c"] as const,
    queryFn: cond() ? async () => ({ kind: "c" as const, ok: true }) : skipToken,
    placeholderData: keepPreviousData,
  });

  const optsDefined = queryOptions({
    queryKey: ["union-d"] as const,
    queryFn: async () => ({ kind: "d" as const, count: 42 }),
    initialData: { kind: "d" as const, count: 0 },
  });

  const optsCustomErr = queryOptions<number, CustomError>({
    queryKey: ["union-err"],
    queryFn: async () => 123,
  });

  type A = { kind: "a"; value: number };
  type B = { kind: "b"; length: number };
  type C = { kind: "c"; ok: boolean };
  type D = { kind: "d"; count: number };

  // 1. Two-branch union with select on branch B (and createQuery alias).
  const uAB = useQuery(() => (cond() ? optsA : optsB), () => client);
  assertType<Equal<typeof uAB, UseQueryResult<A | B, Error>>>();
  assertType<Equal<ReturnType<typeof uAB>, A | B | undefined>>();
  assertType<Equal<ReturnType<typeof uAB.error>, Error | null>>();

  const cAB = createQuery(() => (cond() ? optsA : optsB), () => client);
  assertType<Equal<typeof cAB, UseQueryResult<A | B, Error>>>();

  // 2. Select branch paired with inline skipToken literal distributes properly.
  const idleCond = signal(false);
  const uSelectOrSkip = useQuery(
    () => (idleCond() ? optsB : { queryKey: ["union-idle"] as const, queryFn: skipToken }),
    () => client,
  );
  assertType<Equal<ReturnType<typeof uSelectOrSkip>, B | undefined>>();
  assertType<Equal<ReturnType<typeof uSelectOrSkip.error>, Error | null>>();

  // 3. Four-branch union mixing UnusedSkipTokenOptions, skipToken conditional, and DefinedInitialData.
  const uFour = useQuery(
    () => {
      const m = mode();
      if (m === "a") return optsA;
      if (m === "b") return optsB;
      if (m === "c") return optsC;
      return optsDefined;
    },
    () => client,
  );
  assertType<Equal<ReturnType<typeof uFour>, A | B | C | D | undefined>>();

  // 4. Custom error type unions cleanly.
  const uErr = useQuery(() => (cond() ? optsA : optsCustomErr), () => client);
  assertType<Equal<ReturnType<typeof uErr>, A | number | undefined>>();
  assertType<Equal<ReturnType<typeof uErr.error>, Error | CustomError | null>>();

  // 5. Inline union branch preserves contextual AbortSignal and keepPreviousData.
  const uInline = useQuery(
    () =>
      cond()
        ? optsA
        : {
            queryKey: ["union-inline"] as const,
            queryFn: async ({ signal: s }) => {
              assertType<Equal<typeof s, AbortSignal>>();
              return { kind: "inline" as const, aborted: s.aborted };
            },
            placeholderData: keepPreviousData,
          },
    () => client,
  );
  assertType<
    Equal<ReturnType<typeof uInline>, A | { kind: "inline"; aborted: boolean } | undefined>
  >();

  // 6. Tagged queryKey + inline skipToken branch recovers tagged data type.
  const uTaggedSkip = useQuery(
    () => (cond() ? optsB : { queryKey: optsA.queryKey, queryFn: skipToken }),
    () => client,
  );
  assertType<Equal<ReturnType<typeof uTaggedSkip>, A | B | undefined>>();

  // 7. Backward compatibility: single DefinedInitialData, generic passthrough, and explicit generic error.
  const singleDefined = useQuery(() => optsDefined, () => client);
  assertType<Equal<typeof singleDefined, DefinedUseQueryResult<D, Error>>>();
  assertType<Equal<ReturnType<typeof singleDefined>, D>>();

  function wrap<T>(opts: UseQueryOptions<T>): UseQueryResult<T> {
    return useQuery(opts, () => client);
  }
  void wrap;

  // @ts-expect-error explicit generic still rejects incompatible queryFn return types
  useQuery<Post>(() => ({ queryKey: ["bad-post"], queryFn: async () => "wrong" }), () => client);

  const seen: Array<A | B | undefined> = [];
  effect(() => {
    seen.push(uAB());
  });

  try {
    expect(uSelectOrSkip.isEnabled()).toBe(false);
    await sleep(20);
    expect(uAB()).toEqual({ kind: "a", value: 1 });

    cond.set(false);
    await sleep(20);
    expect(uAB()).toEqual({ kind: "b", length: 5 });
    expect(seen).toContainEqual({ kind: "a", value: 1 });
    expect(seen).toContainEqual({ kind: "b", length: 5 });

    idleCond.set(true);
    await sleep(20);
    expect(uSelectOrSkip.isEnabled()).toBe(true);
    expect(uSelectOrSkip()).toEqual({ kind: "b", length: 5 });
  } finally {
    client.clear();
  }
});
