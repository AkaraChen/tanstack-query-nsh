[← README](../../README.md) · [Cookbook](./README.md) · **Recipe 07** · [简体中文](../zh-CN/cookbook/07-error-boundaries-and-falsy-data.md)

# Recipe 07 — Declarative Error Recovery & Falsy Data (`0`)

Propagate synchronous query errors straight to `nsh`'s `<ErrorBoundary fallback={(err, reset) => ...}>` with `throwOnError: true`, and gate valid falsy payloads such as `0`, `""`, `false`, or `null` using `<If when={query.isSuccess()}>`.

```tsx
import { ErrorBoundary, Text, View } from "nsh";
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
    throwOnError: true,
  });

function PostView(props: { id: () => number }) {
  const post = useQuery(() => postOptions(props.id()));

  return (
    <If when={post()} else={<Text>Loading post...</Text>}>
      {(data) => (
        <Text>
          Post #{data().id}: {data().title}
        </Text>
      )}
    </If>
  );
}

function UnreadBadge() {
  const unreadCount = useQuery(() => ({
    queryKey: ["unread-count"] as const,
    queryFn: async (): Promise<number> => 0,
  }));

  // Use .isSuccess() instead of unreadCount() because `0` is falsy in <If when={...}>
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
        <PostView id={props.id} />
      </ErrorBoundary>
      <UnreadBadge />
    </View>
  );
}
```

## Key Takeaways

- **Why `isSuccess()` matters for falsy payloads**: `<If when={unreadCount()}>` checks JavaScript truthiness before calling its render child, so `0`, `""`, `false`, or `null` would stay stuck on `else={<Text>Loading...</Text>}`.
- **Boundary recovery**: Tapping the fallback invokes `reset()`, clearing the error boundary state so `PostView` can re-mount and retry cleanly.

---

[← Recipe 06: Parallel Queries & Sync Bar](./06-parallel-queries-and-sync-bar.md) · [Architecture & Parity →](../architecture-and-parity.md)
