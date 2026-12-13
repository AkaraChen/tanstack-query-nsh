[← README](../../README.md) / [Cookbook](../../README.md#documentation--cookbook) · **English** · [简体中文](../zh-CN/cookbook/02-keep-previous-data.md)

# Recipe 2 — Flicker-Free Filter / Tab / Search Switching (`keepPreviousData` + `{ signal }`)

Pair `placeholderData: keepPreviousData` with `queryFn: async ({ signal }) => ...`. When the user switches tabs or edits a search query, the previous rows stay visible without flashing back to a loading skeleton, `<If when={issues.isPlaceholderData()}>` shows a subtle transition banner, and any superseded HTTP request is aborted automatically via `signal`:

```tsx
import { Text, View, signal } from "nsh";
import { keepPreviousData, useQuery } from "tanstack-query-nsh";

interface Issue {
  id: number;
  title: string;
  state: "open" | "closed";
}

function IssueBrowser() {
  const tab = signal<"open" | "closed">("open");
  const search = signal("");

  const issues = useQuery(() => ({
    queryKey: ["issues", tab(), search()] as const,
    queryFn: async ({ signal }): Promise<Issue[]> => {
      const params = new URLSearchParams({ state: tab(), q: search() });
      const res = await fetch(`https://example.com/issues?${params}`, { signal });
      return (await res.json()) as Issue[];
    },
    placeholderData: keepPreviousData,
  }));

  return (
    <View>
      <View>
        <Text onPress={() => tab.set("open")}>Open</Text>
        <Text onPress={() => tab.set("closed")}>Closed</Text>
        <Text onPress={() => search.set("race")}>Filter: race</Text>
        <Text onPress={() => search.set("")}>Clear filter</Text>
      </View>

      <If when={issues.isPlaceholderData()}>
        <Text>Refreshing results...</Text>
      </If>

      <If when={issues()} else={<Text>Loading issues...</Text>}>
        {(items) => (
          <Each of={items()} key={(item) => item.id}>
            {(issue) => (
              <Text>
                #{issue().id} [{issue().state}] {issue().title}
              </Text>
            )}
          </Each>
        )}
      </If>
    </View>
  );
}
```

> Verified in [`test/docs-readme.test.tsx`](../../test/docs-readme.test.tsx) (`bun run test`).

---

[← Previous: Recipe 1 — Shared `queryOptions`](./01-shared-query-options.md) · [Next: Recipe 3 — Optimistic Mutations →](./03-optimistic-mutations.md)
