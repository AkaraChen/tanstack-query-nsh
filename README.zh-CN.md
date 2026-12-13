<div align="center">

<img src="./docs/assets/hero-banner.svg" alt="tanstack-query-nsh — 为 Native Shell (nsh) 打造的细粒度 TanStack Query v5 绑定库" width="100%" />

[![npm latest](https://img.shields.io/npm/v/tanstack-query-nsh?style=flat-square&logo=npm&logoColor=white&color=CB3837)](https://www.npmjs.com/package/tanstack-query-nsh)
[![npm alpha](https://img.shields.io/npm/v/tanstack-query-nsh/alpha?label=npm%40alpha&style=flat-square&logo=npm&logoColor=white&color=F59E0B)](https://www.npmjs.com/package/tanstack-query-nsh/v/alpha)
[![CI](https://github.com/AkaraChen/tanstack-query-nsh/actions/workflows/ci.yml/badge.svg)](https://github.com/AkaraChen/tanstack-query-nsh/actions/workflows/ci.yml)
[![OIDC Provenance](https://img.shields.io/badge/OIDC_Provenance-SLSA_Provenance-10B981?style=flat-square&logo=githubactions&logoColor=white)](https://www.npmjs.com/package/tanstack-query-nsh)
<br />
![Native Shell](https://img.shields.io/badge/Native_Shell-nsh_%3E%3D0.8.0_%C2%B7_Web_%26_LLRT-0891B2?style=flat-square)
![TanStack Query Core](https://img.shields.io/badge/TanStack_Query_Core-v5-D97706?style=flat-square)
![Reactivity](https://img.shields.io/badge/Reactivity-Zero_Proxy_%C2%B7_Callable_Accessors-059669?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict_ESM-3178C6?style=flat-square&logo=typescript&logoColor=white)
[![License: MIT](https://img.shields.io/badge/License-MIT-475569?style=flat-square)](./LICENSE)

<p><a href="./README.md">English</a> · <strong>简体中文</strong> · <a href="./docs/zh-CN/cookbook/README.md">实战指南</a> · <a href="./docs/zh-CN/architecture-and-parity.md">架构与对照</a> · <a href="./docs/zh-CN/api-reference.md">API 参考</a></p>

</div>

为 [Native Shell (`nsh`)](https://nsh.dev)（Web 与 LLRT 原生运行时）打造的细粒度 [`@tanstack/query-core`](https://tanstack.com/query) v5 绑定库——在响应式函数参数（`() => options`）上对齐 [`@tanstack/solid-query`](https://tanstack.com/query/latest/docs/framework/solid/overview) v5，并原生适配 `nsh` 可调用 `Accessor` 信号。

- **可调用 `Accessor` 查询结果（`post()`、`post.isPending()`）**：零 `Proxy` 魔法、支持安全解构（`const { mutate, isPending } = useMutation(...)`），结合 `observer.trackProp` 按字段惰性分配 `nsh` 信号。
- **自动接入 `nsh` 运行时桥接**：`installQueryRuntime()` 自动接线 `batch`、`lifecycle()` 聚焦刷新、`network().online` 断网重连与 `setIsServer(() => false)`，无 `window` 的 LLRT 环境也可稳定使用 `staleTime` 与 `gcTime`。
- **全部经过真实 `nsh test` 挂载验证**：核心模式均通过 `nsh check && tsc --noEmit`，并在 [`test/docs-readme.test.tsx`](./test/docs-readme.test.tsx) 中端到端测试。

## 为什么选择 `tanstack-query-nsh`？

| 故障类型 | 手写 `signal` + `effect` | 使用 `tanstack-query-nsh` |
| --- | --- | --- |
| **1. 过期响应竞态覆盖** | 每个页面手写 `let seq = 0` 与 `AbortController` 清理判断 | 自动注入 `AbortSignal` 并按 `queryKey` 隔离竞态 |
| **2. 兄弟组件重复请求** | 每个挂载组件各自触发 `effect()` 重复拉取接口 | `QueryCache` 自动合并并发与新鲜缓存为 **1 次**请求 |
| **3. 不一致的互斥状态** | `loading`、`refreshing`、`error`、`data` 极易状态撕裂 | `@tanstack/query-core` 状态机保证标志位严格自洽 |
| **4. 遗忘聚焦与重连刷新** | 回到前台或重新联网后，页面停留在过期旧数据 | `installQueryRuntime()` 自动桥接 `lifecycle()` 与 `network()` |
| **5. 手工失效与事件总线** | 变更后被迫层层透传 `reloadTick` 计数器或事件总线 | `invalidateQueries({ queryKey })` 与 `setQueryData` 自动同步 |
| **6. 整包对象刷新抖动** | 更新单个状态对象会唤醒所有读取者，哪怕未读对应字段 | 按字段惰性创建 `nsh` 信号 + `trackProp`，仅通知已读字段 |
| **7. 样板代码与弱类型** | 每个接口约 60 行 `try/catch/abort` 样板，缓存无类型约束 | 约 15 行声明式写法，配合 `DataTag` 推导与 `<If>` 收窄 |

<details>
<summary>展开对比 ~60 行手写 signal + effect 样板与 ~15 行 tanstack-query-nsh 写法</summary>

**未使用 `tanstack-query-nsh`（手写 `seq` + `AbortController` + 4 个易漂移信号）：**
```tsx
import { Text, effect, signal } from "nsh";

interface Post { id: number; title: string }

function PostScreen(props: { id: () => number; reloadTick: () => number }) {
  const data = signal<Post | null>(null);
  const loading = signal(true);
  const refreshing = signal(false);
  const error = signal<Error | null>(null);
  let seq = 0;

  effect(() => {
    const id = props.id();
    props.reloadTick();
    const reqId = ++seq;
    const controller = new AbortController();
    error.set(null);
    if (data() === null) loading.set(true);
    else refreshing.set(true);

    fetch(`https://example.com/posts/${id}`, { signal: controller.signal })
      .then((res) => (res.ok ? (res.json() as Promise<Post>) : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((next) => {
        if (!controller.signal.aborted && reqId === seq) { data.set(next); loading.set(false); refreshing.set(false); }
      })
      .catch((err) => {
        if (!controller.signal.aborted && reqId === seq) { error.set(err instanceof Error ? err : new Error(String(err))); loading.set(false); refreshing.set(false); }
      });
    return () => controller.abort();
  });

  return (
    <If when={error()} else={<If when={data()} else={<Text>{loading() ? "Loading..." : "Empty"}</Text>}>{(p) => <Text>Post #{p().id}: {p().title}</Text>}</If>}>
      {(err) => <Text>Error: {err().message}</Text>}
    </If>
  );
}
```

**使用 `tanstack-query-nsh`（强类型、自动去重、自动取消）：**
```tsx
import { Text, View } from "nsh";
import { queryOptions, useQuery } from "tanstack-query-nsh";

interface Post { id: number; title: string }

const postOptions = (id: number) =>
  queryOptions({
    queryKey: ["post", id] as const,
    queryFn: async ({ signal }): Promise<Post> => {
      const res = await fetch(`https://example.com/posts/${id}`, { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as Post;
    },
    staleTime: 10_000,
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

</details>

## 安装与快速上手

```sh
bun add tanstack-query-nsh
# 或
npm install tanstack-query-nsh
```

> [!IMPORTANT]
> **切勿从 npm 安装无关的同名 `nsh` 包**（不要执行 `npm install nsh` 或 `bun add nsh`）。Native Shell 的 `"nsh"` 模块通过 `.nsh/types` 与 `nsh` CLI 解析（`peerDependenciesMeta` 已将其标记为 `optional: true`）。

**`nsh` 三条核心规则：** (1) 组件函数体只运行一次——始终在 JSX 中使用 `<If>`、`<Each>`、`<List>`，切勿早退 `if (...) return`。(2) 信号读用 `()`，写用 `.set()` / `.update()`。(3) 返回 `0`、`""`、`false`、`null` 等假值时用 `<If when={query.isSuccess()}>` 守卫。

```tsx
import { ErrorBoundary, Text, View, mount, signal } from "nsh";
import { QueryClient, QueryClientProvider, queryOptions, useQuery } from "tanstack-query-nsh";

interface Post { id: number; title: string }

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 10_000 } } });
const postOptions = (id: number) =>
  queryOptions({
    queryKey: ["post", id] as const,
    queryFn: async ({ signal }): Promise<Post> => {
      const res = await fetch(`https://example.com/posts/${id}`, { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as Post;
    },
    throwOnError: true,
  });

function PostScreen(props: { id: () => number }) {
  const post = useQuery(() => postOptions(props.id()));
  return (
    <If when={post()} else={<Text>Loading post...</Text>}>
      {(data) => <Text>Post #{data().id}: {data().title}</Text>}
    </If>
  );
}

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

## 细粒度架构设计（零 `Proxy`）

<img src="./docs/assets/fine-grained-accessors.svg" alt="零 ES Proxy 按字段惰性信号隔离架构图" width="100%" />

- **按字段惰性分配信号**：`post()` 读取 `"data"` 信号（`post.data === post`）；从未调用的字段绝不创建 `nsh` 信号，也不注册 `observer.trackProp`。
- **精确到字段的批量更新**：更新在 `nsh` `batch()` 中按字段执行 `Object.is` 比较，`isFetching()` 变化不会唤醒仅读取 `post()` 的界面。
- **彻底避免解构陷阱**：所有属性与操作均已绑定实例——完整设计解析与 `@tanstack/solid-query` v5 对照请见[架构与特性对照](./docs/zh-CN/architecture-and-parity.md)。

## 实战指南与文档目录

| 专题 | 内容摘要 | 文档链接 |
| --- | --- | --- |
| **实战指南目录** | 7 个端到端场景索引与 `nsh` 核心规则汇总 | [docs/zh-CN/cookbook/README.md](./docs/zh-CN/cookbook/README.md) |
| **01 · 共享 `queryOptions`** | 跨组件零重复请求去重与 `DataTag` 缓存类型推导 | [01-shared-query-options.md](./docs/zh-CN/cookbook/01-shared-query-options.md) |
| **02 · 无闪烁筛选切换** | `keepPreviousData` 与 `AbortSignal` 自动取消竞态请求 | [02-flicker-free-filtering.md](./docs/zh-CN/cookbook/02-flicker-free-filtering.md) |
| **03 · 乐观更新与回滚** | 安全解构 `useMutation`、`setQueryData` 与失败回滚 | [03-optimistic-mutations.md](./docs/zh-CN/cookbook/03-optimistic-mutations.md) |
| **04 · 依赖查询** | 用 `skipToken` 消除嵌套 `effect` 瀑布流并收窄类型 | [04-dependent-queries.md](./docs/zh-CN/cookbook/04-dependent-queries.md) |
| **05 · 无限滚动列表** | `infiniteQueryOptions` + `useInfiniteQuery` + `<List>` | [05-infinite-feeds.md](./docs/zh-CN/cookbook/05-infinite-feeds.md) |
| **06 · 并行聚合与同步条** | `useQueries` (`combine`) 与 `useIsFetching` / `useMutationState` | [06-parallel-queries-and-sync-bar.md](./docs/zh-CN/cookbook/06-parallel-queries-and-sync-bar.md) |
| **07 · 错误恢复与假值数据** | `<ErrorBoundary>` + `throwOnError` 与 `0` / `""` / `false` 守卫 | [07-error-boundaries-and-falsy-data.md](./docs/zh-CN/cookbook/07-error-boundaries-and-falsy-data.md) |
| **架构与特性对照** | 可调用 `Accessor` 原理、LLRT 桥接与 `@tanstack/solid-query` 对照 | [docs/zh-CN/architecture-and-parity.md](./docs/zh-CN/architecture-and-parity.md) |
| **API 参考** | 全量运行时导出、选项工厂与核心 TypeScript 类型 | [docs/zh-CN/api-reference.md](./docs/zh-CN/api-reference.md) |

## 本地开发与开源协议

```sh
bun install --frozen-lockfile
bun run check        # 构建 dist/，运行 nsh check + tsc --noEmit 与 nsh test
bun run smoke:dist   # 在真实挂载的 nsh 测试中验证打包产物 ./dist/index.js
```

基于 [MIT](./LICENSE) 协议开源。
