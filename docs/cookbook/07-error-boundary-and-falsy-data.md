[← README](../../README.md) / [Cookbook](../../README.md#documentation--cookbook) · **English** · [简体中文](../zh-CN/cookbook/07-error-boundary-and-falsy-data.md)

# Recipe 7 — Declarative Error Recovery (`<ErrorBoundary>` + `throwOnError`) & Falsy Data (`0`)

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

> Verified in [`test/docs-readme.test.tsx`](../../test/docs-readme.test.tsx) (`bun run test`).

---

[← Previous: Recipe 6 — Parallel Aggregation & Global Sync](./06-parallel-and-global-sync.md) · [Next: Architecture & Parity →](../architecture-and-parity.md)
