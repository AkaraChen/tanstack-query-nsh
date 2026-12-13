[← README](../../README.md) · [Cookbook](./README.md) · **Recipe 03** · [简体中文](../zh-CN/cookbook/03-optimistic-mutations.md)

# Recipe 03 — Instant Optimistic UI & Automatic Error Rollback

Every field on a `useMutation` result is a bound `Accessor` or imperative method, so destructuring `const { mutate, isPending } = useMutation(...)` keeps full fine-grained reactivity. Cancel in-flight refetches, snapshot the previous cache entry, write the optimistic update in `onMutate`, roll back in `onError`, and resync in `onSettled`.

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

## Key Takeaways

- **Safe destructuring**: `isPending` stays a live reactive `Accessor<boolean>` and `mutate` stays bound to the current observer even after object destructuring.
- **Typed snapshots**: Returning `{ key, previous }` from `onMutate` passes the snapshot straight to `onError` and `onSettled` with full type safety.
- **Server authority on settle**: Returning `invalidateQueries(...)` from `onSettled` keeps `isPending()` true until the confirming refetch resolves.

---

[← Recipe 02: Flicker-Free Filtering](./02-flicker-free-filtering.md) · [Next: Recipe 04 — Dependent Queries →](./04-dependent-queries.md)
