<div align="center">

<img src="https://raw.githubusercontent.com/AkaraChen/tanstack-query-nsh/main/docs/assets/hero-banner.svg" alt="tanstack-query-nsh — Fine-grained TanStack Query v5 bindings for Native Shell" width="100%" />

[![npm latest](https://img.shields.io/npm/v/tanstack-query-nsh?style=flat-square&logo=npm&logoColor=white&color=CB3837)](https://www.npmjs.com/package/tanstack-query-nsh)
[![npm alpha](https://img.shields.io/npm/v/tanstack-query-nsh/alpha?label=npm%40alpha&style=flat-square&logo=npm&logoColor=white&color=F59E0B)](https://www.npmjs.com/package/tanstack-query-nsh/v/alpha)
[![CI](https://github.com/AkaraChen/tanstack-query-nsh/actions/workflows/ci.yml/badge.svg)](https://github.com/AkaraChen/tanstack-query-nsh/actions/workflows/ci.yml)
[![OIDC Provenance](https://img.shields.io/badge/OIDC_Provenance-SLSA_Provenance-10B981?style=flat-square&logo=githubactions&logoColor=white)](https://www.npmjs.com/package/tanstack-query-nsh)
<br />
![Native Shell](https://img.shields.io/badge/Native_Shell-nsh_%3E%3D0.8.0_%C2%B7_Web_%26_LLRT-0891B2?style=flat-square)
![TanStack Query Core](https://img.shields.io/badge/TanStack_Query_Core-v5-D97706?style=flat-square)
![Reactivity](https://img.shields.io/badge/Reactivity-Zero_Proxy_%C2%B7_Callable_Accessors-059669?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict_ESM-3178C6?style=flat-square&logo=typescript&logoColor=white)
[![License: MIT](https://img.shields.io/badge/License-MIT-475569?style=flat-square)](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/LICENSE)

<p><strong>English</strong> · <a href="https://github.com/AkaraChen/tanstack-query-nsh/blob/main/README.zh-CN.md">简体中文</a> · <a href="https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/cookbook/README.md">Cookbook</a> · <a href="https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/architecture-and-parity.md">Architecture &amp; Parity</a> · <a href="https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/api-reference.md">API Reference</a></p>

</div>

Fine-grained [`@tanstack/query-core`](https://tanstack.com/query) v5 bindings for [Native Shell (`nsh`)](https://nsh.dev) across Web and LLRT native runtimes—aligned with [`@tanstack/solid-query`](https://tanstack.com/query/latest/docs/framework/solid/overview) v5 reactive thunks (`() => options`) and native `nsh` callable `Accessor` signals.

- **Callable `Accessor` results (`post()`, `post.isPending()`)**: Zero `Proxy`, safe destructuring (`const { mutate, isPending } = useMutation(...)`), and lazy per-field `nsh` signal allocation paired with `observer.trackProp`.
- **Automatic `nsh` runtime bridge**: `installQueryRuntime()` wires `batch`, `lifecycle()` focus refetching, `network().online` reconnect recovery, and `setIsServer(() => false)`—so `staleTime`, `gcTime`, and sync work even in windowless LLRT.
- **Verified against real `nsh test` mounts**: Every core pattern is typechecked (`nsh check && tsc --noEmit`) and tested in [`test/docs-readme.test.tsx`](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/test/docs-readme.test.tsx).

## Why `tanstack-query-nsh`?

| Failure Mode | Manual `signal` + `effect` | With `tanstack-query-nsh` |
| --- | --- | --- |
| **1. Stale-response races** | Hand-rolled `let seq = 0` + `AbortController` guards per screen | Automatic `AbortSignal` cancellation + query key isolation |
| **2. Duplicate sibling fetches** | Each mounted widget runs its own `effect()` and fetches again | `QueryCache` deduplicates concurrent & fresh reads to **1** request |
| **3. Impossible state combos** | `loading`, `refreshing`, `error`, and `data` signals drift apart | `@tanstack/query-core` state machine guarantees consistent flags |
| **4. Forgotten focus & offline sync** | Stale screens stay frozen after app resume or reconnection | `installQueryRuntime()` bridges `lifecycle()` and `network()` automatically |
| **5. Manual invalidation plumbing** | Custom `reloadTick` props or event buses threaded everywhere | `invalidateQueries({ queryKey })` and `setQueryData` sync subscribers |
| **6. Whole-object re-render churn** | Updating one state object wakes every reader regardless of field | Lazy per-property `nsh` signals + `trackProp` notify only read fields |
| **7. Boilerplate & type drift** | ~60 lines of `try/catch/abort` per endpoint with loose cache types | ~15 declarative lines with `DataTag` inference & `<If>` narrowing |

<details>
<summary>Compare the ~60-line manual signal + effect code vs. ~15 lines with tanstack-query-nsh</summary>

**Without `tanstack-query-nsh` (manual `seq` + `AbortController` + 4 drifting signals):**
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

**With `tanstack-query-nsh` (typed, deduplicated, auto-aborted):**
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

## Installation & Quick Start

```sh
bun add tanstack-query-nsh
# or
npm install tanstack-query-nsh
```

> [!IMPORTANT]
> **Never install the unrelated `nsh` package from npm** (`npm install nsh` / `bun add nsh`). Native Shell resolves `"nsh"` via `.nsh/types` and the `nsh` CLI (`"nsh"` is marked `optional: true` in `peerDependenciesMeta`).

**3 `nsh` Ground Rules:** (1) Component bodies run once—branch in JSX with `<If>`, `<Each>`, and `<List>`, never early `if (...) return`. (2) Read signals with `()` and write with `.set()` / `.update()`. (3) Gate valid falsy payloads (`0`, `""`, `false`, `null`) with `<If when={query.isSuccess()}>`.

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

## Fine-Grained Architecture (Zero `Proxy`)

<img src="https://raw.githubusercontent.com/AkaraChen/tanstack-query-nsh/main/docs/assets/fine-grained-accessors.svg" alt="Lazy Per-Field Signal Isolation architecture without ES Proxy" width="100%" />

- **Lazy per-field signals**: `post()` reads `"data"` (`post.data === post`); uninvoked fields never allocate an `nsh` `signal` or call `observer.trackProp`.
- **Surgical batched updates**: Updates run inside `nsh` `batch()` with per-field `Object.is` checks, so `isFetching()` flipping never wakes `post()`-only readers.
- **Zero destructuring traps**: All fields and methods are bound—read the full design & `@tanstack/solid-query` v5 table in [Architecture & Parity](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/architecture-and-parity.md).

## Cookbook & Documentation Directory

| Topic | Summary | Link |
| --- | --- | --- |
| **Cookbook Index** | Overview & `nsh` ground rules for all 7 recipes | [docs/cookbook/README.md](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/cookbook/README.md) |
| **01 · Shared `queryOptions`** | Cross-widget zero-fetch deduping & `DataTag` type inference | [01-shared-query-options.md](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/cookbook/01-shared-query-options.md) |
| **02 · Flicker-Free Filtering** | Tab/search switching with `keepPreviousData` & `AbortSignal` | [02-flicker-free-filtering.md](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/cookbook/02-flicker-free-filtering.md) |
| **03 · Optimistic Mutations** | Destructured `useMutation`, `setQueryData`, and error rollback | [03-optimistic-mutations.md](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/cookbook/03-optimistic-mutations.md) |
| **04 · Dependent Queries** | Type-safe waterfall elimination using `skipToken` | [04-dependent-queries.md](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/cookbook/04-dependent-queries.md) |
| **05 · Infinite Feeds** | `infiniteQueryOptions` + `useInfiniteQuery` + `<List>` | [05-infinite-feeds.md](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/cookbook/05-infinite-feeds.md) |
| **06 · Parallel & Sync Bar** | `useQueries` (`combine`) + `useIsFetching` / `useMutationState` | [06-parallel-queries-and-sync-bar.md](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/cookbook/06-parallel-queries-and-sync-bar.md) |
| **07 · Errors & Falsy Data** | `<ErrorBoundary>` + `throwOnError` & guarding `0` / `""` / `false` | [07-error-boundaries-and-falsy-data.md](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/cookbook/07-error-boundaries-and-falsy-data.md) |
| **Architecture & Parity** | Callable accessors, LLRT bridge & `@tanstack/solid-query` parity | [docs/architecture-and-parity.md](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/architecture-and-parity.md) |
| **API Reference** | Full runtime exports, option helpers & TypeScript types | [docs/api-reference.md](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/docs/api-reference.md) |

## Development & License

```sh
bun install --frozen-lockfile
bun run check        # builds dist/, runs nsh check + tsc --noEmit, and runs nsh test
bun run smoke:dist   # validates the built ./dist/index.js bundle in a mounted nsh test
```

Licensed under [MIT](https://github.com/AkaraChen/tanstack-query-nsh/blob/main/LICENSE).
