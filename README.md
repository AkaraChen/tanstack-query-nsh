# tanstack-query-nsh

Fine-grained [`@tanstack/query-core`](https://tanstack.com/query) v5 bindings for [Native Shell (`nsh`)](https://nsh.dev), aligned with [`@tanstack/solid-query`](https://tanstack.com/query/latest/docs/framework/solid/overview) v5.

## Features

- **Strict `@tanstack/solid-query` v5 parity**:
  - Reactive accessor options `() => QueryOptions` and optional `() => QueryClient` second parameter.
  - Full `use*` and `create*` hook naming: `useQuery` / `createQuery`, `useInfiniteQuery` / `createInfiniteQuery`, `useMutation` / `createMutation`, `useQueries` / `createQueries`, `useIsFetching` / `createIsFetching`, `useIsMutating` / `createIsMutating`, `useMutationState` / `createMutationState`.
  - Option builders with `DataTag` inference: `queryOptions`, `infiniteQueryOptions`, `mutationOptions`.
  - Context and lifecycle primitives: `QueryClientProvider`, `QueryClientContext`, `useQueryClient`, `IsRestoringProvider`, `useIsRestoring`, and full `@tanstack/query-core` re-exports (`QueryClient`, `QueryCache`, `MutationCache`, `keepPreviousData`, `skipToken`, etc.).
- **Fine-grained lazy property signals + TypeScript narrowing**:
  - Results are returned as reactive `Proxy` objects (`query.data`, `query.isPending`, `query.isSuccess`, `query.error`, ...), preserving full TypeScript discriminated-union narrowing (`if (query.isSuccess) { query.data }`) and working natively inside `nsh` JSX bindings, `computed`, and `effect`.
  - Each property allocates a signal lazily on first read and registers with `observer.trackProp`, so background `isFetching` transitions with unchanged `data` trigger **zero** spurious re-runs for `data`-only readers (even when another effect reads `isFetching` on the same query).
- **`nsh` Web + LLRT native runtime bridge**:
  - Automatically forces `environmentManager.setIsServer(() => false)` so timers (`staleTime`, `refetchInterval`, `gcTime`) remain active in windowless LLRT native runtimes (`typeof window === "undefined"`).
  - Bridges `notifyManager.setBatchNotifyFunction(batch)`, `focusManager` (bound to `nsh` `lifecycle()`), and `onlineManager` (bound to `nsh` `network().online`).
  - Integrates `throwOnError` with `nsh`'s `<ErrorBoundary>`.

## Installation

Install `tanstack-query-nsh` alongside `@tanstack/query-core` in your `nsh` TSX project (`nsh` itself is provided at runtime by the `nsh` CLI/engine):

```sh
bun add tanstack-query-nsh @tanstack/query-core
```

> **Note**: Do not install the unrelated `nsh` package from npm; Native Shell's `nsh` module is supplied by the `nsh` runtime and `.nsh/types`. `tanstack-query-nsh` declares `"nsh": ">=0.8.0"` as an optional peer dependency so package managers will not pull the unrelated npm package.

## Quick Start

```tsx
import { ErrorBoundary, mount, signal, Text, View } from "nsh";
import {
  QueryClient,
  QueryClientProvider,
  queryOptions,
  useQuery,
} from "tanstack-query-nsh";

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
    queryFn: async () => {
      const res = await fetch(`https://example.com/posts/${id}`);
      return (await res.json()) as { id: number; title: string };
    },
  });

function PostView(props: { id: () => number }) {
  const postQuery = useQuery(() => postOptions(props.id()));

  if (postQuery.isPending) return <Text>Loading...</Text>;
  if (postQuery.isError) return <Text>Error: {postQuery.error.message}</Text>;

  return <Text>{postQuery.data.title}</Text>;
}

export default function App() {
  const id = signal(1);
  return (
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary fallback={(err) => <Text>{String(err)}</Text>}>
        <View>
          <PostView id={id} />
          <Text onPress={() => id.update((n) => n + 1)}>Next post</Text>
        </View>
      </ErrorBoundary>
    </QueryClientProvider>
  );
}

mount(App);
```

## API Overview

| Export | Description |
| --- | --- |
| `QueryClientProvider`, `QueryClientContext`, `useQueryClient` | Provides and mounts a `QueryClient` across the component tree. |
| `IsRestoringProvider`, `useIsRestoring` | Defers query fetches/subscriptions while persisted cache restoration is active. |
| `createBaseQuery` (`useBaseQuery`) | Shared observer core powering `useQuery` and `useInfiniteQuery`. |
| `useQuery` / `createQuery` | Reactive query subscription returning narrowed `UseQueryResult<TData, TError>`. |
| `useInfiniteQuery` / `createInfiniteQuery` | Infinite pagination query subscription sharing `createBaseQuery`. |
| `useMutation` / `createMutation` | Imperative mutation hook returning narrowed `UseMutationResult`. |
| `useQueries` / `createQueries` | Variable/heterogeneous query arrays with per-slot signal stability and `combine`. |
| `useIsFetching` / `createIsFetching` | Reactive count of currently fetching queries matching filters. |
| `useIsMutating` / `createIsMutating` | Reactive count of currently pending mutations matching filters. |
| `useMutationState` / `createMutationState` | Reactive projection over `MutationCache` entries. |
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
