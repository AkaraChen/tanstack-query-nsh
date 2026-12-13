[← README](../../README.md) · [Cookbook](./README.md) · **Recipe 01** · [简体中文](../zh-CN/cookbook/01-shared-query-options.md)

# Recipe 01 — Shared `queryOptions` & Zero-Fetch Deduplication

Define `userOptions(userId)` once with `queryOptions`. Mounting both `<HeaderAvatar />` and `<ProfileCard />` for the same `userId` triggers **1** network request, shares the `QueryCache` entry, and preserves `DataTag` type inference on `queryClient.getQueryData(...)`.

```tsx
import { Text, View } from "nsh";
import { queryOptions, useQuery, useQueryClient } from "tanstack-query-nsh";

interface User {
  id: string;
  name: string;
  role: string;
}

const userOptions = (userId: string) =>
  queryOptions({
    queryKey: ["user", userId] as const,
    queryFn: async ({ signal }): Promise<User> => {
      const res = await fetch(`https://example.com/users/${userId}`, { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as User;
    },
    staleTime: 30_000,
  });

function HeaderAvatar(props: { userId: () => string }) {
  const user = useQuery(() => userOptions(props.userId()));

  return (
    <If when={user()} else={<Text>Avatar: ...</Text>}>
      {(u) => <Text>Avatar: {u().name}</Text>}
    </If>
  );
}

function ProfileCard(props: { userId: () => string }) {
  const queryClient = useQueryClient();
  const user = useQuery(() => userOptions(props.userId()));

  // DataTag infers `User | undefined` directly from `userOptions(...).queryKey`
  const cached = () => queryClient.getQueryData(userOptions(props.userId()).queryKey);

  return (
    <If when={user()} else={<Text>Loading profile...</Text>}>
      {(u) => (
        <View>
          <Text>
            {u().name} ({u().role})
          </Text>
          <Text>Cached id: {cached()?.id ?? "none"}</Text>
        </View>
      )}
    </If>
  );
}
```

## Key Takeaways

- **Single source of truth**: `queryOptions` couples `queryKey`, `queryFn`, and `staleTime` so every consumer reads and invalidates the exact same cache key.
- **Zero manual type assertions on cache reads**: `DataTag<TQueryKey, TQueryFnData>` carries the `User` type through `queryKey` straight into `getQueryData` and `setQueryData`.
- **Automatic sibling deduplication**: Both components subscribe to the same cache observer and only fire one fetch when mounted together or while `staleTime` is active.

---

[← Cookbook Index](./README.md) · [Next: Recipe 02 — Flicker-Free Filtering →](./02-flicker-free-filtering.md)
