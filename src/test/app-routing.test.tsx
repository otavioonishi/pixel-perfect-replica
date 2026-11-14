import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
function matchedRouteId(path: string) {
  const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
  return router.matchRoutes(path).at(-1)?.routeId;
}

describe("App routing", () => {
  it("matches a page for / instead of falling back to not found", () => {
    expect(matchedRouteId("/")).not.toBe(rootRouteId);
  });

  it.each([
    ["/auth", "/auth"],
    ["/reset-password", "/reset-password"],
    ["/update-password", "/update-password"],
    ["/dashboard", "/_app/dashboard"],
    ["/devices", "/_app/devices"],
    ["/devices/abc", "/_app/devices/$id"],
    ["/connect", "/_app/connect"],
    ["/requests", "/_app/requests"],
    ["/activity", "/_app/activity"],
    ["/integrations", "/_app/integrations"],
    ["/settings", "/_app/settings"],
    ["/session/abc", "/_app/session/$id"],
  ])("matches %s to %s", (path, routeId) => {
    expect(matchedRouteId(path)).toBe(routeId);
  });
});
