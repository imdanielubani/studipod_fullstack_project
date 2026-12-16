'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { loadPartnersApi } from '@/features/matching/api';
import { partnersKeys } from '@/features/matching/hooks/use-partners';

import type { ConversationChange, MessageMention, MessageReaction, MessagesReport } from '../api';
import { oldestMessageId } from '../lib/message-mapper';
import { useMessagesStore } from '../lib/messages-store';
import type { QuotedItem } from '../lib/sample-messages';
import {
  MESSAGES_PAGE_SIZE,
  messagesApi,
  messagesKeys,
  messagesProblemOf,
  type MessagesProblem,
} from './use-messages';

const store = useMessagesStore.getState;

/**
 * Actions on live conversations: each shows at once in the store, is sent to the API, and
 * the lists are loaded again so the API's answer replaces the screen's copy.
 */
export function useLiveMessages() {
  const queryClient = useQueryClient();

  return useMemo(() => {
    const refresh = () => queryClient.invalidateQueries({ queryKey: messagesKeys.all });
    /** Delete for me requests still on their way, so an Undo waits for its delete. */
    const deletes = new Map<string, Promise<boolean>>();

    /** Sends one message already shown in the thread (new, or Retry), with its file if any. */
    const deliver = async (
      conversationId: string,
      localId: string,
      text: string,
      replyToId?: string,
      file?: File,
      mentions: readonly MessageMention[] = [],
    ): Promise<MessagesProblem | null> => {
      try {
        const api = await messagesApi();
        const mentionIds = mentions.map((mention) => mention.userId);
        const options = {
          ...(replyToId ? { replyToId } : {}),
          ...(mentionIds.length > 0 ? { mentions: mentionIds } : {}),
        };
        // Captions name nobody: only a message of words carries mentions.
        const message = file
          ? await api.sendFile(conversationId, file, {
              ...(replyToId ? { replyToId } : {}),
              ...(text ? { text } : {}),
            })
          : Object.keys(options).length > 0
            ? await api.send(conversationId, text, options)
            : await api.send(conversationId, text);
        store().confirmSent(conversationId, localId, message);
        void refresh();
        return null;
      } catch (error) {
        store().setStatus(conversationId, localId, 'failed');
        const problem = messagesProblemOf(error);
        if (problem.kind === 'restricted' && problem.until) {
          store().setRestriction({ until: problem.until });
        }
        void refresh();
        return problem;
      }
    };

    const itemOf = (conversationId: string, messageId: string) =>
      store()
        .conversations.find((entry) => entry.id === conversationId)
        ?.items.find((item) => item.id === messageId);

    /**
     * A change to a message: shown at once and held over any answer that arrives meanwhile,
     * then sent. A refusal puts the message back as it was; the lists load again either way.
     */
    const change = async (
      conversationId: string,
      messageId: string,
      show: () => void,
      run: (api: Awaited<ReturnType<typeof messagesApi>>) => Promise<unknown>,
    ): Promise<MessagesProblem | null> => {
      const before = itemOf(conversationId, messageId);
      show();
      const after = itemOf(conversationId, messageId);
      const held =
        after?.kind === 'text'
          ? store().holdChange(messageId, {
              text: after.text,
              isEdited: after.isEdited ?? false,
              isDeleted: after.isDeleted ?? false,
              reactions: after.reactions ?? [],
            })
          : null;
      try {
        await run(await messagesApi());
        return null;
      } catch (error) {
        if (before) store().replaceItem(conversationId, before);
        const problem = messagesProblemOf(error);
        if (problem.kind === 'restricted' && problem.until) {
          store().setRestriction({ until: problem.until });
        }
        return problem;
      } finally {
        if (held) store().releaseChange(messageId, held);
        void refresh();
      }
    };

    return {
      refresh,

      /** The page before the oldest message shown; false when it couldn't be loaded. */
      loadOlder: async (conversationId: string): Promise<boolean> => {
        const conversation = store().conversations.find((entry) => entry.id === conversationId);
        const before = conversation ? oldestMessageId(conversation.items) : null;
        if (!before) return true;
        try {
          const page = await (
            await messagesApi()
          ).messages(conversationId, {
            before,
            limit: MESSAGES_PAGE_SIZE,
          });
          store().prependOlder(conversationId, page);
          return true;
        } catch {
          return false;
        }
      },

      /** Text, or a photo or PDF with an optional caption (`text`). */
      send: (
        conversationId: string,
        text: string,
        isOffline: boolean,
        replyTo?: QuotedItem,
        file?: File,
        mentions: readonly MessageMention[] = [],
      ) => {
        const named = file ? [] : mentions;
        const localId = store().send(conversationId, text, {
          isOffline,
          ...(replyTo ? { replyTo } : {}),
          ...(file ? { file } : {}),
          ...(named.length > 0 ? { mentions: named } : {}),
        });
        if (isOffline) return Promise.resolve<MessagesProblem | null>({ kind: 'other' });
        return deliver(conversationId, localId, text, replyTo?.id, file, named);
      },

      /** Accept a message request: shows at once; a refusal loads the lists again. */
      accept: async (conversationId: string): Promise<MessagesProblem | null> => {
        store().acceptRequest(conversationId);
        try {
          await (await messagesApi()).accept(conversationId);
          return null;
        } catch (error) {
          return messagesProblemOf(error);
        } finally {
          void refresh();
        }
      },

      /** Delete a message request (and block its sender if asked); its sender isn't told. */
      decline: async (
        conversationId: string,
        alsoBlock: boolean,
      ): Promise<MessagesProblem | null> => {
        try {
          await (await messagesApi()).decline(conversationId, { alsoBlock });
          store().remove(conversationId);
          return null;
        } catch (error) {
          return messagesProblemOf(error);
        } finally {
          void refresh();
          if (alsoBlock) void queryClient.invalidateQueries({ queryKey: partnersKeys.all });
        }
      },

      /** Opens (or starts) the conversation with someone; resolves its id. */
      start: async (personId: string): Promise<string> => {
        const conversation = await (await messagesApi()).start(personId);
        // The lists (All, Archived, Requests) know about it before Messages opens it.
        await queryClient.refetchQueries({ queryKey: messagesKeys.conversations, type: 'all' });
        return conversation.id;
      },

      /** Your message's new text: shows at once; a refusal puts the API's copy back. */
      edit: (conversationId: string, messageId: string, text: string) =>
        change(
          conversationId,
          messageId,
          () => store().editMessage(conversationId, messageId, text),
          (api) => api.edit(conversationId, messageId, text),
        ),

      deleteForEveryone: (conversationId: string, messageId: string) =>
        change(
          conversationId,
          messageId,
          () => store().deleteForEveryone(conversationId, messageId),
          (api) => api.deleteForEveryone(conversationId, messageId),
        ),

      /** Your reaction (null takes it away). */
      react: (conversationId: string, messageId: string, emoji: MessageReaction | null) =>
        change(
          conversationId,
          messageId,
          () => store().setReaction(conversationId, messageId, emoji),
          (api) =>
            emoji === null
              ? api.unreact(conversationId, messageId)
              : api.react(conversationId, messageId, emoji),
        ),

      retry: (conversationId: string, messageId: string) => {
        const conversation = store().conversations.find((entry) => entry.id === conversationId);
        const item = conversation?.items.find((entry) => entry.id === messageId);
        if (item?.kind !== 'text') return Promise.resolve<MessagesProblem | null>(null);
        store().setStatus(conversationId, messageId, 'sent');
        return deliver(
          conversationId,
          messageId,
          item.text,
          item.replyTo?.id,
          item.file,
          item.mentions,
        );
      },

      /** Opening reads it: the partner sees "Seen" and the badge drops. */
      read: async (conversationId: string) => {
        const conversation = store().conversations.find((entry) => entry.id === conversationId);
        const hadUnread = (conversation?.unread ?? 0) > 0 || conversation?.isMarkedUnread;
        store().open(conversationId);
        if (!hadUnread) return;
        try {
          await (await messagesApi()).read(conversationId);
        } finally {
          void refresh();
        }
      },

      update: async (conversationId: string, change: ConversationChange) => {
        try {
          await (await messagesApi()).update(conversationId, change);
        } finally {
          void refresh();
        }
      },

      /**
       * Delete for me, saved straight away (closing the tab can't lose it). Resolves false when
       * the API refused: the message shows again.
       */
      deleteForMe: (conversationId: string, messageId: string): Promise<boolean> => {
        store().setHidden(messageId, true);
        const request = (async () => {
          try {
            await (await messagesApi()).deleteForMe(conversationId, messageId);
            return true;
          } catch {
            store().setHidden(messageId, false);
            return false;
          } finally {
            void refresh();
          }
        })();
        deletes.set(messageId, request);
        void request.finally(() => {
          if (deletes.get(messageId) === request) deletes.delete(messageId);
        });
        return request;
      },
      /** Undo: shows it again here, then asks the API (after its delete, if still on its way). */
      undoDelete: async (conversationId: string, messageId: string): Promise<void> => {
        store().setHidden(messageId, false);
        const deleted = await (deletes.get(messageId) ?? Promise.resolve(true));
        if (!deleted) return;
        try {
          await (await messagesApi()).restore(conversationId, messageId);
        } finally {
          void refresh();
        }
      },

      report: async (report: MessagesReport) => {
        try {
          await (await messagesApi()).report(report);
        } finally {
          void refresh();
          if (report.alsoBlock) void queryClient.invalidateQueries({ queryKey: partnersKeys.all });
        }
      },

      block: async (userId: string) => {
        try {
          await (await loadPartnersApi()).block(userId, 'messages');
        } finally {
          void refresh();
          void queryClient.invalidateQueries({ queryKey: partnersKeys.all });
        }
      },

      unblock: async (userId: string) => {
        try {
          await (await loadPartnersApi()).unblock(userId);
        } finally {
          void refresh();
          void queryClient.invalidateQueries({ queryKey: partnersKeys.all });
        }
      },
    };
  }, [queryClient]);
}

export type LiveMessages = ReturnType<typeof useLiveMessages>;
