[← 返回 README](../../../README.zh-CN.md) · [实战指南](./README.md) · **示例 04** · [English](../../cookbook/04-dependent-queries.md)

# 示例 04 — 告别嵌套 `effect` 瀑布流的依赖查询

当下游查询依赖上游查询的结果时，无需手写嵌套 `effect()`，直接传入 `skipToken` 即可。TypeScript 会保持参数类型严格收窄，并在 `orgId` 就绪的一瞬间自动触发下游请求。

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

## 关键要点

- **无需非空断言**：使用 `skipToken` 门控后，`fetchOrgProjects(orgId, signal)` 中的 `orgId` 直接收窄为 `string`，无需 `orgId!`。
- **响应式函数自动重算**：`useQuery(() => ...)` 在计算函数内追踪 `session()?.orgId`，上游一旦返回即刻激活下游请求。

---

[← 示例 03：即时乐观更新与回滚](./03-optimistic-mutations.md) · [下一篇：示例 05 — 分页与无限滚动列表 →](./05-infinite-feeds.md)
