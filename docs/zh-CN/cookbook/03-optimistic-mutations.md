[← 返回 README](../../../README.zh-CN.md) · [实战指南](./README.md) · **示例 03** · [English](../../cookbook/03-optimistic-mutations.md)

# 示例 03 — 即时乐观更新 + 失败自动回滚

由于变更结果上的每个字段都是绑定好上下文的 `Accessor` 或方法，直接解构 `const { mutate, isPending } = useMutation(...)` 依然保持完整响应式追踪。在 `onMutate` 中先取消进行中的查询、保存缓存快照并写入乐观数据，在 `onError` 自动回滚，最后在 `onSettled` 触发失效重载。

```tsx
import { Text } from "nsh";
import { queryOptions, useMutation, useQueryClient } from "tanstack-query-nsh";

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
  });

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

## 关键要点

- **解构完全安全**：解构出来的 `isPending` 依然是实时 `Accessor<boolean>`，`mutate` 也始终绑定当前 Observer 实例。
- **类型安全的回滚上下文**：`onMutate` 返回 `{ key, previous }` 后，`onError` 与 `onSettled` 都能直接获得完整类型推断的快照对象。
- **服务端最终一致性**：在 `onSettled` 中返回 `invalidateQueries(...)` 的 Promise，可确保 `isPending()` 保持到确认重拉完成为止。

---

[← 示例 02：无闪烁筛选与搜索](./02-flicker-free-filtering.md) · [下一篇：示例 04 — 依赖查询（`skipToken`） →](./04-dependent-queries.md)
