[← README](../../../README.zh-CN.md) / [实战指南](../../../README.zh-CN.md#文档与实战指南) · [English](../../cookbook/07-error-boundary-and-falsy-data.md) · **简体中文**

# 示例 7 — 声明式错误恢复（`<ErrorBoundary>` + `throwOnError`）与假值数据（`0`）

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

> 本示例核心模式已在 [`test/docs-readme.test.tsx`](../../../test/docs-readme.test.tsx) 中挂载验证（`bun run test`）。

---

[← 上一篇：示例 6 — 并行聚合仪表盘与全局同步指示器](./06-parallel-and-global-sync.md) · [下一篇：架构设计与特性对照 →](../architecture-and-parity.md)
