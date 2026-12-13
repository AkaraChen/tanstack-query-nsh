[← 返回 README](../../../README.zh-CN.md) · **实战指南（Cookbook）** · [架构与特性对照](../architecture-and-parity.md) · [API 参考](../api-reference.md) · [English](../../cookbook/README.md)

# 真实场景 `nsh` 实战指南（Cookbook）

以下 7 个专题全部遵循 Native Shell（`nsh`）0.8.0 原生编程范式，并已在 [`test/docs-readme.test.tsx`](../../../test/docs-readme.test.tsx) 中真实挂载验证。

## 示例目录

| # | 实战专题 | 核心 API | 解决的问题 |
| --- | --- | --- | --- |
| 01 | [共享 `queryOptions` 与零重复请求去重](./01-shared-query-options.md) | `queryOptions`, `useQuery`, `useQueryClient`, `DataTag` | 消除兄弟组件重复请求，保留缓存键值类型推导 |
| 02 | [无闪烁筛选 / Tab / 搜索切换](./02-flicker-free-filtering.md) | `keepPreviousData`, `isPlaceholderData()`, `AbortSignal` | 切换查询键值时保留旧列表防闪烁并自动取消过期请求 |
| 03 | [即时乐观更新与失败自动回滚](./03-optimistic-mutations.md) | `useMutation`, `cancelQueries`, `setQueryData`, `invalidateQueries` | 解构后仍保持细粒度响应式，支持即时 UI 更新与异常自动回滚 |
| 04 | [告别嵌套 `effect` 瀑布流的依赖查询](./04-dependent-queries.md) | `skipToken`, `useQuery` | 保持严格非空类型收窄，上游数据就绪后自动触发下游查询 |
| 05 | [分页与无限滚动列表](./05-infinite-feeds.md) | `infiniteQueryOptions`, `useInfiniteQuery`, `<List>` | 驱动 `nsh` 原生虚拟列表的下拉刷新、触底加载与页脚状态 |
| 06 | [并行聚合仪表盘与全局同步指示器](./06-parallel-queries-and-sync-bar.md) | `useQueries` (`combine`), `useIsFetching`, `useMutationState` | 异构查询并行聚合（含结构共享）与全局同步状态感知 |
| 07 | [声明式错误恢复与假值数据（`0`）](./07-error-boundaries-and-falsy-data.md) | `<ErrorBoundary>`, `throwOnError`, `query.isSuccess()` | 结合 `reset()` 恢复异常，避免 `0`、`""`、`false`、`null` 误退回骨架屏 |

## `nsh` 三条核心规则回顾

1. **组件函数体仅在挂载时运行一次。** 切勿使用命令式早退分支 `if (...) return`，请统一在 JSX 中用 `<If when={...} else={...}>`、`<Each of={...}>` 与 `<List each={...}>` 进行响应式渲染。
2. **信号读用 `()`，写用 `.set()` / `.update()`。** 调用 `post()`、`post.isPending()`、`id()` 读取当前值；调用 `id.set(2)` 或 `id.update((n) => n + 1)` 修改本地信号。
3. **合法假值响应用 `query.isSuccess()` 守卫。** `<If when={query()}>` 基于真值判断，接口可能返回 `0`、`""`、`false` 或 `null` 时，请使用 `<If when={query.isSuccess()}>`。

---

[← 返回 README](../../../README.zh-CN.md) · [下一篇：示例 01 — 共享 `queryOptions` →](./01-shared-query-options.md)
