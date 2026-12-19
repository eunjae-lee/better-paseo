import { createContext } from "react";
import type { PluginClientContext, PluginComposer } from "@getpaseo/plugin/client";
import { replyAttachment, replyAttachmentSource, type ReplyTarget } from "../shared/reply-attachment";

export type ReplyComposer = Pick<PluginComposer, "context" | "attachments" | "addAttachment" | "removeAttachment" | "focus">;

type ReplyHost = Pick<PluginClientContext, "addAttachmentSource"> & {
  composers?: (selector: { agentId: string }) => readonly ReplyComposer[];
};

export type ReplyAction = (target: ReplyTarget) => Promise<void>;
export const ReplyActionContext = createContext<((target: Omit<ReplyTarget, "hostId">) => Promise<void>) | null>(null);

export function installReplyAction(client: ReplyHost) {
  const remove = client.addAttachmentSource(replyAttachmentSource);
  const reply: ReplyAction = async (target) => {
    if (!target.text.trim()) return;
    if (typeof client.composers !== "function") {
      throw new Error("Update the Paseo app to 0.16.0 or newer to reply to a response.");
    }
    const [composer] = client.composers({ agentId: target.agentId });
    if (!composer || composer.context !== "agent") {
      throw new Error("This agent's composer is unavailable. Reopen the conversation to reply.");
    }
    if (typeof composer.addAttachment !== "function" || typeof composer.removeAttachment !== "function" ||
      typeof composer.focus !== "function") {
      throw new Error("Update the Paseo app to 0.16.0 or newer to reply to a response.");
    }
    const item = replyAttachment(target);
    for (const attachment of composer.attachments) {
      if (attachment.sourceId === replyAttachmentSource.id) {
        composer.removeAttachment({ sourceId: replyAttachmentSource.id, itemId: attachment.item.id });
      }
    }
    composer.addAttachment({ sourceId: replyAttachmentSource.id, item });
    await composer.focus();
  };
  return { reply, remove };
}
