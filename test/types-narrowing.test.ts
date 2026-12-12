import {
  QueryClient,
  infiniteQueryOptions,
  mutationOptions,
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useMutationState,
  useQueries,
  useQuery,
} from "../src/index";
import type {
  InfiniteData,
  UseQueryOptions,
  UseQueryResult,
} from "../src/index";
import { expect, test } from "nsh/test";

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B
  ? 1
  : 2
  ? true
  : false;

function assertType<T extends true>(_?: T) {}

interface Post {
  id: number;
  title: string;
}

interface CustomError {
  code: number;
  message: string;
}

test("TypeScript discriminated-union narrowing, DataTag inference, and heterogeneous useQueries", () => {
  const client = new QueryClient();

  const postOpts = queryOptions({
    queryKey: ["post", 1] as const,
    queryFn: async (): Promise<Post> => ({ id: 1, title: "hello" }),
  });

  const definedPostOpts = queryOptions({
    queryKey: ["post-defined", 1] as const,
    queryFn: async (): Promise<Post> => ({ id: 1, title: "hello" }),
    initialData: { id: 0, title: "seed" },
  });

  const cachedPost = client.getQueryData(postOpts.queryKey);
  assertType<Equal<typeof cachedPost, Post | undefined>>();
  // @ts-expect-error setQueryData rejects mismatched payload types via DataTag
  client.setQueryData(postOpts.queryKey, { id: "wrong" });

  function typecheckScopes() {
    const q = useQuery<Post, CustomError>(
      () => ({
        queryKey: ["post-typed"],
        queryFn: async () => ({ id: 1, title: "ok" }),
      }),
      () => client,
    );

    assertType<Equal<typeof q.data, Post | undefined>>();

    if (q.isSuccess) {
      assertType<Equal<typeof q.data, Post>>();
      assertType<Equal<typeof q.error, null>>();
    }
    if (q.isError) {
      assertType<Equal<typeof q.error, CustomError>>();
    }
    if (q.isPending) {
      assertType<Equal<typeof q.data, undefined>>();
    }

    const dq = useQuery(() => definedPostOpts, () => client);
    assertType<Equal<typeof dq.data, Post>>();

    function wrap<T>(opts: UseQueryOptions<T>): UseQueryResult<T> {
      return useQuery(opts, () => client);
    }
    void wrap;

    const infOpts = infiniteQueryOptions({
      queryKey: ["feed"] as const,
      queryFn: async ({ pageParam }): Promise<{ items: string[]; next?: number }> => ({
        items: [`p-${pageParam}`],
      }),
      initialPageParam: 0,
      getNextPageParam: (last) => last.next,
    });
    const cachedInf = client.getQueryData(infOpts.queryKey);
    assertType<
      Equal<
        typeof cachedInf,
        InfiniteData<{ items: string[]; next?: number }, unknown> | undefined
      >
    >();

    const inf = useInfiniteQuery(() => infOpts, () => client);
    if (inf.isSuccess) {
      assertType<
        Equal<
          typeof inf.data,
          InfiniteData<{ items: string[]; next?: number }, unknown>
        >
      >();
    }

    const definedInf = useInfiniteQuery(
      () => ({
        queryKey: ["feed-defined"] as const,
        queryFn: async () => ({ items: ["a"] }),
        initialPageParam: 0,
        getNextPageParam: () => undefined,
        initialData: { pages: [{ items: ["seed"] }], pageParams: [0] },
      }),
      () => client,
    );
    assertType<
      Equal<typeof definedInf.data, InfiniteData<{ items: string[] }, unknown>>
    >();

    const mutOpts = mutationOptions({
      mutationKey: ["save"] as const,
      mutationFn: async (input: { name: string }): Promise<{ ok: boolean }> => ({
        ok: input.name.length > 0,
      }),
    });
    const mut = useMutation(() => mutOpts, () => client);
    if (mut.isSuccess) {
      assertType<Equal<typeof mut.data, { ok: boolean }>>();
      assertType<Equal<typeof mut.variables, { name: string }>>();
    }
    if (mut.isIdle) {
      assertType<Equal<typeof mut.data, undefined>>();
    }

    const countOpts = queryOptions({
      queryKey: ["count"] as const,
      queryFn: async (): Promise<number> => 42,
    });
    const [qPost, qCount] = useQueries(
      () => ({
        queries: [postOpts, countOpts] as const,
      }),
      () => client,
    );
    if (qPost.isSuccess && qCount.isSuccess) {
      assertType<Equal<typeof qPost.data, Post>>();
      assertType<Equal<typeof qCount.data, number>>();
    }

    const mutStates = useMutationState(
      () => ({
        filters: { mutationKey: mutOpts.mutationKey, status: "pending" },
      }),
      () => client,
    );
    expect(Array.isArray(mutStates())).toBe(true);
  }

  void typecheckScopes;
  expect(typeof postOpts.queryFn).toBe("function");
  client.clear();
});
