[← README](../../../README.zh-CN.md) / [实战指南](../../../README.zh-CN.md#文档与实战指南) · [English](../../cookbook/04-dependent-queries.md) · **简体中文**

# 示例 4 — 告别嵌套 `effect` 瀑布流的依赖查询（`skipToken`）

当下游查询依赖上游查询的结果时，无需手写嵌套 `effect()`，直接传入 `skipToken` 即可。TypeScript 会保持参数类型严格收窄，并在 `orgId` 就绪的一瞬间自动触发下游请求：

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

> 本示例核心模式已在 [`test/docs-readme.test.tsx`](../../../test/docs-readme.test.tsx) 中挂载验证（`bun run test`）。

---

[← 上一篇：示例 3 — 乐观更新与失败回滚](./03-optimistic-mutations.md) · [下一篇：示例 5 — 分页与无限滚动列表 →](./05-infinite-feeds.md)
