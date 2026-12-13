[← 返回 README](../../../README.zh-CN.md) · [实战指南](./README.md) · **示例 07** · [English](../../cookbook/07-error-boundaries-and-falsy-data.md)

# 示例 07 — 声明式错误恢复与假值数据（`0`）

开启 `throwOnError: true` 后，查询错误会直接抛给 `nsh` 的 `<ErrorBoundary fallback={(err, reset) => ...}>`；对于 `0`、`""`、`false`、`null` 等合法假值响应，请使用 `<If when={query.isSuccess()}>` 进行渲染守卫。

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

  // 使用 .isSuccess() 而不是 unreadCount()，因为 `0` 在 <If when={...}> 中会被视为假值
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

## 关键要点

- **为什么假值响应必须用 `isSuccess()`**：`<If when={unreadCount()}>` 会按 JavaScript 真值判断条件，若返回 `0`、`""`、`false` 或 `null`，界面会一直停留在 `else={<Text>Loading...</Text>}`。
- **一键错误恢复**：点击回退文案触发 `reset()` 即可清空错误边界状态，重新挂载并重试 `PostView`。

---

[← 示例 06：并行聚合与全局同步条](./06-parallel-queries-and-sync-bar.md) · [架构与特性对照 →](../architecture-and-parity.md)
