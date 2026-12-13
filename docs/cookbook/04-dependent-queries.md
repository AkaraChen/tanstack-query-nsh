[← README](../../README.md) · [Cookbook](./README.md) · **Recipe 04** · [简体中文](../zh-CN/cookbook/04-dependent-queries.md)

# Recipe 04 — Dependent Queries Without `effect` Waterfalls

When a downstream query depends on data from an upstream query, pass `skipToken` instead of disabling or nesting inside `effect()`. TypeScript keeps inferred parameters strictly non-nullable and fires the downstream fetch the instant `orgId` becomes available.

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
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as Session;
}

async function fetchOrgProjects(orgId: string, signal: AbortSignal): Promise<Project[]> {
  const res = await fetch(`https://example.com/orgs/${orgId}/projects`, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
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

## Key Takeaways

- **Type-safe gating**: `skipToken` eliminates non-null assertions (`orgId!`) or defensive runtime checks inside `fetchOrgProjects`.
- **Reactive thunk re-evaluation**: `useQuery(() => ...)` reads `session()?.orgId` inside its tracked computation, so resolving `session()` immediately activates `projects`.

---

[← Recipe 03: Optimistic Mutations](./03-optimistic-mutations.md) · [Next: Recipe 05 — Infinite Feeds →](./05-infinite-feeds.md)
