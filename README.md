# tanstack-query-nsh

[![npm version](https://img.shields.io/npm/v/tanstack-query-nsh)](https://www.npmjs.com/package/tanstack-query-nsh)
[![CI](https://github.com/AkaraChen/tanstack-query-nsh/actions/workflows/ci.yml/badge.svg)](https://github.com/AkaraChen/tanstack-query-nsh/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/LICENSE)
![TypeScript / ESM](https://img.shields.io/badge/TypeScript-ESM-3178C6)

**English** · [简体中文](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/README.zh-CN.md)

Fine-grained [`@tanstack/query-core`](https://tanstack.com/query) v5 bindings for [Native Shell (`nsh`)](https://nsh.dev) across Web and LLRT native runtimes—aligned with [`@tanstack/solid-query`](https://tanstack.com/query/latest/docs/framework/solid/overview) v5 reactive thunks (`() => options`) and built around native `nsh` callable `Accessor` signals.

- **Callable `Accessor` results (`post()`, `post.isPending()`)**: Zero `Proxy`, safe destructuring (`const { mutate, isPending } = useMutation(...)`), and lazy per-field `nsh` signal allocation paired with `observer.trackProp`.
- **Automatic `nsh` runtime bridge**: `installQueryRuntime()` automatically wires `batch`, `lifecycle()` (`"active"` focus refetching), `network().online` (reconnect recovery), and `setIsServer(() => false)`—keeping `staleTime`, `gcTime`, and background sync working even in windowless LLRT (`typeof window === "undefined"`).
- **Verified against real `nsh test` mounts**: Every pattern in this README is typechecked (`nsh check && tsc --noEmit`) and exercised in [`test/docs-readme.test.tsx`](./test/docs-readme.test.tsx).

## Table of Contents

- [The Chaos It Eliminates (Before vs. After)](#the-chaos-it-eliminates-before-vs-after)
- [Installation & `nsh` Ground Rules](#installation--nsh-ground-rules)
- [Real-World `nsh` Cookbook](#real-world-nsh-cookbook)
  - [Recipe 1 — Shared `queryOptions` & Zero-Fetch Deduplication](#recipe-1--shared-queryoptions--zero-fetch-deduplication)
  - [Recipe 2 — Flicker-Free Filter / Tab / Search Switching (`keepPreviousData` + `{ signal }`)](#recipe-2--flicker-free-filter--tab--search-switching-keeppreviousdata--signal)
  - [Recipe 3 — Instant Optimistic UI + Automatic Error Rollback (`useMutation` + `setQueryData`)](#recipe-3--instant-optimistic-ui--automatic-error-rollback-usemutation--setquerydata)
  - [Recipe 4 — Dependent Queries Without Nested `effect` Waterfalls (`skipToken`)](#recipe-4--dependent-queries-without-nested-effect-waterfalls-skiptoken)
  - [Recipe 5 — Paginated / Infinite Feeds (`infiniteQueryOptions` + `useInfiniteQuery`)](#recipe-5--paginated--infinite-feeds-infinitequeryoptions--useinfinitequery)
  - [Recipe 6 — Parallel Dashboard Aggregation & Global Sync Indicators (`useQueries` `combine` + `useIsFetching` / `useMutationState`)](#recipe-6--parallel-dashboard-aggregation--global-sync-indicators-usequeries-combine--useisfetching--usemutationstate)
  - [Recipe 7 — Declarative Error Recovery (`<ErrorBoundary>` + `throwOnError`) & Falsy Data (`0`)](#recipe-7--declarative-error-recovery-errorboundary--throwonerror--falsy-data-0)
- [Why Callable Accessors Instead of `Proxy` (Fine-Grained Performance)](#why-callable-accessors-instead-of-proxy-fine-grained-performance)
- [Upstream `@tanstack/solid-query` v5 vs `tanstack-query-nsh` Parity](#upstream-tanstacksolid-query-v5-vs-tanstack-query-nsh-parity)
- [API Reference](#api-reference)
- [Development & Verification](#development--verification)

---

## The Chaos It Eliminates (Before vs. After)

Managing async server state by hand with raw `signal()` and `effect()` starts simple and quickly turns into fragile race-condition plumbing. Switch a parameter quickly, mount two widgets that need the same record, or save an edit and every screen grows its own bespoke state machine.

### Without `tanstack-query-nsh` — Manual `signal` + `effect` Tangle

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
    props.reloadTick(); // Manual event-bus/counter dependency to trigger invalidation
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

And even after ~60 lines of boilerplate, that screen **still** lacks:
- **Cross-component deduplication**: mounting two widgets for the same post fires two identical requests.
- **Caching & SWR freshness**: navigating back refetches from scratch with a loading flash.
- **Retries, focus & reconnect sync**: temporary offline blips stay broken until the user forces a reload.
- **Type-safe cache synchronization**: mutations must thread `reloadTick` counters or custom event buses back into every consumer.

### With `tanstack-query-nsh` — ~15 Declarative Lines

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

### 7 Failure Modes Eliminated

| Failure Mode | Manual `signal` + `effect` | With `tanstack-query-nsh` |
| --- | --- | --- |
| **1. Stale-response races** | Hand-rolled `let seq = 0` + `AbortController` + cleanup checks on every screen | Automatic `AbortSignal` cancellation + query key isolation discards stale writes |
| **2. Duplicate sibling fetches** | Each mounted component runs its own `effect()` and fetches again | `QueryCache` deduplicates concurrent & fresh reads to **1** network request |
| **3. Impossible state combinations** | `loading`, `refreshing`, `error`, and `data` signals easily drift out of sync | `@tanstack/query-core` state machine guarantees mutually consistent status flags |
| **4. Forgotten focus & offline sync** | Stale screens stay frozen after app resume or network reconnection | `installQueryRuntime()` bridges `nsh` `lifecycle()` and `network()` automatically |
| **5. Manual cache invalidation plumbing** | Custom `reloadTick` props or fragile event buses after mutations | `invalidateQueries({ queryKey })` and `setQueryData` update every subscriber |
| **6. Whole-object re-render churn** | Writing one state object notifies every listener regardless of field read | Lazy per-property `nsh` signals + `observer.trackProp` notify only read fields |
| **7. Boilerplate & type-casting explosion** | ~60 lines of `try/catch/abort` per endpoint with loose error/cache typing | ~15 declarative lines with `DataTag` inference and `<If>` `NonNullable` narrowing |

---

## Installation & `nsh` Ground Rules

Install `tanstack-query-nsh` in your `nsh` TSX project (`nsh` `>=0.8.0` is supplied by the `nsh` CLI and runtime):

```sh
bun add tanstack-query-nsh
# or
npm install tanstack-query-nsh
```

> [!IMPORTANT]
> **Never install the unrelated `nsh` package from npm** (`npm install nsh` / `bun add nsh`).
> Native Shell's `"nsh"` module is resolved via `.nsh/types` and the `nsh` CLI/runtime (`tanstack-query-nsh` marks `"nsh": ">=0.8.0"` as `optional: true` in `peerDependenciesMeta` so package managers do not pull the unrelated npm package).

### 3 Ground Rules for `nsh`

1. **Component bodies run once.** Never branch with an early `if (...) return` inside a component body—always branch reactively in JSX with `<If when={...} else={...}>` and `<Each of={...}>` or `<List each={...}>`.
2. **Signals are read with `()` and written with `.set()` / `.update()`.** Call `post()`, `post.isPending()`, and `id()` to read; call `id.set(2)` or `id.update((n) => n + 1)` to write—never pass a value directly to an accessor to write it.
3. **Gate falsy values (`0`, `""`, `false`, `null`) with `query.isSuccess()`.** `<If when={query()}>` tests truthiness before narrowing the callback parameter to `() => NonNullable<TData>`. When `0`, `""`, `false`, or `null` is a valid server response, gate with `<If when={query.isSuccess()}>` instead.

### App Root Setup (`QueryClientProvider`)

Wrap your root tree in `<QueryClientProvider client={queryClient}>` once at mount:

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

## Real-World `nsh` Cookbook

### Recipe 1 — Shared `queryOptions` & Zero-Fetch Deduplication

Define `userOptions(userId)` once with `queryOptions`. Mounting both `<HeaderAvatar />` and `<ProfileCard />` for the same `userId` triggers **1** fetch, shares the cache entry, and preserves `DataTag` type inference on `queryClient.getQueryData(...)`:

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

  // DataTag infers `User | undefined` directly from `userOptions(...).queryKey`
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

### Recipe 2 — Flicker-Free Filter / Tab / Search Switching (`keepPreviousData` + `{ signal }`)

Pair `placeholderData: keepPreviousData` with `queryFn: async ({ signal }) => ...`. When the user switches tabs or edits a search query, the previous rows stay visible without flashing back to a loading skeleton, `<If when={issues.isPlaceholderData()}>` shows a subtle transition banner, and any superseded HTTP request is aborted automatically via `signal`:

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

### Recipe 3 — Instant Optimistic UI + Automatic Error Rollback (`useMutation` + `setQueryData`)

Every field on a mutation result is a bound `Accessor` or method, so destructuring `const { mutate, isPending } = useMutation(...)` keeps full fine-grained reactivity. Cancel in-flight refetches, snapshot the previous cache entry, update optimistically in `onMutate`, roll back in `onError`, and resync in `onSettled`:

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

### Recipe 4 — Dependent Queries Without Nested `effect` Waterfalls (`skipToken`)

When a downstream query depends on data from an upstream query, pass `skipToken` instead of disabling inside nested `effect()` calls. TypeScript keeps the inferred query parameters strictly typed and automatically fires the downstream fetch the instant `orgId` becomes available:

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

### Recipe 5 — Paginated / Infinite Feeds (`infiniteQueryOptions` + `useInfiniteQuery`)

Pair `infiniteQueryOptions` and `useInfiniteQuery` with `nsh`'s native virtualized `<List>` (using `onLoadMore`, `refreshing`, and `footer`)—or `<Each of={...}>` for non-scrolling inline sections:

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

### Recipe 6 — Parallel Dashboard Aggregation & Global Sync Indicators (`useQueries` `combine` + `useIsFetching` / `useMutationState`)

Run heterogeneous parallel queries with `useQueries` + `combine` (backed by `replaceEqualDeep` structural sharing so unchanged combined outputs do not trigger updates), and render an app-wide sync bar using `useIsFetching()` and `useMutationState()`:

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

### Recipe 7 — Declarative Error Recovery (`<ErrorBoundary>` + `throwOnError`) & Falsy Data (`0`)

Throw synchronous query errors straight to `nsh`'s `<ErrorBoundary fallback={(err, reset) => ...}>` with `throwOnError: true`, and handle falsy payloads such as `0`, `""`, `false`, or `null` using `<If when={query.isSuccess()}>`:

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

> All core showcase patterns above are mounted and verified in [`test/docs-readme.test.tsx`](./test/docs-readme.test.tsx) (`bun run test`).

---

## Why Callable Accessors Instead of `Proxy` (Fine-Grained Performance)

In `@tanstack/solid-query`, `useQuery` returns a `solid-js/store` `Proxy` so reading `query.data` inside tracked JSX subscribes to `"data"` automatically. In `nsh`, there is no `solid-js/store`—plain object property access (`obj.prop`) is always static, while callable `Accessor`s (`() => T`) are the native reactive primitive (`signal()`, `computed()`, `resource()`).

Instead of wrapping results in a magic `Proxy`, `tanstack-query-nsh` builds a **callable `Accessor` facade** (`createReactiveResult`) that gives you:

1. **Lazy per-field signal allocation**: Calling `post()` reads the `"data"` signal (aliased identically as `post.data === post`). Fields you never call—like `post.dataUpdatedAt()` or `post.failureCount()`—**never** allocate an `nsh` `signal` and are never added to `observer.trackProp(...)`.
2. **Surgical updates**: When the observer notifies, `createReactiveResult` runs inside `nsh`'s `batch()` and checks `Object.is` per materialized field—so a background `refetch()` that flips `isFetching()` to `true` does **not** re-run effects or JSX bindings that only read `post()`.
3. **Zero destructuring traps**: Every field on `useQuery` / `useInfiniteQuery` / `useMutation` is a bound `Accessor` or imperative method, so `const { data, isPending } = query` and `const { mutate, isPending } = mutation` remain 100% reactive.

---

## Upstream `@tanstack/solid-query` v5 vs `tanstack-query-nsh` Parity

`tanstack-query-nsh` aligns with `@tanstack/solid-query` v5's reactive thunk inputs (`() => options`, optional `() => queryClient`), hook names (`use*` and `create*` aliases), option factories (`queryOptions`, `infiniteQueryOptions`, `mutationOptions`), cache hooks (`useIsFetching`, `useIsMutating`, `useMutationState`), `QueryClientProvider` / `IsRestoringProvider`, and `@tanstack/query-core` re-exports—with the following explicit adaptations for `nsh` 0.8.0:

| Surface | Upstream `@tanstack/solid-query` v5 | `tanstack-query-nsh` (`nsh` 0.8.0) | Status & Reason |
| --- | --- | --- | --- |
| Conditional rendering | `<Show>` (from `solid-js`) | `<If when={...} else={...}>{(val) => ...}</If>` | **Present** (`nsh` compiler global in `globals.d.ts`, narrows `val` to `() => NonNullable<T>`); `<Show>` is **absent** |
| List rendering | `<For>` / `<Index>` (from `solid-js`) | `<Each of={...}>` (global) or `<List each={...}>` (from `"nsh"`) | **Present** (`Each` compiler global; `<List>` native virtualized list exported by `"nsh"`) |
| Error boundaries | `<ErrorBoundary>` + `throwOnError` | `<ErrorBoundary fallback={(err, reset) => ...}>` + `throwOnError` | **Present** (exported by `"nsh"`, catches synchronous errors inside component bodies, bindings, effects, and listeners) |
| Query result access | `createStore` `Proxy` getters (`q.data`, `q.isPending`) | Callable `Accessor` `q()` / `q.data()`, `q.isPending()`, `q.error()`, ... | **Intentional divergence**: `nsh` has no `solid-js/store` (`obj.prop` is static); matches `nsh`'s `resource()`, preserves reactive destructuring, and allocates signals lazily via `observer.trackProp` |
| `useQueries` return | Reactive `Array` `Proxy` (`queries[0].data`) or combined object | `Accessor<TCombinedResult>` (`queries()[0]()`, `queries()[0].isPending()`, `combined().sum`) | **Intentional divergence**: no whole-array `Proxy`; each slot retains stable function identity and per-slot signal isolation |
| `<Suspense>` & `suspense` option | Solid `<Suspense>` + deprecated `suspense?: boolean` | Not supported; use `<If when={q()} else={<Skeleton />}>` | **Absent in `nsh` 0.8.0**: zero declarations of `Suspense` in `.nsh/types`; use `<If>` for loading states and `<ErrorBoundary>` for errors |
| `<Switch>` / `<Match>` | `<Switch><Match when={...}>` (from `solid-js`) | Not supported; nest `<If>` / conditional JSX expressions | **Absent in `nsh` 0.8.0**: zero declarations of `Switch` / `Match` in `.nsh/types` |
| `reconcile` option | Solid store `reconcile` string/fn option | Native `@tanstack/query-core` `structuralSharing` | **Absent in `nsh` 0.8.0**: no `solid-js/store`; `query-core`'s structural sharing preserves references while per-signal `Object.is` skips unchanged field updates |
| `deferStream` option | Solid SSR streaming flush control | Not applicable (omitted) | **Absent in `nsh`**: `nsh` targets client Web and LLRT native runtimes |
| Native LLRT runtime | Standard browser `typeof window` check | `installQueryRuntime()` sets `setIsServer(() => false)`, `batch`, `lifecycle()`, `network()` | **Adapted for `nsh`**: keeps `staleTime`, `gcTime`, focus, and online transitions active when `typeof window === "undefined"` |

---

## API Reference

| Export | Description |
| --- | --- |
| `QueryClientProvider`, `QueryClientContext`, `useQueryClient` | Provides and resolves a reactive `QueryClient` across the component tree. |
| `IsRestoringProvider`, `useIsRestoring` | Defers query fetches/subscriptions while persisted cache restoration is active. |
| `createBaseQuery` / `useBaseQuery` | Shared observer core powering `useQuery` and `useInfiniteQuery`. |
| `useQuery` / `createQuery` | Callable `Accessor` `q()` (`TData \| undefined` or narrowed `TData`) with lazy `()` field accessors (`q.isPending()`, `q.isPlaceholderData()`, `q.error()`, ...) and `q.refetch`. |
| `useInfiniteQuery` / `createInfiniteQuery` | Infinite pagination query sharing `createBaseQuery` with `hasNextPage()`, `isFetchingNextPage()`, `fetchNextPage`, `fetchPreviousPage`, etc. |
| `useMutation` / `createMutation` | Callable `Accessor` `m()` with lazy status accessors (`m.isPending()`, `m.variables()`, `m.error()`, ...) plus bound `mutate`, `mutateAsync`, and `reset`. |
| `useQueries` / `createQueries` | Returns `Accessor<TCombinedResult>` supporting heterogeneous query tuples, per-slot signal isolation, and `combine` with structural sharing. |
| `useIsFetching` / `createIsFetching` | Reactive `Accessor<number>` of currently fetching queries matching filters. |
| `useIsMutating` / `createIsMutating` | Reactive `Accessor<number>` of currently pending mutations matching filters. |
| `useMutationState` / `createMutationState` | Reactive `Accessor<TResult[]>` projecting `MutationCache` entries matching filters. |
| `queryOptions`, `infiniteQueryOptions`, `mutationOptions` | Type-safe option factories preserving `DataTag` key inference. |
| `installQueryRuntime` | Idempotently configures `@tanstack/query-core` managers for `nsh` (called automatically on import). |
| `* from "@tanstack/query-core"` | Standard core exports (`QueryClient`, `QueryCache`, `MutationCache`, `keepPreviousData`, `skipToken`, etc.). |

---

## Development & Verification

```sh
bun install --frozen-lockfile
bun run check        # builds dist/, runs nsh check + tsc --noEmit, and runs nsh test
bun run smoke:dist   # validates the built ./dist/index.js bundle in a mounted nsh test
```

## License

[MIT](./LICENSE)
