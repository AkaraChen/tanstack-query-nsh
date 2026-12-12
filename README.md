# tanstack-query-nsh

Fine-grained [`@tanstack/query-core`](https://tanstack.com/query) v5 bindings for [Native Shell (`nsh`)](https://nsh.dev), aligned with [`@tanstack/solid-query`](https://tanstack.com/query/latest/docs/framework/solid/overview) v5 options and hooks with explicit `nsh`-native adaptations.

## Core Rules for `nsh`

In `nsh`, a component body runs **once** on mount, so branch inside `<If when={...} else={...}>` or tracked JSX `{...}` expressions—never with an early `if (...) return`.

Signal reads are `()` function calls (`post()`, `post.isPending()`, `id()`), and signal writes are `.set(next)` or `.update((prev) => next)`—never pass a value argument to a signal to write it.

## Installation

> **Unpublished (`"private": true`)**: `tanstack-query-nsh` has **not yet been published to the npm registry** (`package.json` carries `"private": true` and `https://registry.npmjs.org/tanstack-query-nsh` returns `404` pending release review). Do not run `bun add tanstack-query-nsh` against npm yet.

### Option 1: Git Submodule (recommended for monorepos / pinned commit)

```sh
git submodule add https://github.com/AkaraChen/tanstack-query-nsh.git packages/tanstack-query-nsh
git -C packages/tanstack-query-nsh checkout <commit-sha>
bun --cwd packages/tanstack-query-nsh install --frozen-lockfile
bun --cwd packages/tanstack-query-nsh run build
```

Then add `"tanstack-query-nsh": "workspace:*"` (or `"file:./packages/tanstack-query-nsh"`) alongside `"@tanstack/query-core": "^5.0.0"` in your app's `package.json` and run `bun install`.

### Option 2: Direct GitHub Dependency with Bun

```sh
bun add github:AkaraChen/tanstack-query-nsh#<commit-sha> @tanstack/query-core
bun --cwd node_modules/tanstack-query-nsh run build
```

> **Note**: `dist/` is generated from TypeScript source (`bun run build`) and not committed to Git. Also do not install the unrelated `nsh` package from npm; Native Shell's `nsh` module is resolved via `.nsh/types` and the `nsh` runtime (`tanstack-query-nsh` declares `"nsh": ">=0.8.0"` in `peerDependenciesMeta` as `optional: true`).

## Quick Start (`<ErrorBoundary>` + `<If>`)

Calling a query (`post()`) reads its lazy `"data"` signal and returns `TData | undefined`. Passing `post()` directly to `nsh`'s compiler-global `<If when={post()} else={...}>` switches cleanly from the loading skeleton to the narrowed `data: () => TData` render callback when data arrives:

```tsx
import { ErrorBoundary, mount, signal, Text, View } from "nsh";
import {
  QueryClient,
  QueryClientProvider,
  queryOptions,
  useQuery,
} from "tanstack-query-nsh";

interface Post {
  id: number;
  title: string;
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
    },
  },
});

const postOptions = (id: number) =>
  queryOptions({
    queryKey: ["post", id] as const,
    queryFn: async (): Promise<Post> => {
      const res = await fetch(`https://example.com/posts/${id}`);
      return (await res.json()) as Post;
    },
    throwOnError: true,
  });

function PostView(props: { id: () => number }) {
  const post = useQuery(() => postOptions(props.id()));

  return (
    <If when={post()} else={<Text>Loading post...</Text>}>
      {(data) => (
        <View>
          <Text>
            Post #{data().id}: {data().title}
          </Text>
          <If when={post.isFetching()}>
            <Text>Updating...</Text>
          </If>
        </View>
      )}
    </If>
  );
}

export default function App() {
  const id = signal(1);

  return (
    <QueryClientProvider client={queryClient}>
      <View>
        <ErrorBoundary
          fallback={(err, reset) => (
            <Text onPress={reset}>
              Error: {err instanceof Error ? err.message : String(err)} (tap to retry)
            </Text>
          )}
        >
          <PostView id={id} />
        </ErrorBoundary>
        <Text onPress={() => id.update((n) => n + 1)}>Next post</Text>
      </View>
    </QueryClientProvider>
  );
}

mount(App);
```

### Falsy Values (`0`, `""`, `false`, `null`)

`<If when={query()}>` gates on JavaScript truthiness, so if a query can validly resolve to `0`, `""`, `false`, or `null`, check `when={query.isSuccess()}` and read `query()` inside the child expression instead:

```tsx
function UnreadBadge() {
  const unreadCount = useQuery(() => ({
    queryKey: ["unread-count"] as const,
    queryFn: async (): Promise<number> => 0,
  }));

  return (
    <If when={unreadCount.isSuccess()} else={<Text>Loading unread...</Text>}>
      <Text>Unread: {String(unreadCount())}</Text>
    </If>
  );
}
```

## Lists (`<If>` + `<Each>`)

Pair `<If>` with `nsh`'s built-in compiler global `<Each of={...}>` (or `<List each={...}>` for virtualized native scrolling lists):

```tsx
interface PostSummary {
  id: number;
  title: string;
}

function PostList() {
  const posts = useQuery(() => ({
    queryKey: ["posts"] as const,
    queryFn: async (): Promise<PostSummary[]> => [
      { id: 1, title: "Alpha" },
      { id: 2, title: "Beta" },
    ],
  }));

  return (
    <If when={posts()} else={<Text>Loading list...</Text>}>
      {(items) => (
        <View>
          <Each of={items()}>
            {(item) => <Text>{item().title}</Text>}
          </Each>
        </View>
      )}
    </If>
  );
}
```

## Mutations & Safe Destructuring

Because every field on a result is a bound lazy `Accessor` function (`() => T`), destructuring keeps full fine-grained reactivity without `Proxy` pitfalls:

```tsx
function RenamePostButton(props: { id: () => number }) {
  const queryClient = useQueryClient();
  const { mutate, isPending } = useMutation(() => ({
    mutationFn: async (title: string) => ({ id: props.id(), title }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["post", props.id()] }),
  }));

  return (
    <Text onPress={() => mutate("Renamed")}>
      {isPending() ? "Saving..." : "Rename post"}
    </Text>
  );
}
```

> All examples above are mounted and verified in [`test/docs-readme.test.tsx`](./test/docs-readme.test.tsx) (`bun run test`).

## Upstream `@tanstack/solid-query` v5 vs `tanstack-query-nsh` Differences

`tanstack-query-nsh` aligns with `@tanstack/solid-query` v5's reactive thunk inputs (`() => options`, optional `() => queryClient`), hook names (`use*` and `create*` aliases), option factories (`queryOptions`, `infiniteQueryOptions`, `mutationOptions`), cache hooks (`useIsFetching`, `useIsMutating`, `useMutationState`), `QueryClientProvider` / `IsRestoringProvider`, and `@tanstack/query-core` re-exports—with the following explicit differences required by `nsh` 0.8.0:

| Surface | Upstream `@tanstack/solid-query` v5 | `tanstack-query-nsh` (`nsh` 0.8.0) | Status & Reason |
| --- | --- | --- | --- |
| Conditional rendering | `<Show>` (from `solid-js`) | `<If when={...} else={...}>{(val) => ...}</If>` | **Present** (`nsh` compiler global in `globals.d.ts`, narrows `val` to `() => NonNullable<T>`); `<Show>` is **absent** |
| List rendering | `<For>` / `<Index>` (from `solid-js`) | `<Each of={...}>` (global) or `<List each={...}>` (from `"nsh"`) | **Present** (`Each` compiler global; `<List>` native virtualized list exported by `"nsh"`) |
| Error boundaries | `<ErrorBoundary>` + `throwOnError` | `<ErrorBoundary fallback={(err, reset) => ...}>` + `throwOnError` | **Present** (exported by `"nsh"`, catches errors thrown synchronously inside effects) |
| Query result access | `createStore` `Proxy` getters (`q.data`, `q.isPending`) | Callable `Accessor` `q()` / `q.data()`, `q.isPending()`, `q.error()`, ... | **Intentional divergence**: `nsh` has no `solid-js/store` (`obj.prop` is static in `nsh`); matches `nsh`'s native `resource()`, allows reactive destructuring `const { data, isPending } = q`, and allocates signals lazily per called method with `observer.trackProp` |
| `useQueries` return | Reactive `Array` `Proxy` (`queries[0].data`) or combined object | `Accessor<TCombinedResult>` (`queries()[0]()`, `queries()[0].isPending()`, `combined().sum`) | **Intentional divergence**: no whole-array `Proxy`; each slot retains stable function identity and per-slot signal isolation |
| `<Suspense>` & `suspense` option | Solid `<Suspense>` + deprecated `suspense?: boolean` | Not supported; use `<If when={q()} else={<Skeleton />}>` | **Absent in `nsh` 0.8.0**: zero declarations of `Suspense` in `.nsh/types`; use `<If>` for loading states and `<ErrorBoundary>` for errors |
| `<Switch>` / `<Match>` | `<Switch><Match when={...}>` (from `solid-js`) | Not supported; nest `<If>` / conditional JSX expressions | **Absent in `nsh` 0.8.0**: zero declarations of `Switch`/`Match` in `.nsh/types` |
| `reconcile` option | Solid store `reconcile` string/fn option | Native `@tanstack/query-core` `structuralSharing` | **Absent in `nsh` 0.8.0**: no `solid-js/store`; `query-core`'s structural sharing preserves references while per-signal `Object.is` skips unchanged field updates |
| `deferStream` option | Solid SSR streaming flush control | Not applicable (omitted) | **Absent in `nsh`**: `nsh` targets client Web and LLRT native runtimes |
| Native LLRT runtime | Standard browser `typeof window` check | `installQueryRuntime()` sets `setIsServer(() => false)`, `batch`, `lifecycle()`, `network()` | **Adapted for `nsh`**: keeps `staleTime` / `gcTime` / focus / online active when `typeof window === "undefined"` |

## API Overview

| Export | Description |
| --- | --- |
| `QueryClientProvider`, `QueryClientContext`, `useQueryClient` | Provides and mounts a `QueryClient` across the component tree. |
| `IsRestoringProvider`, `useIsRestoring` | Defers query fetches/subscriptions while persisted cache restoration is active. |
| `createBaseQuery` (`useBaseQuery`) | Shared observer core powering `useQuery` and `useInfiniteQuery`. |
| `useQuery` / `createQuery` | Callable `Accessor` `q()` (`TData \| undefined` or narrowed `TData`) with lazy `()` field accessors (`q.isPending()`, `q.error()`, ...) and `q.refetch`. |
| `useInfiniteQuery` / `createInfiniteQuery` | Infinite pagination query sharing `createBaseQuery` with `hasNextPage()`, `isFetchingNextPage()`, `fetchNextPage`, etc. |
| `useMutation` / `createMutation` | Callable `Accessor` `m()` with lazy status accessors (`m.isPending()`, `m.variables()`, `m.error()`, ...) plus `mutate`, `mutateAsync`, `reset`. |
| `useQueries` / `createQueries` | Returns `Accessor<TCombinedResult>` supporting heterogeneous query tuples, per-slot signal isolation, and `combine`. |
| `useIsFetching` / `createIsFetching` | Reactive `Accessor<number>` of currently fetching queries matching filters. |
| `useIsMutating` / `createIsMutating` | Reactive `Accessor<number>` of currently pending mutations matching filters. |
| `useMutationState` / `createMutationState` | Reactive `Accessor<TResult[]>` projecting `MutationCache` entries. |
| `queryOptions`, `infiniteQueryOptions`, `mutationOptions` | Type-safe option factories preserving `DataTag` key inference. |
| `installQueryRuntime` | Idempotently configures `@tanstack/query-core` managers for `nsh` (called automatically on import). |
| `* from "@tanstack/query-core"` | Standard core exports (`QueryClient`, `QueryCache`, `MutationCache`, `keepPreviousData`, `skipToken`, etc.). |

## Development

```sh
bun install
bun run build
bun run typecheck
bun run test
```

## License

[MIT](./LICENSE)
