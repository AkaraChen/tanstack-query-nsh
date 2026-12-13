[← README](../../README.zh-CN.md) / 架构设计与特性对照 · [English](../architecture-and-parity.md) · **简体中文**

# 架构设计与上游特性对照

## 为什么采用可调用 `Accessor` 而非 `Proxy`（细粒度性能设计）

在 `@tanstack/solid-query` 中，`useQuery` 借助 `solid-js/store` 的 `Proxy` 让模板中读取 `query.data` 时自动订阅 `"data"` 字段。而在 `nsh` 中并不存在 `solid-js/store`——普通对象属性读取（`obj.prop`）永远是静态的，原生响应式原语是可调用的 `Accessor` 函数（例如 `signal()`、`computed()`、`resource()`）。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/architecture-zero-proxy-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="../assets/architecture-zero-proxy-light.svg" />
    <img alt="零 Proxy 惰性信号架构图" src="../assets/architecture-zero-proxy-light.svg" width="840" />
  </picture>
</p>

因此，`tanstack-query-nsh` 没有使用黑盒 `Proxy` 包装，而是通过 **可调用 `Accessor` 外观**（`createReactiveResult`）带来三项直接收益：

1. **按字段惰性分配信号**：调用 `post()` 即读取 `"data"` 信号（`post.data === post` 为同一函数引用）。组件从未读取的字段（如 `post.dataUpdatedAt()`、`post.failureCount()`）**不会**创建任何 `nsh` `signal`，也不会注册进 `observer.trackProp(...)`。
2. **精确到字段的批量更新**：Observer 通知到达时，`createReactiveResult` 会在 `nsh` 的 `batch()` 内对已激活字段逐一执行 `Object.is` 比较——后台 `refetch()` 让 `isFetching()` 变为 `true` 时，**不会**触发只读取了 `post()` 的副作用或界面绑定。
3. **彻底消除解构失效陷阱**：`useQuery` / `useInfiniteQuery` / `useMutation` 返回对象上的所有属性与操作方法都已绑定实例上下文，因此 `const { data, isPending } = query` 与 `const { mutate, isPending } = mutation` 可放心解构且 100% 保持响应式。

---

## 自动 `nsh` 运行时桥接（`installQueryRuntime`）

导入模块时，`installQueryRuntime()` 会幂等地将 `nsh` 运行时事件与 `@tanstack/query-core` 管理器自动对接——确保在 Web 以及无 `window` 对象的原生 QuickJS/LLRT 环境（`typeof window === "undefined"`）下，`staleTime`、`gcTime`、切回前台刷新与断网重连恢复均正常工作：

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/runtime-bridge-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="../assets/runtime-bridge-light.svg" />
    <img alt="nsh 自动运行时桥接架构图" src="../assets/runtime-bridge-light.svg" width="840" />
  </picture>
</p>

---

## 上游 `@tanstack/solid-query` v5 与 `tanstack-query-nsh` 特性对照

`tanstack-query-nsh` 与 `@tanstack/solid-query` v5 的函数式选项输入（`() => options`、可选 `() => queryClient`）、Hooks 命名（`use*` 与 `create*` 别名）、选项工厂（`queryOptions`、`infiniteQueryOptions`、`mutationOptions`）、缓存状态 Hooks（`useIsFetching`、`useIsMutating`、`useMutationState`）、`QueryClientProvider` / `IsRestoringProvider` 及 `@tanstack/query-core` 重导出保持一致，并针对 `nsh` 0.9（兼容 `>=0.8.0`）做了如下明确适配：

| 特性维度 | 上游 `@tanstack/solid-query` v5 | `tanstack-query-nsh` (`nsh` 0.9) | 状态与说明 |
| --- | --- | --- | --- |
| 条件渲染 | `<Show>`（来自 `solid-js`） | `<If when={...} else={...}>{(val) => ...}</If>` | **已支持**（`nsh` 编译器全局组件，定义于 `globals.d.ts`，可将 `val` 收窄为 `() => NonNullable<T>`）；无 `<Show>` |
| 列表渲染 | `<For>` / `<Index>`（来自 `solid-js`） | `<Each of={...}>`（全局）或 `<List each={...}>`（来自 `"nsh"`） | **已支持**（`Each` 为全局编译器组件；`<List>` 为 `"nsh"` 导出的原生虚拟列表） |
| 错误边界 | `<ErrorBoundary>` + `throwOnError` | `<ErrorBoundary fallback={(err, reset) => ...}>` + `throwOnError` | **已支持**（由 `"nsh"` 导出，可捕获组件体、绑定、effect 与监听器内同步抛出的异常） |
| 查询结果访问 | `createStore` `Proxy` getter（`q.data`、`q.isPending`） | 可调用 `Accessor`：`q()` / `q.data()`、`q.isPending()`、`q.error()` 等 | **刻意适配**：`nsh` 无 `solid-js/store`（`obj.prop` 为静态读取）；对齐 `nsh` 原生 `resource()`，支持安全解构，并通过 `observer.trackProp` 惰性分配信号 |
| `useQueries` 返回值 | 响应式数组 `Proxy`（`queries[0].data`）或 `combine` 对象 | `Accessor<TCombinedResult>`（`queries()[0]()`、`queries()[0].isPending()`、`combined().sum`） | **刻意适配**：无整数组 `Proxy`；每个槽位保持稳定函数引用与独立信号隔离 |
| `<Suspense>` 与 `suspense` 选项 | Solid `<Suspense>` + 已废弃的 `suspense?: boolean` | 不支持；请使用 `<If when={q()} else={<Skeleton />}>` | **`nsh` 0.9 中不存在**：`.nsh/types` 中无 `Suspense` 声明；加载态请用 `<If>`，错误态请用 `<ErrorBoundary>` |
| `<Switch>` / `<Match>` | `<Switch><Match when={...}>`（来自 `solid-js`） | 不支持；请嵌套 `<If>` 或使用条件 JSX 表达式 | **`nsh` 0.9 中不存在**：`.nsh/types` 中无 `Switch` / `Match` 声明 |
| `reconcile` 选项 | Solid store `reconcile` 字符串/函数选项 | 原生 `@tanstack/query-core` `structuralSharing` | **`nsh` 0.9 中不存在**：无 `solid-js/store`；`query-core` 的结构共享会保留未变对象引用，同时按字段 `Object.is` 跳过无效更新 |
| `deferStream` 选项 | Solid SSR 流式传输刷新控制 | 不适用（已省略） | **`nsh` 中不存在**：`nsh` 面向客户端 Web 与 QuickJS/LLRT 原生运行时 |
| 原生 QuickJS/LLRT 运行时 | 常规浏览器 `typeof window` 检测 | `installQueryRuntime()` 设置 `setIsServer(() => false)`、`batch`、`lifecycle()`、`network()` | **针对 `nsh` 适配**：确保 `typeof window === "undefined"` 时 `staleTime`、`gcTime`、聚焦和网络重连依然生效 |

---

[← 上一篇：示例 7 — 声明式错误恢复与假值数据](./cookbook/07-error-boundary-and-falsy-data.md) · [下一篇：API 一览 →](./api-reference.md)
