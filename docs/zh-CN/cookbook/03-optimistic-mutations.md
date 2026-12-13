[← README](../../../README.zh-CN.md) / [实战指南](../../../README.zh-CN.md#文档与实战指南) · [English](../../cookbook/03-optimistic-mutations.md) · **简体中文**

# 示例 3 — 即时乐观更新 + 失败自动回滚（`useMutation` + `setQueryData`）

由于变更结果上的每个字段都是绑定好上下文的 `Accessor` 或方法，直接解构 `const { mutate, isPending } = useMutation(...)` 依然保持完整响应式追踪。在 `onMutate` 中先取消进行中的查询、保存缓存快照并写入乐观数据，在 `onError` 自动回滚，最后在 `onSettled` 触发失效重载：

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

> 本示例核心模式已在 [`test/docs-readme.test.tsx`](../../../test/docs-readme.test.tsx) 中挂载验证（`bun run test`）。

---

[← 上一篇：示例 2 — 无闪烁筛选与搜索切换](./02-keep-previous-data.md) · [下一篇：示例 4 — 依赖查询（`skipToken`） →](./04-dependent-queries.md)
