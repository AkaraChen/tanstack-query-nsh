<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/AkaraChen/tanstack-query-nsh/main/docs/assets/hero-banner-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/AkaraChen/tanstack-query-nsh/main/docs/assets/hero-banner-light.png" />
    <img alt="tanstack-query-nsh — Fine-grained TanStack Query v5 for Native Shell" src="https://raw.githubusercontent.com/AkaraChen/tanstack-query-nsh/main/docs/assets/hero-banner-light.png" width="840" />
  </picture>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/tanstack-query-nsh"><img alt="npm version" src="https://img.shields.io/npm/v/tanstack-query-nsh?style=flat-square&color=D94F30&labelColor=24292F" /></a>
  <a href="https://github.com/AkaraChen/tanstack-query-nsh/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/AkaraChen/tanstack-query-nsh/ci.yml?style=flat-square&label=CI&labelColor=24292F" /></a>
  <a href="https://nsh.dev"><img alt="nsh 0.8+" src="https://img.shields.io/static/v1?label=nsh&message=0.8%2B&color=57606A&labelColor=24292F&style=flat-square" /></a>
  <img alt="TypeScript ESM" src="https://img.shields.io/badge/TypeScript-ESM-3178C6?style=flat-square&labelColor=24292F" />
  <a href="https://github.com/AkaraChen/tanstack-query-nsh/blob/main/LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-57606A?style=flat-square&labelColor=24292F" /></a>
</p>

<p align="center">
  <strong>English</strong> · <a href="https://github.com/AkaraChen/tanstack-query-nsh/blob/main/README.zh-CN.md">简体中文</a>
</p>

Fine-grained [`@tanstack/query-core`](https://tanstack.com/query) v5 bindings for [Native Shell (`nsh`)](https://nsh.dev) across Web and LLRT native runtimes—aligned with [`@tanstack/solid-query`](https://tanstack.com/query/latest/docs/framework/solid/overview) v5 reactive thunks (`() => options`) and built around native `nsh` callable `Accessor` signals.

- **Zero-`Proxy` callable `Accessor`s (`post()`, `post.isPending()`)**: Safe destructuring (`const { mutate, isPending } = useMutation(...)`) and lazy per-field `nsh` signal allocation paired with `observer.trackProp`.
- **Automatic `nsh` runtime bridge**: `installQueryRuntime()` wires `batch`, `lifecycle()` focus refetching, `network().online` reconnect recovery, and `setIsServer(() => false)`—keeping `staleTime` and `gcTime` active even in windowless LLRT.
- **Verified on real `nsh test` mounts**: Every pattern in these docs is typechecked (`nsh check && tsc --noEmit`) and exercised in [`test/docs-readme.test.tsx`](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/test/docs-readme.test.tsx).

## Before vs. After

Replace fragile `signal()` + `effect()` + `AbortController` + `let seq = 0` plumbing with ~15 declarative lines backed by `QueryCache` deduplication, `AbortSignal` cancellation, retries, and `DataTag` type inference:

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
<summary>Compare with manual <code>signal()</code> + <code>effect()</code> boilerplate (~60 lines, still missing caching, deduplication, retries &amp; focus sync)</summary>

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
    props.reloadTick(); // Manual counter/event-bus plumbing to trigger invalidation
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

Eliminates 7 recurring failure modes: **stale-response races**, **duplicate sibling fetches**, **impossible state combinations**, **forgotten focus/offline sync**, **manual invalidation buses**, **whole-object re-render churn**, and **loose cache typing**.

</details>

## Quick Start

```sh
bun add tanstack-query-nsh   # or: npm install tanstack-query-nsh
```

> [!IMPORTANT]
> **Never install the unrelated `nsh` package from npm** (`bun add nsh` / `npm install nsh`). Native Shell's `"nsh"` module is provided by the `nsh` CLI and `.nsh/types`.
>
> **Compatibility:** Tested on **nsh 0.8 and above**—and compatible with earlier `nsh` versions as well, as long as the core primitives (`signal`, `effect`, `batch`, `cleanup`, `createContext` / `useContext`, `lifecycle`, `network`) are available.

**3 `nsh` ground rules:** (1) Component bodies run once—branch in JSX with `<If>`, `<Each>`, and `<List>`, never early returns. (2) Read signals with `()` and write with `.set()` / `.update()`. (3) Gate valid falsy payloads (`0`, `""`, `false`, `null`) with `<If when={query.isSuccess()}>`.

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

## Zero-`Proxy` Architecture

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/AkaraChen/tanstack-query-nsh/main/docs/assets/architecture-zero-proxy-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/AkaraChen/tanstack-query-nsh/main/docs/assets/architecture-zero-proxy-light.svg" />
    <img alt="Zero-Proxy Lazy Signal Architecture" src="https://raw.githubusercontent.com/AkaraChen/tanstack-query-nsh/main/docs/assets/architecture-zero-proxy-light.svg" width="840" />
  </picture>
</p>

`createReactiveResult` allocates an `nsh` signal only for fields your component actually calls and batches observer updates with per-field `Object.is` checks—zero `Proxy` traps, zero wasted subscriptions. See [Architecture & Parity](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/architecture-and-parity.md) for the runtime bridge diagram and full `@tanstack/solid-query` v5 parity table.

## Documentation & Cookbook

| Guide | Topics Covered |
| --- | --- |
| [01 · Shared `queryOptions`](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/cookbook/01-shared-query-options.md) | Zero-fetch sibling deduplication & `DataTag` cache type inference |
| [02 · Flicker-Free Filtering](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/cookbook/02-keep-previous-data.md) | Tab/search switching with `keepPreviousData` & automatic `AbortSignal` |
| [03 · Optimistic Mutations](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/cookbook/03-optimistic-mutations.md) | Destructured `useMutation`, `setQueryData`, and automatic error rollback |
| [04 · Dependent Queries](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/cookbook/04-dependent-queries.md) | Chained fetches with `skipToken` without nested `effect()` waterfalls |
| [05 · Infinite Feeds](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/cookbook/05-infinite-feeds.md) | `infiniteQueryOptions` + `useInfiniteQuery` with virtualized `<List>` |
| [06 · Parallel & Global Sync](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/cookbook/06-parallel-and-global-sync.md) | `useQueries` `combine` structural sharing, `useIsFetching`, `useMutationState` |
| [07 · Error Recovery & Falsy Data](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/cookbook/07-error-boundary-and-falsy-data.md) | `<ErrorBoundary>` + `throwOnError` and gating `0` / `""` / `false` |
| [Architecture & Parity](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/architecture-and-parity.md) | Zero-`Proxy` design, `installQueryRuntime` bridge, Solid Query v5 parity |
| [API Reference](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/api-reference.md) | Complete index of hooks, providers, option factories, and core re-exports |

## Development & License

```sh
bun install --frozen-lockfile && bun run check && bun run smoke:dist
```

Licensed under [MIT](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/LICENSE).
