<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/hero-banner-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/assets/hero-banner-light.png" />
    <img alt="tanstack-query-nsh — 为 Native Shell 打造的细粒度 TanStack Query v5" src="./docs/assets/hero-banner-light.png" width="840" />
  </picture>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/tanstack-query-nsh"><img alt="npm version" src="https://img.shields.io/npm/v/tanstack-query-nsh?style=flat-square&color=D94F30&labelColor=24292F" /></a>
  <a href="https://github.com/AkaraChen/tanstack-query-nsh/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/AkaraChen/tanstack-query-nsh/ci.yml?style=flat-square&label=CI&labelColor=24292F" /></a>
  <a href="https://nsh.dev"><img alt="nsh 0.8+" src="https://img.shields.io/static/v1?label=nsh&message=0.8%2B&color=57606A&labelColor=24292F&style=flat-square" /></a>
  <img alt="TypeScript ESM" src="https://img.shields.io/badge/TypeScript-ESM-3178C6?style=flat-square&labelColor=24292F" />
  <a href="./LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-57606A?style=flat-square&labelColor=24292F" /></a>
</p>

<p align="center">
  <a href="./README.md">English</a> · <strong>简体中文</strong>
</p>

为 [Native Shell (`nsh`)](https://nsh.dev)（支持 Web 与 LLRT 原生运行时）打造的细粒度 [`@tanstack/query-core`](https://tanstack.com/query) v5 绑定库——在函数式选项参数（`() => options`）上与 [`@tanstack/solid-query`](https://tanstack.com/query/latest/docs/framework/solid/overview) v5 保持对齐，并基于 `nsh` 原生可调用 `Accessor` 信号实现。

- **零 `Proxy` 可调用 `Accessor`（`post()`、`post.isPending()`）**：支持安全解构（`const { mutate, isPending } = useMutation(...)`），结合 `observer.trackProp` 按字段惰性分配 `nsh` 信号。
- **自动接入 `nsh` 运行时桥接**：`installQueryRuntime()` 自动接线 `batch`、`lifecycle()` 聚焦刷新、`network().online` 重连恢复以及 `setIsServer(() => false)`——即使在无 `window` 对象的原生 LLRT 环境下 `staleTime` 与 `gcTime` 也能正常运行。
- **全部模式均经真实 `nsh test` 挂载验证**：文档中的核心写法均通过 `nsh check && tsc --noEmit` 并在 [`test/docs-readme.test.tsx`](./test/docs-readme.test.tsx) 中挂载测试。

## 对比（Before vs. After）

用约 15 行声明式代码替代脆弱的手写 `signal()` + `effect()` + `AbortController` + `let seq = 0` 状态机，自动获得 `QueryCache` 去重、`AbortSignal` 取消、重试与 `DataTag` 类型推导：

```tsx
import { Text, View } from "nsh";
import { queryOptions, useQuery } from "tanstack-query-nsh";

interface Post { id: number; title: string; }

const postOptions = (id: number) =>
  queryOptions({
    queryKey: ["post", id] as const,
    queryFn: async ({ signal }): Promise<Post> => {
      const res = await fetch(`https://example.com/posts/${id}`, { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as Post;
    },
    staleTime: 10_000,
    throwOnError: true,
  });

function PostScreen(props: { id: () => number }) {
  const post = useQuery(() => postOptions(props.id()));

  return (
    <If when={post()} else={<Text>Loading post...</Text>}>
      {(data) => (
        <View>
          <Text>Post #{data().id}: {data().title}</Text>
          <If when={post.isFetching()}><Text>Updating...</Text></If>
        </View>
      )}
    </If>
  );
}
```

<details>
<summary>展开对比：手写 <code>signal()</code> + <code>effect()</code> 样板代码（约 60 行，仍缺少缓存、去重、重试与聚焦同步）</summary>

```tsx
import { Text, View, effect, signal } from "nsh";

function PostScreen(props: { id: () => number; reloadTick: () => number }) {
  const data = signal<Post | null>(null);
  const loading = signal(true);
  const refreshing = signal(false);
  const error = signal<Error | null>(null);
  let seq = 0;

  effect(() => {
    const id = props.id();
    props.reloadTick(); // 不得不手动透传刷新计数器或事件总线
    const reqId = ++seq;
    const controller = new AbortController();

    error.set(null);
    if (data() === null) loading.set(true);
    else refreshing.set(true);

    fetch(`https://example.com/posts/${id}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as Post;
      })
      .then((next) => {
        if (!controller.signal.aborted && reqId === seq) { data.set(next); loading.set(false); refreshing.set(false); }
      })
      .catch((err) => {
        if (!controller.signal.aborted && reqId === seq) {
          error.set(err instanceof Error ? err : new Error(String(err)));
          loading.set(false); refreshing.set(false);
        }
      });
    return () => controller.abort();
  });

  return (
    <If when={error()} else={
      <If when={data()} else={<Text>{loading() ? "Loading post..." : "Empty"}</Text>}>
        {(post) => <View><Text>Post #{post().id}: {post().title}</Text><If when={refreshing()}><Text>Updating...</Text></If></View>}
      </If>
    }>
      {(err) => <Text>Error: {err().message}</Text>}
    </If>
  );
}
```

直接消除 7 类常见工程故障：**过期响应竞态覆盖**、**兄弟组件重复请求**、**互斥状态撕裂**、**遗忘聚焦/断网重连刷新**、**手工缓存失效总线**、**整包刷新抖动**以及**弱类型缓存读取**。

</details>

## 快速开始

```sh
bun add tanstack-query-nsh   # 或: npm install tanstack-query-nsh
```

> [!IMPORTANT]
> **切勿从 npm 安装无关的同名 `nsh` 包**（不要执行 `bun add nsh` 或 `npm install nsh`）。Native Shell 的 `"nsh"` 模块由 `nsh` CLI 与 `.nsh/types` 提供。
>
> **版本兼容性：** 支持 **nsh 0.8 及以上版本**；由于仅依赖基础原语（`signal`、`effect`、`batch`、`cleanup`、`createContext` / `useContext`、`lifecycle`、`network`），更低版本通常也可以直接兼容。

**`nsh` 三条核心规则：** (1) 组件函数体只在挂载时执行一次——始终用 `<If>`、`<Each>`、`<List>` 在 JSX 内分支，切勿早退返回。(2) 读信号用 `()`，写信号用 `.set()` / `.update()`。(3) 接口可能返回 `0`、`""`、`false`、`null` 等假值时，用 `<If when={query.isSuccess()}>` 守卫。

```tsx
import { ErrorBoundary, mount, signal, Text, View } from "nsh";
import { QueryClient, QueryClientProvider } from "tanstack-query-nsh";

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 10_000 } } });

export default function App() {
  const id = signal(1);
  return (
    <QueryClientProvider client={queryClient}>
      <View>
        <ErrorBoundary fallback={(err, reset) => <Text onPress={reset}>{String(err)} (tap to retry)</Text>}>
          <PostScreen id={id} />
        </ErrorBoundary>
        <Text onPress={() => id.update((n) => n + 1)}>Next post</Text>
      </View>
    </QueryClientProvider>
  );
}

mount(App);
```

## 零 `Proxy` 细粒度架构

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/architecture-zero-proxy-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="./docs/assets/architecture-zero-proxy-light.svg" />
    <img alt="零 Proxy 惰性信号架构图" src="./docs/assets/architecture-zero-proxy-light.svg" width="840" />
  </picture>
</p>

`createReactiveResult` 仅为组件实际调用的字段惰性创建 `nsh` 信号，并在 `batch()` 内按字段执行 `Object.is` 比较——零 `Proxy` 代理陷阱、零多余订阅。更多原理、运行时桥接图与 `@tanstack/solid-query` v5 特性对照请见 [架构设计与特性对照](./docs/zh-CN/architecture-and-parity.md)。

## 文档与实战指南

| 文档 | 覆盖主题 |
| --- | --- |
| [01 · 共享 `queryOptions`](./docs/zh-CN/cookbook/01-shared-query-options.md) | 跨组件零重复请求去重与 `DataTag` 缓存类型推导 |
| [02 · 无闪烁筛选与搜索](./docs/zh-CN/cookbook/02-keep-previous-data.md) | `keepPreviousData` 保留旧列表与 `AbortSignal` 自动取消 |
| [03 · 乐观更新与失败回滚](./docs/zh-CN/cookbook/03-optimistic-mutations.md) | 可安全解构的 `useMutation`、`setQueryData` 与自动回滚 |
| [04 · 依赖查询（`skipToken`）](./docs/zh-CN/cookbook/04-dependent-queries.md) | 告别嵌套 `effect()` 瀑布流的类型安全依赖查询 |
| [05 · 分页与无限滚动列表](./docs/zh-CN/cookbook/05-infinite-feeds.md) | `infiniteQueryOptions` + `useInfiniteQuery` 搭配虚拟列表 `<List>` |
| [06 · 并行聚合与全局同步](./docs/zh-CN/cookbook/06-parallel-and-global-sync.md) | `useQueries` `combine` 结构共享、`useIsFetching` 与 `useMutationState` |
| [07 · 错误恢复与假值数据](./docs/zh-CN/cookbook/07-error-boundary-and-falsy-data.md) | `<ErrorBoundary>` + `throwOnError` 及 `0` / `""` / `false` 守卫 |
| [架构设计与特性对照](./docs/zh-CN/architecture-and-parity.md) | 零 `Proxy` 设计、`installQueryRuntime` 运行时桥接与 Solid Query v5 对照 |
| [API 一览](./docs/zh-CN/api-reference.md) | 全部 Hooks、Provider、选项工厂与核心重导出索引 |

## 本地开发与开源协议

```sh
bun install --frozen-lockfile && bun run check && bun run smoke:dist
```

基于 [MIT](./LICENSE) 协议开源。
