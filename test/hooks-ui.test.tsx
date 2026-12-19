import { expect, open, test } from "nsh/test";

const fixture = "./fixtures/query-ui.tsx";

test("useQuery deduplicates sibling observers, honors staleTime, keeps previous data, and switches clients", async () => {
  const app = await open(fixture, {
    width: 900,
    height: 900,
    clock: { time: 1000 },
  });

  await app.waitFor("text:q1:val:first");
  expect(app.shows("text:q2:val:first")).toBe(true);
  expect(app.shows("text:hasClient:true")).toBe(true);
  expect(app.shows("text:itemFetches:1")).toBe(true);
  expect(app.shows("text:childMounts:1")).toBe(true);
  expect(app.shows("text:activeClientTag:primary")).toBe(true);
  expect(app.shows("text:evalCounts:1,1,1,1")).toBe(true);

  // Within staleTime (10s): third observer hits cache with 0 extra fetches.
  await app.wait(3000);
  await app.press("text:Mount third");
  await app.waitFor("text:q3:val:first");
  expect(app.shows("text:itemFetches:1")).toBe(true);

  // Reactive queryKey switch keeps previous placeholder data while in-flight.
  await app.press("text:Switch second deferred");
  await app.waitFor("text:q1Placeholder:true");
  expect(app.shows("text:q1:val:first")).toBe(true);
  expect(app.shows("text:q1Fetching:true")).toBe(true);

  await app.press("text:Resolve second");
  await app.waitFor("text:q1:val:second");
  expect(app.shows("text:q1Placeholder:false")).toBe(true);

  // Switching QueryClient via reactive QueryClientProvider triggers fresh fetch on new client without remounting descendants.
  await app.press("text:Switch client");
  await app.waitFor("text:itemFetches:3");
  expect(app.shows("text:activeClientTag:secondary")).toBe(true);
  expect(app.shows("text:childMounts:1")).toBe(true);
});

test("useInfiniteQuery, useQueries, useMutation, useMutationState, ErrorBoundary, and IsRestoringProvider work end-to-end", async () => {
  const app = await open(fixture, {
    width: 900,
    height: 900,
    clock: { time: 1000 },
  });

  await app.waitFor("text:inf:p0-a,p0-b");
  expect(app.shows("text:infHasNext:true")).toBe(true);
  expect(app.shows("text:infFetches:1")).toBe(true);
  expect(app.shows("text:multi:q1+q2")).toBe(true);
  expect(app.shows("text:combined:c1+c2")).toBe(true);

  // Within QueryClient defaultOptions.queries.staleTime (10s): enabling a second infinite observer uses cache (0 extra fetch).
  await app.wait(2000);
  await app.press("text:Mount second inf");
  await app.waitFor("text:inf2Ok:true");
  expect(app.shows("text:infFetches:1")).toBe(true);

  await app.press("text:Fetch next page");
  await app.waitFor("text:inf:p0-a,p0-b|p1-c");
  expect(app.shows("text:infHasNext:false")).toBe(true);

  await app.press("text:Add q3");
  await app.waitFor("text:multi:q1+q2+q3");
  await app.waitFor("text:combined:c1+c2+c3");

  // Mutation optimistic update + useIsMutating + useMutationState + error rollback.
  expect(app.shows("text:mutState:idle")).toBe(true);
  await app.press("text:Start mutation");
  await app.waitFor("text:mutState:pending");
  expect(app.shows("text:optimistic:optimistic-name")).toBe(true);
  expect(app.shows("text:isMutatingCount:1")).toBe(true);
  expect(app.shows("text:pendingVars:optimistic-name")).toBe(true);

  await app.press("text:Reject mutation");
  await app.waitFor("text:mutState:error:save-rejected");
  expect(app.shows("text:optimistic:initial-name")).toBe(true);
  expect(app.shows("text:isMutatingCount:0")).toBe(true);
  expect(app.shows("text:pendingVars:none")).toBe(true);

  // Subsequent success mutation.
  await app.press("text:Start mutation");
  await app.waitFor("text:mutState:pending");
  await app.press("text:Resolve mutation");
  await app.waitFor("text:mutState:ok:saved-name");

  // IsRestoringProvider defers fetches until restoring flips false.
  await app.press("text:Mount while restoring");
  await app.waitFor("text:restoredFetching:false");
  expect(app.shows("text:restored:pending")).toBe(true);
  await app.press("text:Finish restore");
  await app.waitFor("text:restored:val:restored-item");

  // ErrorBoundary catches throwOnError on both query and mutation.
  await app.press("text:Trigger query error");
  await app.waitFor("text:queryBoundary:query-boom");
  await app.press("text:queryBoundary:query-boom");
  await app.waitFor("text:throwQuery:safe-ok");

  await app.press("text:Trigger throwing mutation");
  await app.waitFor("text:mutBoundary:mutation-boom");
});
