[← README](../../README.md) · [Cookbook](./README.md) · **Recipe 02** · [简体中文](../zh-CN/cookbook/02-flicker-free-filtering.md)

# Recipe 02 — Flicker-Free Filter, Tab & Search Switching

Pair `placeholderData: keepPreviousData` with `queryFn: async ({ signal }) => ...`. When a user switches tabs or edits a search filter, previous rows stay on screen without flashing back to a loading skeleton, `<If when={issues.isPlaceholderData()}>` shows a subtle refresh indicator, and superseded requests are aborted automatically via `signal`.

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
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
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

## Key Takeaways

- **No skeleton flash between keys**: `keepPreviousData` keeps `issues()` populated with the last resolved list while the new key fetches in the background.
- **Explicit transition state**: `issues.isPlaceholderData()` only turns `true` when showing stale data for a different `queryKey`.
- **Built-in race cancellation**: Passing `signal` to `fetch` aborts superseded in-flight requests as soon as `tab()` or `search()` changes again.

---

[← Recipe 01: Shared `queryOptions`](./01-shared-query-options.md) · [Next: Recipe 03 — Optimistic Mutations →](./03-optimistic-mutations.md)
