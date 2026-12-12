import { Text, View } from "nsh";
import { expect, test } from "nsh/test";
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

test("TypeScript Option B inference, <If> NonNullable narrowing, DataTag, and heterogeneous useQueries", () => {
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

  function TypecheckComponent() {
    const q = useQuery<Post, CustomError>(
      () => ({
        queryKey: ["post-typed"],
        queryFn: async () => ({ id: 1, title: "ok" }),
      }),
      () => client,
    );

    const rawDirect = q();
    const rawAlias = q.data();
    assertType<Equal<typeof rawDirect, Post | undefined>>();
    assertType<Equal<typeof rawAlias, Post | undefined>>();
    // @ts-expect-error unguarded q() is Post | undefined, not Post
    const bad: Post = q();
    void bad;

    const dq = useQuery(() => definedPostOpts, () => client);
    const dqVal = dq();
    const dqAlias = dq.data();
    assertType<Equal<typeof dqVal, Post>>();
    assertType<Equal<typeof dqAlias, Post>>();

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
    const infVal = inf();
    assertType<
      Equal<
        typeof infVal,
        InfiniteData<{ items: string[]; next?: number }, unknown> | undefined
      >
    >();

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
    const definedInfVal = definedInf();
    assertType<
      Equal<typeof definedInfVal, InfiniteData<{ items: string[] }, unknown>>
    >();

    const mutOpts = mutationOptions({
      mutationKey: ["save"] as const,
      mutationFn: async (input: { name: string }): Promise<{ ok: boolean }> => ({
        ok: input.name.length > 0,
      }),
    });
    const mut = useMutation(() => mutOpts, () => client);
    const mutVal = mut();
    const mutVars = mut.variables();
    assertType<Equal<typeof mutVal, { ok: boolean } | undefined>>();
    assertType<Equal<typeof mutVars, { name: string } | undefined>>();

    const countOpts = queryOptions({
      queryKey: ["count"] as const,
      queryFn: async (): Promise<number> => 42,
    });
    const pair = useQueries(
      () => ({
        queries: [postOpts, countOpts] as const,
      }),
      () => client,
    );
    const [qPost, qCount] = pair();
    const pVal = qPost();
    const cVal = qCount();
    assertType<Equal<typeof pVal, Post | undefined>>();
    assertType<Equal<typeof cVal, number | undefined>>();

    const mutStates = useMutationState(
      () => ({
        filters: { mutationKey: mutOpts.mutationKey, status: "pending" },
      }),
      () => client,
    );
    expect(Array.isArray(mutStates())).toBe(true);

    return (
      <View>
        <If when={q()} else={<Text>Loading</Text>}>
          {(data) => {
            const resolved = data();
            assertType<Equal<typeof resolved, Post>>();
            return <Text>{resolved.title}</Text>;
          }}
        </If>
        <If when={inf()}>
          {(pages) => {
            const p = pages();
            assertType<
              Equal<
                typeof p,
                InfiniteData<{ items: string[]; next?: number }, unknown>
              >
            >();
            return <Text>{String(p.pages.length)}</Text>;
          }}
        </If>
        <If when={mut()}>
          {(res) => {
            const r = res();
            assertType<Equal<typeof r, { ok: boolean }>>();
            return <Text>{String(r.ok)}</Text>;
          }}
        </If>
      </View>
    );
  }

  void TypecheckComponent;
  expect(typeof postOpts.queryFn).toBe("function");
  client.clear();
});
