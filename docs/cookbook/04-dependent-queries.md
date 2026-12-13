[← README](../../README.md) / [Cookbook](../../README.md#documentation--cookbook) · **English** · [简体中文](../zh-CN/cookbook/04-dependent-queries.md)

# Recipe 4 — Dependent Queries Without Nested `effect` Waterfalls (`skipToken`)

When a downstream query depends on data from an upstream query, pass `skipToken` instead of disabling inside nested `effect()` calls. TypeScript keeps the inferred query parameters strictly typed and automatically fires the downstream fetch the instant `orgId` becomes available:

```tsx
import { Text, View } from "nsh";
import { skipToken, useQuery } from "tanstack-query-nsh";

interface Session {
  userId: string;
  orgId: string;
}

interface Project {
  id: string;
  name: string;
}

async function fetchSession(signal: AbortSignal): Promise<Session> {
  const res = await fetch("https://example.com/session", { signal });
  return (await res.json()) as Session;
}

async function fetchOrgProjects(orgId: string, signal: AbortSignal): Promise<Project[]> {
  const res = await fetch(`https://example.com/orgs/${orgId}/projects`, { signal });
  return (await res.json()) as Project[];
}

function OrgProjects() {
  const session = useQuery(() => ({
    queryKey: ["session"] as const,
    queryFn: ({ signal }) => fetchSession(signal),
  }));

  const projects = useQuery(() => {
    const orgId = session()?.orgId;
    return {
      queryKey: ["projects", orgId] as const,
      queryFn: orgId ? ({ signal }) => fetchOrgProjects(orgId, signal) : skipToken,
    };
  });

  return (
    <View>
      <If when={session()} else={<Text>Signing in...</Text>}>
        {(s) => <Text>Org: {s().orgId}</Text>}
      </If>

      <If when={projects()} else={<Text>Waiting for org projects...</Text>}>
        {(list) => (
          <Each of={list()} key={(p) => p.id}>
            {(project) => <Text>Project: {project().name}</Text>}
          </Each>
        )}
      </If>
    </View>
  );
}
```

> Verified in [`test/docs-readme.test.tsx`](../../test/docs-readme.test.tsx) (`bun run test`).

---

[← Previous: Recipe 3 — Optimistic Mutations](./03-optimistic-mutations.md) · [Next: Recipe 5 — Infinite Feeds →](./05-infinite-feeds.md)
