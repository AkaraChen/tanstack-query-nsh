[← README](../README.md) · [Cookbook](./cookbook/README.md) · [Architecture & Parity](./architecture-and-parity.md) · **API Reference** · [简体中文](./zh-CN/api-reference.md)

# API Reference

Every runtime export from `tanstack-query-nsh` mirrors `@tanstack/solid-query` v5's reactive thunk inputs (`() => options`, optional `() => queryClient`) while returning native `nsh` callable `Accessor`s.

## Exports

| Export | Description |
| --- | --- |
| `QueryClientProvider`, `QueryClientContext`, `useQueryClient` | Provides and resolves a reactive `QueryClient` across the component tree. |
| `IsRestoringProvider`, `useIsRestoring` | Defers query fetches and subscriptions while persisted cache restoration is active. |
| `createBaseQuery` / `useBaseQuery` | Shared observer core powering `useQuery` and `useInfiniteQuery`. |
| `useQuery` / `createQuery` | Callable `Accessor` `q()` (`TData \| undefined` or narrowed `TData`) with lazy `()` field accessors (`q.isPending()`, `q.isPlaceholderData()`, `q.error()`, ...) and `q.refetch`. |
| `useInfiniteQuery` / `createInfiniteQuery` | Infinite pagination query sharing `createBaseQuery` with `hasNextPage()`, `isFetchingNextPage()`, `fetchNextPage`, `fetchPreviousPage`, etc. |
| `useMutation` / `createMutation` | Callable `Accessor` `m()` with lazy status accessors (`m.isPending()`, `m.variables()`, `m.error()`, ...) plus bound `mutate`, `mutateAsync`, and `reset`. |
| `useQueries` / `createQueries` | Returns `Accessor<TCombinedResult>` supporting heterogeneous query tuples, per-slot signal isolation, and `combine` with `replaceEqualDeep` structural sharing. |
| `useIsFetching` / `createIsFetching` | Reactive `Accessor<number>` of currently fetching queries matching optional filters. |
| `useIsMutating` / `createIsMutating` | Reactive `Accessor<number>` of currently pending mutations matching optional filters. |
| `useMutationState` / `createMutationState` | Reactive `Accessor<TResult[]>` projecting `MutationCache` entries matching filters. |
| `queryOptions`, `infiniteQueryOptions`, `mutationOptions` | Type-safe option factories preserving `DataTag` key inference. |
| `installQueryRuntime` | Idempotently configures `@tanstack/query-core` managers for `nsh` (`batch`, `lifecycle()`, `network()`, `setIsServer(() => false)`); called automatically on import. |
| `* from "@tanstack/query-core"` | Standard core exports (`QueryClient`, `QueryCache`, `MutationCache`, `keepPreviousData`, `skipToken`, `notifyManager`, `focusManager`, `onlineManager`, etc.). |

## Quick Import & Type Pattern

```tsx
import {
  QueryClient,
  QueryClientProvider,
  infiniteQueryOptions,
  keepPreviousData,
  mutationOptions,
  queryOptions,
  skipToken,
  useInfiniteQuery,
  useIsFetching,
  useMutation,
  useMutationState,
  useQueries,
  useQuery,
  useQueryClient,
} from "tanstack-query-nsh";
```

## Key TypeScript Types

- `UseQueryResult<TData, TError>` / `DefinedUseQueryResult<TData, TError>`
- `UseInfiniteQueryResult<TData, TError>` / `DefinedUseInfiniteQueryResult<TData, TError>`
- `UseMutationResult<TData, TError, TVariables, TOnMutateResult>`
- `UseQueryOptions`, `UseInfiniteQueryOptions`, `UseMutationOptions`
- `QueriesOptions`, `QueriesResults`, `UseQueriesOptions`, `Accessor`

---

[← Architecture & Parity](./architecture-and-parity.md) · [Back to README →](../README.md)
