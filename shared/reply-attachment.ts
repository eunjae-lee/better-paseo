import { defineAttachmentSource, defineRpc, PluginAttachmentItemSchema, type PluginAttachmentItem } from "@getpaseo/plugin";
import { z } from "zod";

export const replyAttachmentSearch = defineRpc({
  name: "reply.search",
  input: z.object({ query: z.string() }),
  output: z.object({ items: z.array(PluginAttachmentItemSchema) }),
});

export const replyAttachmentSource = defineAttachmentSource({
  id: "reply",
  title: "\u200B",
  icon: "Reply",
  pickerTitle: "Use Reply below an assistant response",
  searchPlaceholder: "Choose a response in the conversation",
  search: replyAttachmentSearch,
});

export interface ReplyTarget {
  hostId: string;
  agentId: string;
  replyAt: number;
  text: string;
}

export const MAX_REPLY_CODE_POINTS = 12_000;

function replyPreview(text: string): { title: string; identifier: string } {
  const glyphs: string[] = text.replace(/\s+/g, " ").trim().match(
    /(?:[\u{1f1e6}-\u{1f1ff}]{2}|.)[\p{M}\u{1f3fb}-\u{1f3ff}\u{e0020}-\u{e007f}]*(?:\u200d.[\p{M}\u{1f3fb}-\u{1f3ff}\u{e0020}-\u{e007f}]*)*/gu,
  ) ?? [];
  const width = (glyph: string) => /^[\x00-\x7f]$/.test(glyph) ? /[MW@#%]/.test(glyph) ? 1.5 : 1 : 2;
  let cursor = 0;
  const take = (budget: number) => {
    const start = cursor;
    let used = 0;
    while (cursor < glyphs.length && used + width(glyphs[cursor]!) <= budget) {
      used += width(glyphs[cursor]!);
      cursor++;
    }
    if (cursor < glyphs.length) {
      const space = glyphs.lastIndexOf(" ", cursor);
      if (space > start + (cursor - start) / 2) cursor = space;
    }
    const line = glyphs.slice(start, cursor).join("").trim();
    if (glyphs[cursor] === " ") cursor++;
    return line;
  };
  const title = take(26);
  const truncated = glyphs.slice(cursor).reduce((sum, glyph) => sum + width(glyph), 0) > 24;
  const identifier = take(truncated ? 23 : 24) + (truncated ? "\u2026" : "");
  return { title, identifier };
}

export function replyAttachment({ hostId, agentId, replyAt, text }: ReplyTarget): PluginAttachmentItem {
  const points = Array.from(text);
  const excerpt = points.slice(0, MAX_REPLY_CODE_POINTS).join("");
  const truncated = points.length > MAX_REPLY_CODE_POINTS;
  return {
    id: JSON.stringify([hostId, agentId, replyAt]),
    ...replyPreview(excerpt),
    subtitle: "Earlier assistant response",
    url: `paseo://h/${encodeURIComponent(hostId)}/agent/${encodeURIComponent(agentId)}?replyAt=${replyAt}`,
    resourceType: "assistant-reply",
    text: "Earlier assistant response (quoted context):\n\n" +
      excerpt.split("\n").map((line) => `> ${line}`).join("\n") +
      (truncated ? "\n\n[Excerpt truncated after 12,000 Unicode code points.]" : ""),
  };
}
