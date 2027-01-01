import { memo, useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { ChevronDownIcon, ChevronUpIcon } from "@/components/ui/icons";
import { Skeleton } from "@/components/ui/skeleton";
import { useHaptics } from "@/hooks/use-haptics";
import { CommentInput } from "./comment-input";
import { CommentItem } from "./comment-item";
import { ReactionBar } from "./reaction-bar";
import { useExpenseComments } from "../hooks/use-expense-comments";
import { useReactionTypes, useExpenseReactions } from "../hooks/use-reactions";
import type { CommentUser } from "../types/comments";

interface ExpenseDiscussionProps {
  expenseId: string;
  currentUser: CommentUser | null;
  participants?: CommentUser[];
  maxVisibleComments?: number;
  initialExpanded?: boolean;
}

const EMPTY_PARTICIPANTS: CommentUser[] = [];

/** Reactions and comments on one expense. */
export const ExpenseDiscussion = memo(function ExpenseDiscussion({
  expenseId,
  currentUser,
  participants = EMPTY_PARTICIPANTS,
  maxVisibleComments = 3,
  initialExpanded = false,
}: ExpenseDiscussionProps) {
  const { t } = useTranslation();
  const { tap } = useHaptics();
  const [commentsExpanded, setCommentsExpanded] = useState(initialExpanded);

  // Comment & reaction hooks
  const {
    comments,
    isLoading: commentsLoading,
    isSubmitting,
    addComment,
    updateComment,
    deleteComment,
  } = useExpenseComments(expenseId);
  const { reactionTypes } = useReactionTypes();
  const {
    toggleReaction,
    createAndToggleReaction,
    getReactionsForTarget,
  } = useExpenseReactions(expenseId);

  const derivedCommenters = useMemo(() => {
    const seen = new Set<string>();
    const result: CommentUser[] = [];
    for (const c of comments) {
      if (!seen.has(c.user_id)) { seen.add(c.user_id); result.push(c.user); }
      if (c.replies) {
        for (const r of c.replies) {
          if (!seen.has(r.user_id)) { seen.add(r.user_id); result.push(r.user); }
        }
      }
    }
    return result;
  }, [comments]);

  const handleAddComment = useCallback(
    async (content: string, mentionedUserIds: string[]) => {
      await addComment(content, undefined, mentionedUserIds);
    },
    [addComment],
  );

  const handleReply = useCallback(
    (parentId: string) => async (content: string, mentionedUserIds: string[]) => {
      await addComment(content, parentId, mentionedUserIds);
    },
    [addComment],
  );

  const handleToggleCommentReaction = useCallback(
    (commentId: string, reactionTypeId: string) => {
      toggleReaction("comment", commentId, reactionTypeId);
    },
    [toggleReaction],
  );

  const handleToggleExpenseReaction = useCallback(
    (reactionTypeId: string) => {
      toggleReaction("expense", expenseId, reactionTypeId);
    },
    [toggleReaction, expenseId],
  );

  const handleCreateAndToggleExpenseReaction = useCallback(
    (emojiMartId: string, nativeEmoji: string, label: string) => {
      createAndToggleReaction("expense", expenseId, emojiMartId, nativeEmoji, label);
    },
    [createAndToggleReaction, expenseId],
  );

  const handleCreateAndToggleCommentReaction = useCallback(
    (commentId: string, emojiMartId: string, nativeEmoji: string, label: string) => {
      createAndToggleReaction("comment", commentId, emojiMartId, nativeEmoji, label);
    },
    [createAndToggleReaction],
  );

  const getReactionsForComment = useCallback(
    (commentId: string) => getReactionsForTarget("comment", commentId),
    [getReactionsForTarget],
  );

  const expenseReactions = getReactionsForTarget("expense", expenseId);
  const hasCommentsOrReactions = comments.length > 0 || expenseReactions.length > 0;

  if (!hasCommentsOrReactions && !currentUser) return null;

  return (
    <section aria-labelledby="expense-discussion-heading" className="rounded-[1.25rem] bg-card px-[1.125rem] py-4 md:px-8 md:py-5">
      <h2 id="expense-discussion-heading" className="text-lg font-bold">
        {t("expenses.comments.discussion", "Discussion")}
      </h2>
      {(expenseReactions.length > 0 || reactionTypes.length > 0) && (
        <div role="group" aria-label={t("expenses.comments.reactionsOnExpense", "Reactions on this expense")} className="mt-2">
          <ReactionBar
            reactions={expenseReactions}
            reactionTypes={reactionTypes}
            onToggle={handleToggleExpenseReaction}
            onCreateAndToggle={handleCreateAndToggleExpenseReaction}
            size="sm"
            variant="social"
          />
        </div>
      )}
      <div className="mt-4 space-y-4">
            {commentsLoading ? (
              <div className="flex gap-2.5">
                <Skeleton className="h-6 w-6 rounded-full shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-3 w-full" />
                </div>
              </div>
            ) : comments.length > 0 ? (
              <div className="space-y-3">
                {comments.length > maxVisibleComments && !commentsExpanded && (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto w-full justify-center px-0 text-xs text-muted-foreground"
                    onClick={() => { tap(); setCommentsExpanded(true); }}
                  >
                    <ChevronDownIcon className="h-3.5 w-3.5 mr-1" />
                    {t("expenses.comments.showAll", {
                      count: comments.length - maxVisibleComments,
                    })}
                  </Button>
                )}
                {comments.length > maxVisibleComments && commentsExpanded && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => { tap(); setCommentsExpanded(false); }}
                  >
                    <ChevronUpIcon className="h-3.5 w-3.5 mr-1" />
                    {t("expenses.comments.showLess", "Show less")}
                  </Button>
                )}
                {(commentsExpanded ? comments : comments.slice(-maxVisibleComments)).map((comment) => (
                  <CommentItem
                    key={comment.id}
                    comment={comment}
                    currentUserId={currentUser?.id}
                    currentUser={currentUser}
                    participants={participants}
                    reactions={getReactionsForComment(comment.id)}
                    reactionTypes={reactionTypes}
                    onToggleReaction={(rtId) => handleToggleCommentReaction(comment.id, rtId)}
                    onCreateAndToggleReaction={(emojiMartId, nativeEmoji, label) => handleCreateAndToggleCommentReaction(comment.id, emojiMartId, nativeEmoji, label)}
                    onReply={handleReply(comment.id)}
                    onUpdate={updateComment}
                    onDelete={deleteComment}
                    isSubmitting={isSubmitting}
                  getReactionsForComment={getReactionsForComment}
                  onToggleReplyReaction={handleToggleCommentReaction}
                  onCreateAndToggleReplyReaction={handleCreateAndToggleCommentReaction}
                  maxVisibleReplies={maxVisibleComments}
                />
                ))}
              </div>
        ) : (
          <div className="flex items-center gap-3">
            <img src="/assets/brand/bubble/chat-open.webp" alt="" width={64} height={64} className="size-16 shrink-0" />
            <p className="rounded-2xl rounded-tl-sm bg-muted/60 px-4 py-3 text-sm">{t("expenses.receipt.noComments")}</p>
          </div>
        )}

        {currentUser && (
          <CommentInput
            currentUser={currentUser}
            participants={participants}
            commenters={derivedCommenters}
            onSubmit={handleAddComment}
            isSubmitting={isSubmitting}
            customReactions={reactionTypes}
            compact={false}
          />
        )}
      </div>
    </section>
  );
});
