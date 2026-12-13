# tanstack-query-nsh

[![npm version](https://img.shields.io/npm/v/tanstack-query-nsh)](https://www.npmjs.com/package/tanstack-query-nsh)
[![CI](https://github.com/AkaraChen/tanstack-query-nsh/actions/workflows/ci.yml/badge.svg)](https://github.com/AkaraChen/tanstack-query-nsh/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/LICENSE)
![TypeScript / ESM](https://img.shields.io/badge/TypeScript-ESM-3178C6)

[English](./README.md) · **简体中文**

为 [Native Shell (`nsh`)](https://nsh.dev)（支持 Web 与 LLRT 原生运行时）打造的细粒度 [`@tanstack/query-core`](https://tanstack.com/query) v5 绑定库——在 API 与响应式函数参数（`() => options`）上与 [`@tanstack/solid-query`](https://tanstack.com/query/latest/docs/framework/solid/overview) v5 保持对齐，并针对 `nsh` 原生可调用 `Accessor` 信号深度适配。

- **可调用 `Accessor` 查询结果（`post()`、`post.isPending()`）**：零 `Proxy` 魔法、支持安全解构（`const { mutate, isPending } = useMutation(...)`），并结合 `observer.trackProp` 按字段惰性分配 `nsh` 信号，做到真正的按需更新。
- **自动接入 `nsh` 运行时桥接**：`installQueryRuntime()` 在导入时自动接线 `batch`、`lifecycle()`（回到 `"active"` 自动聚焦刷新）、`network().online`（断网重连自动恢复）以及 `setIsServer(() => false)`——即使在无 `window` 对象的原生 LLRT 环境（`typeof window === "undefined"`）中也能保证 `staleTime`、`gcTime` 与后台同步正常运行。
- **全部示例均经过真实 `nsh test` 挂载验证**：本文档中的核心写法均通过类型检查（`nsh check && tsc --noEmit`）并在 [`test/docs-readme.test.tsx`](./test/docs-readme.test.tsx) 中真实挂载测试。

## 目录

- [它消除了哪些混乱（Before vs. After）](#它消除了哪些混乱before-vs-after)
- [安装与 `nsh` 核心规则](#安装与-nsh-核心规则)
- [真实场景 `nsh` 实战指南（Cookbook）](#真实场景-nsh-实战指南cookbook)
  - [示例 1 — 共享 `queryOptions` 与零重复请求去重](#示例-1--共享-queryoptions-与零重复请求去重)
  - [示例 2 — 无闪烁筛选 / Tab / 搜索切换（`keepPreviousData` + `{ signal }`）](#示例-2--无闪烁筛选--tab--搜索切换keeppreviousdata--signal)
  - [示例 3 — 即时乐观更新 + 失败自动回滚（`useMutation` + `setQueryData`）](#示例-3--即时乐观更新--失败自动回滚usemutation--setquerydata)
  - [示例 4 — 告别嵌套 `effect` 瀑布流的依赖查询（`skipToken`）](#示例-4--告别嵌套-effect-瀑布流的依赖查询skiptoken)
  - [示例 5 — 分页与无限滚动列表（`infiniteQueryOptions` + `useInfiniteQuery`）](#示例-5--分页与无限滚动列表infinitequeryoptions--useinfinitequery)
  - [示例 6 — 并行聚合仪表盘与全局同步指示器（`useQueries` `combine` + `useIsFetching` / `useMutationState`）](#示例-6--并行聚合仪表盘与全局同步指示器usequeries-combine--useisfetching--usemutationstate)
  - [示例 7 — 声明式错误恢复（`<ErrorBoundary>` + `throwOnError`）与假值数据（`0`）](#示例-7--声明式错误恢复errorboundary--throwonerror与假值数据0)
- [为什么采用可调用 `Accessor` 而非 `Proxy`（细粒度性能设计）](#为什么采用可调用-accessor-而非-proxy细粒度性能设计)
- [上游 `@tanstack/solid-query` v5 与 `tanstack-query-nsh` 特性对照](#上游-tanstacksolid-query-v5-与-tanstack-query-nsh-特性对照)
- [API 一览](#api-一览)
- [本地开发与验证](#本地开发与验证)

---

## 它消除了哪些混乱（Before vs. After）

在应用里直接用原生 `signal()` 和 `effect()` 手写异步请求状态，起初看似直观，但很快就会演变成脆弱的竞态修补工程。一旦遇到用户快速切换参数、多个组件需要同一份数据、或者提交修改后需要刷新视图，每个页面都会膨胀出一套容易出错的状态机。

### 未使用 `tanstack-query-nsh` — 手写 `signal` + `effect` 样板代码

```tsx
import { Text, View, effect, signal } from "nsh";

interface Post {
  id: number;
  title: string;
}

function PostScreen(props: { id: () => number; reloadTick: () => number }) {
  const data = signal<Post | null>(null);
  const loading = signal(true);
  const refreshing = signal(false);
  const error = signal<Error | null>(null);
  let seq = 0;

  effect(() => {
    const id = props.id();
    props.reloadTick(); // 不得不手动传刷新计数器或事件总线来触发失效重载
    const reqId = ++seq;
    const controller = new AbortController();

    error.set(null);
    if (data() === null) {
      loading.set(true);
    } else {
      refreshing.set(true);
    }

    fetch(`https://example.com/posts/${id}`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as Post;
      })
      .then((next) => {
        if (!controller.signal.aborted && reqId === seq) {
          data.set(next);
          loading.set(false);
          refreshing.set(false);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted && reqId === seq) {
          error.set(err instanceof Error ? err : new Error(String(err)));
          loading.set(false);
          refreshing.set(false);
        }
      });

    return () => controller.abort();
  });

  return (
    <If
      when={error()}
      else={
        <If when={data()} else={<Text>{loading() ? "Loading post..." : "Empty"}</Text>}>
          {(post) => (
            <View>
              <Text>
                Post #{post().id}: {post().title}
              </Text>
              <If when={refreshing()}>
                <Text>Updating...</Text>
              </If>
            </View>
          )}
        </If>
      }
    >
      {(err) => <Text>Error: {err().message}</Text>}
    </If>
  );
}
```

即便写了近 60 行手动控制代码，这个组件**仍然缺失**：
- **跨组件请求去重**：同时挂载两个读取同一篇文章的组件，依然会发出两次重复网络请求。
- **缓存与 SWR 过期重验证**：切走再切回页面会重新显示骨架屏，无法复用新鲜缓存。
- **自动重试、聚焦刷新与重连恢复**：网络短暂抖动后页面会卡在错误状态，切回前台也不会自动更新。
- **类型安全的缓存同步**：任何变更操作都必须把 `reloadTick` 或全局事件总线透传到每个消费组件。

### 使用 `tanstack-query-nsh` — 约 15 行声明式代码

```tsx
import { Text, View } from "nsh";
import { queryOptions, useQuery } from "tanstack-query-nsh";

interface Post {
  id: number;
  title: string;
}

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
```

### 消除的 7 类典型工程故障

| 故障类型 | 手写 `signal` + `effect` | 使用 `tanstack-query-nsh` |
| --- | --- | --- |
| **1. 过期响应竞态覆盖** | 每个页面都要手写 `let seq = 0`、`AbortController` 与清理判断 | 按 `queryKey` 隔离并自动注入 `AbortSignal`，自动取消/丢弃过期响应 |
| **2. 兄弟组件重复请求** | 每个挂载的组件各自运行 `effect()`，重复拉取相同接口 | `QueryCache` 自动合并并发与未过期读取，始终只发 **1 次**请求 |
| **3. 不一致的互斥状态** | `loading`、`refreshing`、`error`、`data` 多个信号极易出现状态撕裂 | `@tanstack/query-core` 状态机保证所有状态标志严格自洽 |
| **4. 遗忘聚焦与重连刷新** | 应用从后台恢复或设备重新联网后，页面数据停留在旧状态 | `installQueryRuntime()` 自动桥接 `nsh` 的 `lifecycle()` 与 `network()` |
| **5. 手工缓存失效与事件总线** | 变更完成后不得不透传回调、`reloadTick` 计数器或自建发布订阅 | 通过 `invalidateQueries({ queryKey })` 与 `setQueryData` 精确同步所有订阅者 |
| **6. 整包对象刷新抖动** | 单个状态信号更新会唤醒所有监听者，即使只关心其中一个字段 | 按字段惰性创建 `nsh` 信号 + `observer.trackProp`，仅通知实际读取的字段 |
| **7. 样板代码与弱类型膨胀** | 每个接口约 60 行 `try/catch/abort` 模板，缓存读取缺少类型约束 | 约 15 行声明式写法，配合 `DataTag` 类型推导与 `<If>` 非空类型收窄 |

---

## 安装与 `nsh` 核心规则

在你的 `nsh` TSX 项目中安装 `tanstack-query-nsh`（`nsh` `>=0.8.0` 由 `nsh` CLI 与运行时直接提供）：

```sh
bun add tanstack-query-nsh
# 或
npm install tanstack-query-nsh
```

> [!IMPORTANT]
> **切勿从 npm 安装无关的同名 `nsh` 包**（不要执行 `npm install nsh` 或 `bun add nsh`）。
> Native Shell 的 `"nsh"` 模块通过 `.nsh/types` 和 `nsh` 运行时解析；`tanstack-query-nsh` 已在 `peerDependenciesMeta` 中将 `"nsh": ">=0.8.0"` 设为 `optional: true`，避免包管理器拉取错误的 npm 包。

### `nsh` 三条基本心智模型

1. **组件函数体只在挂载时执行一次。** 切勿在组件函数体内使用早退分支 `if (...) return`——请始终在 JSX 中通过 `<If when={...} else={...}>` 与 `<Each of={...}>` / `<List each={...}>` 进行响应式条件和列表渲染。
2. **信号读用 `()`，写用 `.set()` / `.update()`。** 读取状态统一调用 `post()`、`post.isPending()`、`id()`；修改信号必须调用 `id.set(2)` 或 `id.update((n) => n + 1)`，不要向信号函数直接传参来写入。
3. **假值数据（`0`、`""`、`false`、`null`）请使用 `query.isSuccess()` 守卫。** `<If when={query()}>` 基于 JavaScript 真值（truthiness）判断并将回调参数收窄为 `() => NonNullable<TData>`；若接口合法返回值可能是 `0`、`""`、`false` 或 `null`，请改用 `<If when={query.isSuccess()}>`。

### 应用根节点配置（`QueryClientProvider`）

在应用根组件挂载 `<QueryClientProvider client={queryClient}>`：

```tsx
import { ErrorBoundary, mount, signal, Text, View } from "nsh";
import { QueryClient, QueryClientProvider } from "tanstack-query-nsh";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
    },
  },
});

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
          <PostScreen id={id} />
        </ErrorBoundary>
        <Text onPress={() => id.update((n) => n + 1)}>Next post</Text>
      </View>
    </QueryClientProvider>
  );
}

mount(App);
```

---

## 真实场景 `nsh` 实战指南（Cookbook）

### 示例 1 — 共享 `queryOptions` 与零重复请求去重

使用 `queryOptions` 统一定义 `userOptions(userId)`。当 `<HeaderAvatar />` 与 `<ProfileCard />` 同时挂载并传入相同的 `userId` 时，只会触发 **1 次**网络请求、共享同一份缓存，并且 `queryClient.getQueryData(...)` 能自动借助 `DataTag` 推导出 `User | undefined`：

```tsx
import { Text, View } from "nsh";
import { queryOptions, useQuery, useQueryClient } from "tanstack-query-nsh";

interface User {
  id: string;
  name: string;
  role: string;
}

const userOptions = (userId: string) =>
  queryOptions({
    queryKey: ["user", userId] as const,
    queryFn: async ({ signal }): Promise<User> => {
      const res = await fetch(`https://example.com/users/${userId}`, { signal });
      return (await res.json()) as User;
    },
    staleTime: 30_000,
  });

function HeaderAvatar(props: { userId: () => string }) {
  const user = useQuery(() => userOptions(props.userId()));

  return (
    <If when={user()} else={<Text>Avatar: ...</Text>}>
      {(u) => <Text>Avatar: {u().name}</Text>}
    </If>
  );
}

function ProfileCard(props: { userId: () => string }) {
  const queryClient = useQueryClient();
  const user = useQuery(() => userOptions(props.userId()));

  // DataTag 根据 userOptions(...).queryKey 自动推导返回类型为 `User | undefined`
  const cached = () => queryClient.getQueryData(userOptions(props.userId()).queryKey);

  return (
    <If when={user()} else={<Text>Loading profile...</Text>}>
      {(u) => (
        <View>
          <Text>
            {u().name} ({u().role})
          </Text>
          <Text>Cached id: {cached()?.id ?? "none"}</Text>
        </View>
      )}
    </If>
  );
}
```

### 示例 2 — 无闪烁筛选 / Tab / 搜索切换（`keepPreviousData` + `{ signal }`）

将 `placeholderData: keepPreviousData` 与 `queryFn: async ({ signal }) => ...` 搭配使用。切换 Tab 或搜索关键字时，旧数据继续保留在屏幕上避免回退到骨架屏闪烁，`<If when={issues.isPlaceholderData()}>` 可展示轻量刷新提示，同时被新请求替代的旧请求会通过 `signal` 自动取消：

```tsx
import { Text, View, signal } from "nsh";
import { keepPreviousData, useQuery } from "tanstack-query-nsh";

interface Issue {
  id: number;
  title: string;
  state: "open" | "closed";
}

function IssueBrowser() {
  const tab = signal<"open" | "closed">("open");
  const search = signal("");

  const issues = useQuery(() => ({
    queryKey: ["issues", tab(), search()] as const,
    queryFn: async ({ signal }): Promise<Issue[]> => {
      const params = new URLSearchParams({ state: tab(), q: search() });
      const res = await fetch(`https://example.com/issues?${params}`, { signal });
      return (await res.json()) as Issue[];
    },
    placeholderData: keepPreviousData,
  }));

  return (
    <View>
      <View>
        <Text onPress={() => tab.set("open")}>Open</Text>
        <Text onPress={() => tab.set("closed")}>Closed</Text>
        <Text onPress={() => search.set("race")}>Filter: race</Text>
        <Text onPress={() => search.set("")}>Clear filter</Text>
      </View>

      <If when={issues.isPlaceholderData()}>
        <Text>Refreshing results...</Text>
      </If>

      <If when={issues()} else={<Text>Loading issues...</Text>}>
        {(items) => (
          <Each of={items()} key={(item) => item.id}>
            {(issue) => (
              <Text>
                #{issue().id} [{issue().state}] {issue().title}
              </Text>
            )}
          </Each>
        )}
      </If>
    </View>
  );
}
```

### 示例 3 — 即时乐观更新 + 失败自动回滚（`useMutation` + `setQueryData`）

由于变更结果上的每个字段都是绑定好上下文的 `Accessor` 或方法，直接解构 `const { mutate, isPending } = useMutation(...)` 依然保持完整响应式追踪。在 `onMutate` 中先取消进行中的查询、保存缓存快照并写入乐观数据，在 `onError` 自动回滚，最后在 `onSettled` 触发失效重载：

```tsx
import { Text } from "nsh";
import { useMutation, useQueryClient } from "tanstack-query-nsh";

function RenamePostButton(props: { id: () => number; nextTitle: string }) {
  const queryClient = useQueryClient();

  const { mutate, isPending } = useMutation(() => ({
    mutationKey: ["rename-post", props.id()] as const,
    mutationFn: async (title: string): Promise<Post> => {
      const res = await fetch(`https://example.com/posts/${props.id()}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title }),
      });
      if (!res.ok) throw new Error("Failed to rename post");
      return (await res.json()) as Post;
    },
    onMutate: async (title) => {
      const key = postOptions(props.id()).queryKey;
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData(key);
      if (previous) {
        queryClient.setQueryData(key, { ...previous, title });
      }
      return { key, previous };
    },
    onError: (_err, _title, context) => {
      if (context?.previous) {
        queryClient.setQueryData(context.key, context.previous);
      }
    },
    onSettled: (_data, _err, _vars, context) => {
      if (context) {
        return queryClient.invalidateQueries({ queryKey: context.key });
      }
    },
  }));

  return (
    <Text onPress={() => mutate(props.nextTitle)}>
      {isPending() ? "Saving..." : "Rename post"}
    </Text>
  );
}
```

### 示例 4 — 告别嵌套 `effect` 瀑布流的依赖查询（`skipToken`）

当下游查询依赖上游查询的结果时，无需手写嵌套 `effect()`，直接传入 `skipToken` 即可。TypeScript 会保持参数类型严格收窄，并在 `orgId` 就绪的一瞬间自动触发下游请求：

```tsx
import { Text, View } from "nsh";
import { skipToken, useQuery } from "tanstack-query-nsh";

interface Session {
  userId: string;
  orgId: string;
}

interface Project {
  id: string;
  name: string;
}

async function fetchSession(signal: AbortSignal): Promise<Session> {
  const res = await fetch("https://example.com/session", { signal });
  return (await res.json()) as Session;
}

async function fetchOrgProjects(orgId: string, signal: AbortSignal): Promise<Project[]> {
  const res = await fetch(`https://example.com/orgs/${orgId}/projects`, { signal });
  return (await res.json()) as Project[];
}

function OrgProjects() {
  const session = useQuery(() => ({
    queryKey: ["session"] as const,
    queryFn: ({ signal }) => fetchSession(signal),
  }));

  const projects = useQuery(() => {
    const orgId = session()?.orgId;
    return {
      queryKey: ["projects", orgId] as const,
      queryFn: orgId ? ({ signal }) => fetchOrgProjects(orgId, signal) : skipToken,
    };
  });

  return (
    <View>
      <If when={session()} else={<Text>Signing in...</Text>}>
        {(s) => <Text>Org: {s().orgId}</Text>}
      </If>

      <If when={projects()} else={<Text>Waiting for org projects...</Text>}>
        {(list) => (
          <Each of={list()} key={(p) => p.id}>
            {(project) => <Text>Project: {project().name}</Text>}
          </Each>
        )}
      </If>
    </View>
  );
}
```

### 示例 5 — 分页与无限滚动列表（`infiniteQueryOptions` + `useInfiniteQuery`）

将 `infiniteQueryOptions` / `useInfiniteQuery` 与 `nsh` 原生虚拟列表 `<List>` 结合（配合 `onLoadMore`、`refreshing` 与 `footer`），如果是非滚动的普通内联列表，也可直接配合 `<Each of={...}>`：

```tsx
import { List, Text, View } from "nsh";
import { infiniteQueryOptions, useInfiniteQuery } from "tanstack-query-nsh";

interface FeedItem {
  id: string;
  title: string;
}

interface FeedPage {
  items: FeedItem[];
  nextCursor: number | null;
}

const feedOptions = infiniteQueryOptions({
  queryKey: ["feed"] as const,
  initialPageParam: 0,
  queryFn: async ({ pageParam, signal }): Promise<FeedPage> => {
    const res = await fetch(`https://example.com/feed?cursor=${pageParam}`, { signal });
    return (await res.json()) as FeedPage;
  },
  getNextPageParam: (lastPage) => lastPage.nextCursor,
});

function ActivityFeed() {
  const feed = useInfiniteQuery(() => feedOptions);

  return (
    <If when={feed()} else={<Text>Loading feed...</Text>}>
      {(data) => (
        <List
          each={data().pages.flatMap((page) => page.items)}
          keyExtractor={(item) => item.id}
          style={{ flex: 1 }}
          refreshing={feed.isRefetching()}
          onRefresh={() => feed.refetch()}
          onLoadMore={() => {
            if (feed.hasNextPage() && !feed.isFetchingNextPage()) {
              feed.fetchNextPage();
            }
          }}
          footer={() => (
            <View>
              <If when={feed.hasNextPage()} else={<Text>End of feed</Text>}>
                <Text onPress={() => feed.fetchNextPage()}>
                  {feed.isFetchingNextPage() ? "Loading more..." : "Load more"}
                </Text>
              </If>
            </View>
          )}
        >
          {(item) => <Text>{item().title}</Text>}
        </List>
      )}
    </If>
  );
}
```

### 示例 6 — 并行聚合仪表盘与全局同步指示器（`useQueries` `combine` + `useIsFetching` / `useMutationState`）

通过 `useQueries` + `combine` 并发订阅异构查询元组（内置 `replaceEqualDeep` 结构共享，聚合结果无变化时不触发多余更新），并使用 `useIsFetching()` 和 `useMutationState()` 在全局顶栏实时显示同步状态：

```tsx
import { Text, View } from "nsh";
import { useIsFetching, useMutationState, useQueries } from "tanstack-query-nsh";

function DashboardHeader(props: { userId: () => string }) {
  const summary = useQueries(() => ({
    queries: [
      userOptions(props.userId()),
      {
        queryKey: ["unread-count", props.userId()] as const,
        queryFn: async ({ signal }): Promise<number> => {
          const res = await fetch(`https://example.com/users/${props.userId()}/unread`, { signal });
          const body = (await res.json()) as { count: number };
          return body.count;
        },
      },
    ] as const,
    combine: ([user, unread]) => ({
      name: user()?.name ?? "...",
      unread: unread() ?? 0,
      isPending: user.isPending() || unread.isPending(),
    }),
  }));

  return (
    <If when={!summary().isPending} else={<Text>Loading dashboard...</Text>}>
      <Text>
        Dashboard: {summary().name} ({summary().unread} unread)
      </Text>
    </If>
  );
}

function GlobalSyncBar() {
  const fetchingCount = useIsFetching();
  const pendingRenames = useMutationState(() => ({
    filters: { mutationKey: ["rename-post"], status: "pending" },
    select: (mutation) => String(mutation.state.variables ?? ""),
  }));

  return (
    <View>
      <If when={fetchingCount() > 0}>
        <Text>Syncing ({fetchingCount()})...</Text>
      </If>
      <If when={pendingRenames().length > 0}>
        <Text>Saving: {pendingRenames().join(", ")}</Text>
      </If>
    </View>
  );
}
```

### 示例 7 — 声明式错误恢复（`<ErrorBoundary>` + `throwOnError`）与假值数据（`0`）

开启 `throwOnError: true` 后，查询或变更错误会直接抛给 `nsh` 的 `<ErrorBoundary fallback={(err, reset) => ...}>`；对于 `0`、`""`、`false`、`null` 等合法假值响应，请使用 `<If when={query.isSuccess()}>` 进行渲染守卫：

```tsx
import { ErrorBoundary, Text, View } from "nsh";
import { useQuery } from "tanstack-query-nsh";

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

function SafePostPanel(props: { id: () => number }) {
  return (
    <View>
      <ErrorBoundary
        fallback={(err, reset) => (
          <Text onPress={reset}>
            Error: {err instanceof Error ? err.message : String(err)} (tap to retry)
          </Text>
        )}
      >
        <PostScreen id={props.id} />
      </ErrorBoundary>
      <UnreadBadge />
    </View>
  );
}
```

> 以上核心交互示例均已挂载并在 [`test/docs-readme.test.tsx`](./test/docs-readme.test.tsx) 中通过测试（`bun run test`）。

---

## 为什么采用可调用 `Accessor` 而非 `Proxy`（细粒度性能设计）

在 `@tanstack/solid-query` 中，`useQuery` 借助 `solid-js/store` 的 `Proxy` 让模板中读取 `query.data` 时自动订阅 `"data"` 字段。而在 `nsh` 中并不存在 `solid-js/store`——普通对象属性读取（`obj.prop`）永远是静态的，原生响应式原语是可调用的 `Accessor` 函数（例如 `signal()`、`computed()`、`resource()`）。

因此，`tanstack-query-nsh` 没有使用黑盒 `Proxy` 包装，而是通过 **可调用 `Accessor` 外观**（`createReactiveResult`）带来三项直接收益：

1. **按字段惰性分配信号**：调用 `post()` 即读取 `"data"` 信号（`post.data === post` 为同一函数引用）。组件从未读取的字段（如 `post.dataUpdatedAt()`、`post.failureCount()`）**不会**创建任何 `nsh` `signal`，也不会注册进 `observer.trackProp(...)`。
2. **精确到字段的批量更新**：Observer 通知到达时，`createReactiveResult` 会在 `nsh` 的 `batch()` 内对已激活字段逐一执行 `Object.is` 比较——后台 `refetch()` 让 `isFetching()` 变为 `true` 时，**不会**触发只读取了 `post()` 的副作用或界面绑定。
3. **彻底消除解构失效陷阱**：`useQuery` / `useInfiniteQuery` / `useMutation` 返回对象上的所有属性与操作方法都已绑定实例上下文，因此 `const { data, isPending } = query` 与 `const { mutate, isPending } = mutation` 可放心解构且 100% 保持响应式。

---

## 上游 `@tanstack/solid-query` v5 与 `tanstack-query-nsh` 特性对照

`tanstack-query-nsh` 与 `@tanstack/solid-query` v5 的函数式选项输入（`() => options`、可选 `() => queryClient`）、Hooks 命名（`use*` 与 `create*` 别名）、选项工厂（`queryOptions`、`infiniteQueryOptions`、`mutationOptions`）、缓存状态 Hooks（`useIsFetching`、`useIsMutating`、`useMutationState`）、`QueryClientProvider` / `IsRestoringProvider` 及 `@tanstack/query-core` 重导出保持一致，并针对 `nsh` 0.8.0 做了如下明确适配：

| 特性维度 | 上游 `@tanstack/solid-query` v5 | `tanstack-query-nsh` (`nsh` 0.8.0) | 状态与说明 |
| --- | --- | --- | --- |
| 条件渲染 | `<Show>`（来自 `solid-js`） | `<If when={...} else={...}>{(val) => ...}</If>` | **已支持**（`nsh` 编译器全局组件，定义于 `globals.d.ts`，可将 `val` 收窄为 `() => NonNullable<T>`）；无 `<Show>` |
| 列表渲染 | `<For>` / `<Index>`（来自 `solid-js`） | `<Each of={...}>`（全局）或 `<List each={...}>`（来自 `"nsh"`） | **已支持**（`Each` 为全局编译器组件；`<List>` 为 `"nsh"` 导出的原生虚拟列表） |
| 错误边界 | `<ErrorBoundary>` + `throwOnError` | `<ErrorBoundary fallback={(err, reset) => ...}>` + `throwOnError` | **已支持**（由 `"nsh"` 导出，可捕获组件体、绑定、effect 与监听器内同步抛出的异常） |
| 查询结果访问 | `createStore` `Proxy` getter（`q.data`、`q.isPending`） | 可调用 `Accessor`：`q()` / `q.data()`、`q.isPending()`、`q.error()` 等 | **刻意适配**：`nsh` 无 `solid-js/store`（`obj.prop` 为静态读取）；对齐 `nsh` 原生 `resource()`，支持安全解构，并通过 `observer.trackProp` 惰性分配信号 |
| `useQueries` 返回值 | 响应式数组 `Proxy`（`queries[0].data`）或 `combine` 对象 | `Accessor<TCombinedResult>`（`queries()[0]()`、`queries()[0].isPending()`、`combined().sum`） | **刻意适配**：无整数组 `Proxy`；每个槽位保持稳定函数引用与独立信号隔离 |
| `<Suspense>` 与 `suspense` 选项 | Solid `<Suspense>` + 已废弃的 `suspense?: boolean` | 不支持；请使用 `<If when={q()} else={<Skeleton />}>` | **`nsh` 0.8.0 中不存在**：`.nsh/types` 中无 `Suspense` 声明；加载态请用 `<If>`，错误态请用 `<ErrorBoundary>` |
| `<Switch>` / `<Match>` | `<Switch><Match when={...}>`（来自 `solid-js`） | 不支持；请嵌套 `<If>` 或使用条件 JSX 表达式 | **`nsh` 0.8.0 中不存在**：`.nsh/types` 中无 `Switch` / `Match` 声明 |
| `reconcile` 选项 | Solid store `reconcile` 字符串/函数选项 | 原生 `@tanstack/query-core` `structuralSharing` | **`nsh` 0.8.0 中不存在**：无 `solid-js/store`；`query-core` 的结构共享会保留未变对象引用，同时按字段 `Object.is` 跳过无效更新 |
| `deferStream` 选项 | Solid SSR 流式传输刷新控制 | 不适用（已省略） | **`nsh` 中不存在**：`nsh` 面向客户端 Web 与 LLRT 原生运行时 |
| 原生 LLRT 运行时 | 常规浏览器 `typeof window` 检测 | `installQueryRuntime()` 设置 `setIsServer(() => false)`、`batch`、`lifecycle()`、`network()` | **针对 `nsh` 适配**：确保 `typeof window === "undefined"` 时 `staleTime`、`gcTime`、聚焦和网络重连依然生效 |

---

## API 一览

| 导出符号 | 说明 |
| --- | --- |
| `QueryClientProvider`, `QueryClientContext`, `useQueryClient` | 在组件树中提供并获取响应式 `QueryClient`。 |
| `IsRestoringProvider`, `useIsRestoring` | 在持久化缓存恢复期间暂停自动请求与订阅更新。 |
| `createBaseQuery` / `useBaseQuery` | 驱动 `useQuery` 与 `useInfiniteQuery` 的底层 Observer 核心。 |
| `useQuery` / `createQuery` | 返回可调用 `Accessor` `q()`（`TData \| undefined` 或收窄后的 `TData`），附带惰性 `()` 状态方法（`q.isPending()`、`q.isPlaceholderData()`、`q.error()` 等）与 `q.refetch`。 |
| `useInfiniteQuery` / `createInfiniteQuery` | 无限分页查询 Hook，共享 `createBaseQuery`，提供 `hasNextPage()`、`isFetchingNextPage()`、`fetchNextPage`、`fetchPreviousPage` 等。 |
| `useMutation` / `createMutation` | 返回可调用 `Accessor` `m()`，附带惰性状态访问器（`m.isPending()`、`m.variables()`、`m.error()` 等）及已绑定上下文的 `mutate`、`mutateAsync`、`reset`。 |
| `useQueries` / `createQueries` | 返回 `Accessor<TCombinedResult>`，支持异构查询元组、逐槽位信号隔离与带结构共享的 `combine`。 |
| `useIsFetching` / `createIsFetching` | 响应式 `Accessor<number>`，统计匹配筛选条件且正在请求中的查询数量。 |
| `useIsMutating` / `createIsMutating` | 响应式 `Accessor<number>`，统计匹配筛选条件且处于 pending 状态的变更数量。 |
| `useMutationState` / `createMutationState` | 响应式 `Accessor<TResult[]>`，按筛选条件投影 `MutationCache` 中的变更记录。 |
| `queryOptions`, `infiniteQueryOptions`, `mutationOptions` | 类型安全的选项构造辅助函数，完整保留 `DataTag` 缓存键值推导。 |
| `installQueryRuntime` | 幂等配置 `@tanstack/query-core` 的 `nsh` 运行时管理器（随库导入自动执行）。 |
| `* from "@tanstack/query-core"` | 标准核心导出（`QueryClient`、`QueryCache`、`MutationCache`、`keepPreviousData`、`skipToken` 等）。 |

---

## 本地开发与验证

```sh
bun install --frozen-lockfile
bun run check        # 构建 dist/，执行 nsh check + tsc --noEmit，并运行 nsh test
bun run smoke:dist   # 在真实挂载的 nsh 测试中验证打包产物 ./dist/index.js
```

## 开源协议

[MIT](./LICENSE)
