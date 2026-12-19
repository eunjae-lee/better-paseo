import { expect, it, vi } from "vitest";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { replyAttachmentSearch, replyAttachmentSource } from "../../shared/reply-attachment";

vi.mock("../../server/update-check", () => ({
  createUpdateCheck: () => vi.fn(), startAutomaticUpdateCheck: () => () => {},
}));
vi.mock("../../server/tasks/register", () => ({ registerTasksServer: () => {} }));
vi.mock("../../server/translation/service", () => ({ registerTimelineTranslation: () => {} }));
vi.mock("../../server/turn-usage", () => ({ registerTurnUsageServer: () => {} }));

it("registers the Reply source search without reading another conversation", async () => {
  const { default: contribute } = await import("../../index.server");
  const handlers = new Map<string, (input: { query: string }, context: unknown) => unknown>();
  const server = {
    registerSettings: vi.fn(),
    handle: (contract: { name: string }, handler: (input: { query: string }, context: unknown) => unknown) => {
      handlers.set(contract.name, handler);
    },
  } as unknown as PluginServerContext;
  const cleanup = contribute(server);
  try {
    expect(replyAttachmentSource.search).toBe(replyAttachmentSearch);
    const search = handlers.get(replyAttachmentSearch.name)!;
    const context = new Proxy({}, { get: () => { throw new Error("Search must not access the host"); } });
    expect(replyAttachmentSearch.output.parse(await search({ query: "another chat" }, context))).toEqual({ items: [] });
  } finally { cleanup(); }
});
