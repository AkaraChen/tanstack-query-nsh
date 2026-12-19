[← README](../README.md) / API Reference · **English** · [简体中文](./zh-CN/api-reference.md)

# API Reference

All exports from `tanstack-query-nsh` (ESM + TypeScript declarations):

| Export | Description |
| --- | --- |
| `QueryClientProvider`, `QueryClientContext`, `useQueryClient`, `useQueryClientAccessor` | Provides a `QueryClient \| Accessor<QueryClient>` across the tree. `useQueryClient()` returns the current `QueryClient`; `useQueryClientAccessor()` returns a reactive `Accessor<QueryClient>` that tracks client swaps without remounting descendants. |
| `IsRestoringProvider`, `useIsRestoring` | Defers query fetches/subscriptions while persisted cache restoration is active. |
| `createBaseQuery` / `useBaseQuery` | Shared observer core powering `useQuery` and `useInfiniteQuery`. |
| `useQuery` / `createQuery` | Callable `Accessor` `q()` (`TData \| undefined` or narrowed `TData`) with lazy `()` field accessors (`q.isPending()`, `q.isPlaceholderData()`, `q.error()`, ...) and `q.refetch`. |
| `useInfiniteQuery` / `createInfiniteQuery` | Infinite pagination query sharing `createBaseQuery` with `hasNextPage()`, `isFetchingNextPage()`, `fetchNextPage`, `fetchPreviousPage`, etc. |
| `useMutation` / `createMutation` | Callable `Accessor` `m()` with lazy status accessors (`m.isPending()`, `m.variables()`, `m.error()`, ...) plus bound `mutate`, `mutateAsync`, and `reset`. |
| `useQueries` / `createQueries` | Returns `Accessor<TCombinedResult>` supporting heterogeneous query tuples, per-slot signal isolation, and `combine` with external `nsh` signal tracking and structural sharing. |
| `useIsFetching` / `createIsFetching` | Reactive `Accessor<number>` of currently fetching queries matching filters. |
| `useIsMutating` / `createIsMutating` | Reactive `Accessor<number>` of currently pending mutations matching filters. |
| `useMutationState` / `createMutationState` | Reactive `Accessor<TResult[]>` projecting `MutationCache` entries matching filters. |
| `queryOptions`, `infiniteQueryOptions`, `mutationOptions` | Type-safe option factories preserving `DataTag` key inference. |
| `installQueryRuntime` | Idempotently configures `@tanstack/query-core` managers for `nsh` (sets `isServer: false` and `batch` on import; activates `lifecycle()` and `network()` watchers lazily via `focusManager` / `onlineManager` subscription refcounts). |
| `bindOnlineSource`, `bindFocusSource` | Pure LIFO-stackable `(source: Accessor<boolean>) => () => void` overrides for `onlineManager` and `focusManager`; calling the returned disposer restores the previous or default source. |
| `* from "@tanstack/query-core"` | Standard core exports (`QueryClient`, `QueryCache`, `MutationCache`, `keepPreviousData`, `skipToken`, etc.). |

---

[← Previous: Architecture & Parity](./architecture-and-parity.md) · [Back to README →](../README.md)
