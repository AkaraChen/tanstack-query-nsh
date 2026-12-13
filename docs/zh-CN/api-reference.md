[← 返回 README](../../README.zh-CN.md) · [实战指南](./cookbook/README.md) · [架构与特性对照](./architecture-and-parity.md) · **API 参考** · [English](../api-reference.md)

# API 参考

`tanstack-query-nsh` 的所有运行时导出在函数式选项输入（`() => options`、可选 `() => queryClient`）上与 `@tanstack/solid-query` v5 保持一致，并返回 `nsh` 原生可调用 `Accessor`。

## 导出符号一览

| 导出符号 | 说明 |
| --- | --- |
| `QueryClientProvider`, `QueryClientContext`, `useQueryClient` | 在组件树中提供并获取响应式 `QueryClient`。 |
| `IsRestoringProvider`, `useIsRestoring` | 在持久化缓存恢复期间暂停自动请求与订阅更新。 |
| `createBaseQuery` / `useBaseQuery` | 驱动 `useQuery` 与 `useInfiniteQuery` 的底层 Observer 核心。 |
| `useQuery` / `createQuery` | 返回可调用 `Accessor` `q()`（`TData \| undefined` 或收窄后的 `TData`），附带惰性 `()` 状态方法（`q.isPending()`、`q.isPlaceholderData()`、`q.error()` 等）与 `q.refetch`。 |
| `useInfiniteQuery` / `createInfiniteQuery` | 无限分页查询 Hook，共享 `createBaseQuery`，提供 `hasNextPage()`、`isFetchingNextPage()`、`fetchNextPage`、`fetchPreviousPage` 等。 |
| `useMutation` / `createMutation` | 返回可调用 `Accessor` `m()`，附带惰性状态访问器（`m.isPending()`、`m.variables()`、`m.error()` 等）及已绑定上下文的 `mutate`、`mutateAsync`、`reset`。 |
| `useQueries` / `createQueries` | 返回 `Accessor<TCombinedResult>`，支持异构查询元组、逐槽位信号隔离与带 `replaceEqualDeep` 结构共享的 `combine`。 |
| `useIsFetching` / `createIsFetching` | 响应式 `Accessor<number>`，统计匹配筛选条件且正在请求中的查询数量。 |
| `useIsMutating` / `createIsMutating` | 响应式 `Accessor<number>`，统计匹配筛选条件且处于 pending 状态的变更数量。 |
| `useMutationState` / `createMutationState` | 响应式 `Accessor<TResult[]>`，按筛选条件投影 `MutationCache` 中的变更记录。 |
| `queryOptions`, `infiniteQueryOptions`, `mutationOptions` | 类型安全的选项构造辅助函数，完整保留 `DataTag` 缓存键值推导。 |
| `installQueryRuntime` | 幂等配置 `@tanstack/query-core` 的 `nsh` 运行时管理器（`batch`、`lifecycle()`、`network()`、`setIsServer(() => false)`），随库导入自动执行。 |
| `* from "@tanstack/query-core"` | 标准核心导出（`QueryClient`、`QueryCache`、`MutationCache`、`keepPreviousData`、`skipToken`、`notifyManager`、`focusManager`、`onlineManager` 等）。 |

## 常用导入速查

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

## 核心 TypeScript 类型

- `UseQueryResult<TData, TError>` / `DefinedUseQueryResult<TData, TError>`
- `UseInfiniteQueryResult<TData, TError>` / `DefinedUseInfiniteQueryResult<TData, TError>`
- `UseMutationResult<TData, TError, TVariables, TOnMutateResult>`
- `UseQueryOptions`, `UseInfiniteQueryOptions`, `UseMutationOptions`
- `QueriesOptions`, `QueriesResults`, `UseQueriesOptions`, `Accessor`

---

[← 架构与特性对照](./architecture-and-parity.md) · [返回 README →](../../README.zh-CN.md)
