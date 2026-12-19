import { defineAttachmentSource, defineRpc, PluginAttachmentItemSchema, type PluginAttachmentItem } from "@getpaseo/plugin";
import { z } from "zod";

export const replyAttachmentSearch = defineRpc({
  name: "reply.search",
  input: z.object({ query: z.string() }),
  output: z.object({ items: z.array(PluginAttachmentItemSchema) }),
});

export const replyAttachmentSource = defineAttachmentSource({
  id: "reply",
  title: "Reply to an assistant response",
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

export function replyAttachment({ hostId, agentId, replyAt, text }: ReplyTarget): PluginAttachmentItem {
  const points = Array.from(text);
  const excerpt = points.slice(0, MAX_REPLY_CODE_POINTS).join("");
  const truncated = points.length > MAX_REPLY_CODE_POINTS;
  const preview = Array.from(excerpt.replace(/\s+/g, " ").trim());
  return {
    id: JSON.stringify([hostId, agentId, replyAt]),
    identifier: "Reply",
    title: preview.slice(0, 72).join("") + (preview.length > 72 ? "\u2026" : ""),
    subtitle: "Earlier assistant response",
    url: `paseo://h/${encodeURIComponent(hostId)}/agent/${encodeURIComponent(agentId)}?replyAt=${replyAt}`,
    resourceType: "assistant-reply",
    text: "Earlier assistant response (quoted context):\n\n" +
      excerpt.split("\n").map((line) => `> ${line}`).join("\n") +
      (truncated ? "\n\n[Excerpt truncated after 12,000 Unicode code points.]" : ""),
  };
}
