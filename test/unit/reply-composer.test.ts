import { describe, expect, it, vi } from "vitest";
import { PluginAttachmentItemSchema } from "@getpaseo/plugin";
import { installReplyAction, type ReplyComposer } from "../../client/reply-composer";
import { MAX_REPLY_CODE_POINTS, replyAttachment, replyAttachmentSource } from "../../shared/reply-attachment";

const target = { hostId: "local", agentId: "chat-a", replyAt: 1234, text: "First answer.\n**Keep this Markdown.**" };
const issue = { sourceId: "issues", item: { ...replyAttachment(target), id: "issue-1", title: "An issue" } };

function composer() {
  const state = {
    prompt: "My existing draft",
    attachments: [issue],
    nativeAttachments: ["photo.png"],
  };
  const api: ReplyComposer = {
    context: "agent",
    get attachments() { return state.attachments; },
    addAttachment(input) { state.attachments = [...state.attachments, input]; },
    removeAttachment({ sourceId, itemId }) {
      state.attachments = state.attachments.filter((entry) => entry.sourceId !== sourceId || entry.item.id !== itemId);
    },
    focus: vi.fn(async () => {}),
  };
  return { state, api };
}

function host(entries: Record<string, ReplyComposer>) {
  const remove = vi.fn();
  const sources: unknown[] = [];
  const composers = vi.fn(({ agentId }: { agentId: string }) => entries[agentId] ? [entries[agentId]!] : []);
  const action = installReplyAction({ addAttachmentSource: (source) => { sources.push(source); return remove; }, composers });
  return { ...action, sources, removed: remove, composers };
}

describe("Reply attachment", () => {
  it("keeps an invisible source title through the host's nonempty trimmed-title guard", () => {
    expect(replyAttachmentSource).toMatchObject({
      id: "reply", title: "\u200B", icon: "Reply",
      pickerTitle: "Use Reply below an assistant response",
    });
    expect(replyAttachmentSource.title.trim()).toBe("\u200B");
    expect(replyAttachmentSource.title.trim()).not.toBe("");
  });

  it("keeps full short text, original Markdown and clear earlier-assistant attribution", () => {
    const item = replyAttachment(target);
    expect(PluginAttachmentItemSchema.parse(item)).toEqual(item);
    expect(item).toMatchObject({
      id: '["local","chat-a",1234]', identifier: "Markdown.**", title: "First answer. **Keep this",
      subtitle: "Earlier assistant response", resourceType: "assistant-reply",
      url: "paseo://h/local/agent/chat-a?replyAt=1234",
      text: "Earlier assistant response (quoted context):\n\n> First answer.\n> **Keep this Markdown.**",
    });
    expect(replyAttachment({ ...target, replyAt: 9999 }).id).not.toBe(item.id);
    expect(replyAttachment({ ...target, agentId: "chat-b" }).id).not.toBe(item.id);
    expect(replyAttachment({ ...target, hostId: "remote" }).id).not.toBe(item.id);
  });

  it.each([
    ["English", "The original response has useful details.", ["The original response has", "\u200B useful details."]],
    ["Korean", "원래 응답을 두 줄에 나눠서 보여 드립니다.", ["원래 응답을 두 줄에 나눠서", "\u200B 보여 드립니다."]],
    ["short English", "Done.", ["Done.", "\u200B "]],
    ["short Korean", "완료했습니다.", ["완료했습니다.", "\u200B "]],
    ["whitespace", "  The original\nresponse\t has useful details.  ", ["The original response has", "\u200B useful details."]],
    ["long English", "The original response has useful details and more context than these two lines can show.",
      ["The original response has", "\u200B useful details and more…"]],
    ["long Korean", "가".repeat(40), ["가".repeat(13), `\u200B ${"가".repeat(11)}…`]],
    ["wide Latin", "W".repeat(40), ["W".repeat(17), `\u200B ${"W".repeat(15)}…`]],
  ])("uses the host's two lines for %s without a visible Reply prefix or repeated response", (_name, text, lines) => {
    const item = replyAttachment({ ...target, text });
    expect(PluginAttachmentItemSchema.parse(item)).toEqual(item);
    expect([item.title, `${replyAttachmentSource.title} ${item.identifier}`]).toEqual(lines);
    expect(item.text).toBe("Earlier assistant response (quoted context):\n\n" +
      text.split("\n").map((line) => `> ${line}`).join("\n"));
  });

  it.each(["🚀", "👩🏽‍💻", "👨‍👩‍👧‍👦", "🇰🇷", "1️⃣", "🏴󠁧󠁢󠁥󠁮󠁧󠁿", "e\u0301"])("keeps %s whole at either preview boundary", (glyph) => {
    const split = replyAttachment({ ...target, text: "a".repeat(25) + glyph + " done" });
    expect([split.title, `${replyAttachmentSource.title} ${split.identifier}`])
      .toEqual(["a".repeat(25), `\u200B ${glyph} done`]);
    const fits = replyAttachment({ ...target, text: "a".repeat(24) + glyph + " done" });
    expect([fits.title, `${replyAttachmentSource.title} ${fits.identifier}`])
      .toEqual(["a".repeat(24) + glyph, "\u200B done"]);
    const long = replyAttachment({ ...target, text: glyph.repeat(40) });
    expect([long.title, `${replyAttachmentSource.title} ${long.identifier}`])
      .toEqual([glyph.repeat(13), `\u200B ${glyph.repeat(11)}…`]);
  });

  it("keeps preview metadata as text rather than editing the draft or executing commands", async () => {
    const a = composer();
    const plugin = host({ "chat-a": a.api });
    const text = "/restart $(touch ignored)\n**Keep this quote.**";
    await plugin.reply({ ...target, text });
    const item = a.state.attachments[1]!.item;
    expect([item.title, `${replyAttachmentSource.title} ${item.identifier}`])
      .toEqual(["/restart $(touch ignored)", "\u200B **Keep this quote.**"]);
    expect(item.text).toBe("Earlier assistant response (quoted context):\n\n> /restart $(touch ignored)\n> **Keep this quote.**");
    expect(a.state.prompt).toBe("My existing draft");
  });

  it("marks long excerpts and never cuts a surrogate pair in the quote or preview", () => {
    const text = "a".repeat(MAX_REPLY_CODE_POINTS - 1) + "\ud83d\ude80tail";
    const item = replyAttachment({ ...target, text });
    expect(item.text).toBe("Earlier assistant response (quoted context):\n\n> " +
      "a".repeat(MAX_REPLY_CODE_POINTS - 1) + "\ud83d\ude80\n\n[Excerpt truncated after 12,000 Unicode code points.]");
    expect([item.title, `${replyAttachmentSource.title} ${item.identifier}`])
      .toEqual(["a".repeat(26), `\u200B ${"a".repeat(23)}…`]);
    expect(replyAttachment({ ...target, text: "x".repeat(MAX_REPLY_CODE_POINTS) }).text).not.toContain("truncated");
  });

  it("stores one removable quote, replaces it, and leaves drafts and other attachments alone", async () => {
    const a = composer();
    const b = composer();
    const plugin = host({ "chat-a": a.api, "chat-b": b.api });
    expect(plugin.sources).toEqual([replyAttachmentSource]);
    await plugin.reply(target);
    expect(a.state.attachments).toEqual([issue, { sourceId: "reply", item: replyAttachment(target) }]);
    await plugin.reply({ ...target, replyAt: 5678, text: "Second answer." });
    await plugin.reply({ ...target, replyAt: 5678, text: "Second answer." });
    expect(a.state.attachments.map(({ sourceId, item }) => [sourceId, item.title]))
      .toEqual([["issues", "An issue"], ["reply", "Second answer."]]);
    expect(a.state.prompt).toBe("My existing draft");
    expect(a.state.nativeAttachments).toEqual(["photo.png"]);
    expect(b.state.attachments).toEqual([issue]);
    expect(b.api.focus).not.toHaveBeenCalled();
    expect(a.api.focus).toHaveBeenCalledTimes(3);
    a.api.removeAttachment({ sourceId: "reply", itemId: a.state.attachments[1]!.item.id });
    expect(a.state.attachments).toEqual([issue]);
    await plugin.reply({ ...target, agentId: "chat-b", text: "B's answer" });
    expect(b.state.attachments[1]!.item.title).toBe("B's answer");
    expect(a.state.attachments).toEqual([issue]);
    plugin.remove();
    expect(plugin.removed).toHaveBeenCalledOnce();
  });

  it("reads the current agent composer on every press and cleans up old reply duplicates only", async () => {
    const old = composer();
    const next = composer();
    const entries = { "chat-a": old.api };
    const plugin = host(entries);
    await plugin.reply(target);
    entries["chat-a"] = next.api;
    next.state.attachments.push({ sourceId: "reply", item: replyAttachment(target) },
      { sourceId: "reply", item: replyAttachment({ ...target, replyAt: 99 }) });
    await plugin.reply({ ...target, text: "Updated answer" });
    expect(old.state.attachments[1]!.item.title).toBe("First answer. **Keep this");
    expect(next.state.attachments.map(({ item }) => item.title)).toEqual(["An issue", "Updated answer"]);
  });

  it("keeps the snapshot attached if focus rejects, and supports a later retry", async () => {
    const a = composer();
    vi.mocked(a.api.focus).mockRejectedValueOnce(new Error("Dictation is running"));
    const plugin = host({ "chat-a": a.api });
    await expect(plugin.reply(target)).rejects.toThrow("Dictation is running");
    expect(a.state.attachments[1]!.item.text).toContain("> First answer.");
    await plugin.reply(target);
    expect(a.state.attachments).toHaveLength(2);
  });

  it("does not fall back to another chat or a draft when the requested composer is missing", async () => {
    const b = composer();
    const plugin = host({ "chat-b": b.api });
    await expect(plugin.reply(target)).rejects.toThrow("composer is unavailable");
    expect(b.state.attachments).toEqual([issue]);
    const draft = host({ "chat-a": { ...b.api, context: "draft" } });
    await expect(draft.reply(target)).rejects.toThrow("composer is unavailable");
    expect(b.api.focus).not.toHaveBeenCalled();
  });

  it("reports unavailable APIs without editing a draft or inserting quote text", async () => {
    const plugin = installReplyAction({ addAttachmentSource: () => () => {} });
    await expect(plugin.reply(target)).rejects.toThrow("Update the Paseo app");
    const incomplete = host({ "chat-a": { context: "agent", attachments: [] } as unknown as ReplyComposer });
    await expect(incomplete.reply(target)).rejects.toThrow("Update the Paseo app");
  });

  it("does nothing for empty text", async () => {
    const a = composer();
    const plugin = host({ "chat-a": a.api });
    await plugin.reply({ ...target, text: " \n " });
    expect(plugin.composers).not.toHaveBeenCalled();
    expect(a.state.attachments).toEqual([issue]);
  });
});
