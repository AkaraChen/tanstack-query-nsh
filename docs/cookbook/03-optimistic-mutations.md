[← README](../../README.md) / [Cookbook](../../README.md#documentation--cookbook) · **English** · [简体中文](../zh-CN/cookbook/03-optimistic-mutations.md)

# Recipe 3 — Instant Optimistic UI + Automatic Error Rollback (`useMutation` + `setQueryData`)

Every field on a mutation result is a bound `Accessor` or method, so destructuring `const { mutate, isPending } = useMutation(...)` keeps full fine-grained reactivity. Cancel in-flight refetches, snapshot the previous cache entry, update optimistically in `onMutate`, roll back in `onError`, and resync in `onSettled`:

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

> Verified in [`test/docs-readme.test.tsx`](../../test/docs-readme.test.tsx) (`bun run test`).

---

[← Previous: Recipe 2 — Flicker-Free Filtering](./02-keep-previous-data.md) · [Next: Recipe 4 — Dependent Queries (`skipToken`) →](./04-dependent-queries.md)
