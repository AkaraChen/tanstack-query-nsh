[← README](../../README.md) / [Cookbook](../../README.md#documentation--cookbook) · **English** · [简体中文](../zh-CN/cookbook/01-shared-query-options.md)

# Recipe 1 — Shared `queryOptions` & Zero-Fetch Deduplication

Define `userOptions(userId)` once with `queryOptions`. Mounting both `<HeaderAvatar />` and `<ProfileCard />` for the same `userId` triggers **1** fetch, shares the cache entry, and preserves `DataTag` type inference on `queryClient.getQueryData(...)`:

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

> Verified in [`test/docs-readme.test.tsx`](../../test/docs-readme.test.tsx) (`bun run test`).

---

[← README](../../README.md) · [Next: Recipe 2 — Flicker-Free Filtering →](./02-keep-previous-data.md)
