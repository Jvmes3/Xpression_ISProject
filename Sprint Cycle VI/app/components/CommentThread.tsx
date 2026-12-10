"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { editMentorFeedbackPost, saveMentorFeedback, unsendMentorFeedbackPost } from "../lib/actions";
import { feedbackParts } from "../lib/feedback-copy";
import { addComment, clearCommentGif, removeComment, setReaction, toggleGifReaction } from "../lib/comment-actions";
import { readExpression, type Expression } from "../lib/expressions";
import type { CommentCard } from "../lib/records";
import { formatWhen } from "../lib/when";
import { PersonLink } from "./PersonLink";
import { ExpressionPicker } from "./ExpressionPicker";
import { OctopusSprite } from "./OctopusSprite";
import { FlagLink, ReportFlag, ReportMark } from "./ReportFlag";
import { WarnForm } from "./WarnForm";

function CommentItem({
  comment,
  comments,
  workId,
  canComment,
  creator,
  talk,
  viewerId,
  moderator,
  administrator = false,
  reportQueue,
}: {
  comment: CommentCard;
  comments: CommentCard[];
  workId: string;
  canComment: boolean;
  creator: string;
  talk: "comments" | "feedbacks";
  viewerId: number;
  moderator: boolean;
  administrator?: boolean;
  reportQueue: "" | "moderator" | "administrator";
}) {
  const [open, setOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const mine = talk === "feedbacks" && comment.mentorPost && comment.authorId === viewerId;
  const canReport = viewerId > 0 && comment.authorId !== viewerId;
  const ownComment = viewerId > 0 && comment.authorId === viewerId && !comment.mentorPost;
  const [vote, setVote] = useState<"" | "like" | "dislike">(comment.myVote);
  const [likes, setLikes] = useState(comment.likes);
  const [dislikes, setDislikes] = useState(comment.dislikes);
  const replies = comment.parentId == null ? repliesUnder(comment.id, comments) : [];
  const parent = comment.parentId == null ? null : comments.find((item) => item.id === comment.parentId);
  const back = talk === "feedbacks" ? `/creator/desk/${workId}?talk=feedbacks` : `/creator/desk/${workId}`;
  const signIn = `/sign-in?returnTo=${encodeURIComponent(back)}`;

  useEffect(() => {
    setVote(comment.myVote);
    setLikes(comment.likes);
    setDislikes(comment.dislikes);
  }, [comment.id, comment.likes, comment.dislikes, comment.myVote]);

  async function choose(next: "like" | "dislike") {
    const previous = vote;
    const chosen = previous === next ? "" : next;
    const likeDelta = (chosen === "like" ? 1 : 0) - (previous === "like" ? 1 : 0);
    const dislikeDelta = (chosen === "dislike" ? 1 : 0) - (previous === "dislike" ? 1 : 0);
    setVote(chosen);
    setLikes((count) => count + likeDelta);
    setDislikes((count) => count + dislikeDelta);
    try {
      await setReaction(comment.id, likeDelta, dislikeDelta, workId, chosen);
    } catch {
      setVote(previous);
      setLikes((count) => count - likeDelta);
      setDislikes((count) => count - dislikeDelta);
    }
  }

  return (
    <article className="comment">
      <div className="comment-by">
        <PersonLink
          id={comment.authorId}
          name={comment.author}
          photo={comment.authorPhoto}
          className={comment.mentorPost ? "mentor-name" : ""}
        />
        {canReport || viewerId === 0 || moderator || administrator ? (
          <span className={toolsOpen ? "comment-slide is-open" : "comment-slide"}>
            <button
              className="comment-reveal"
              type="button"
              aria-expanded={toolsOpen}
              aria-label={toolsOpen ? "Hide comment actions" : "Comment actions"}
              onClick={() => setToolsOpen((value) => !value)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <span className="comment-slide-panel" inert={toolsOpen ? undefined : true}>
              <span className="comment-tools">
                {canReport ? (
                  <ReportFlag workId={workId} commentId={comment.id} talk={talk} />
                ) : viewerId === 0 ? (
                  <FlagLink href={signIn} label="Report this comment" />
                ) : null}
                {(moderator || administrator) && !ownComment ? (
                  <form action={removeComment} onSubmit={(event) => { if (!window.confirm("Remove this comment?")) event.preventDefault(); }}>
                    <input type="hidden" name="workId" value={workId} />
                    <input type="hidden" name="commentId" value={comment.id} />
                    <input type="hidden" name="talk" value={talk} />
                    <button className="comment-action" type="submit">Remove</button>
                  </form>
                ) : null}
                {moderator || administrator ? (
                  <WarnForm accountId={comment.authorId} back={back} place="comment" appearance="comment" />
                ) : null}
              </span>
            </span>
          </span>
        ) : null}
        {reportQueue ? (
          <ReportMark
            reasons={comment.reportReasons}
            href={reportQueue === "administrator"
              ? `/administrator/activity?comment=${comment.id}`
              : `/moderator/users?comment=${comment.id}`}
          />
        ) : null}
        {comment.author === creator ? <span className="op-tag">OP</span> : null}
        {formatWhen(comment.when) ? <span>{formatWhen(comment.when)}</span> : null}
      </div>
      {editing ? (
        <form className="comment-form" action={editMentorFeedbackPost}>
          <input type="hidden" name="workId" value={workId} />
          <input type="hidden" name="commentId" value={comment.id} />
          <label>
            Strengths
            <textarea name="strengths" rows={3} required defaultValue={comment.strengths} placeholder="What is working in the piece." />
          </label>
          <label>
            Improvements
            <textarea name="improvements" rows={3} required defaultValue={comment.improvements} placeholder="What to revise next." />
          </label>
          <label>
            Recommendation
            <textarea name="recommendation" rows={3} required defaultValue={comment.recommendation} placeholder="A next step for the creator." />
          </label>
          <div className="compose-actions">
            <button className="button" type="submit">Save</button>
            <button className="button button-quiet" type="button" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </form>
      ) : comment.mentorPost && (comment.strengths || comment.improvements || comment.recommendation) ? (
        <div className="comment-body">
          {feedbackParts(comment.strengths, comment.improvements, comment.recommendation).map((part) => (
            <p key={part.label || "note"}>{part.label ? <strong>{part.label}. </strong> : null}{part.text}</p>
          ))}
        </div>
      ) : comment.body ? (
        <p className="comment-body">
          {parent ? <span className="mention">@{parent.author} </span> : null}
          {shownBody(comment.body, parent?.author || "")}
        </p>
      ) : null}
      {comment.parentId != null && readExpression(comment.gif) ? null : <CommentMedia gif={comment.gif} />}
      <GifReactions commentId={comment.id} comments={comments} viewerId={viewerId} workId={workId} signIn={signIn} />
      <div className="comment-actions">
        {viewerId > 0 ? (
          <>
            <button className={vote === "like" ? "comment-action is-on" : "comment-action"} type="button" aria-pressed={vote === "like"} onClick={() => choose("like")}>
              Like {likes}
            </button>
            <button className={vote === "dislike" ? "comment-action is-down is-on" : "comment-action"} type="button" aria-pressed={vote === "dislike"} onClick={() => choose("dislike")}>
              Dislike {dislikes}
            </button>
          </>
        ) : (
          <Link className="comment-action" href={signIn}>Like {likes}</Link>
        )}
        {canComment ? (
          <button className="comment-action" type="button" onClick={() => setOpen((value) => !value)}>
            {open ? "Cancel" : "Reply"}
          </button>
        ) : (
          <Link className="comment-action" href={signIn}>Reply</Link>
        )}
        {mine ? (
          <button className="comment-action" type="button" onClick={() => { setEditing((value) => !value); setOpen(false); }}>
            {editing ? "Cancel" : "Edit"}
          </button>
        ) : null}
        {mine ? (
          <form action={unsendMentorFeedbackPost}>
            <input type="hidden" name="workId" value={workId} />
            <input type="hidden" name="commentId" value={comment.id} />
            <button className="comment-action" type="submit">Unsend</button>
          </form>
        ) : null}
        {ownComment ? (
          <form action={removeComment} onSubmit={(event) => { if (!window.confirm("Delete this comment?")) event.preventDefault(); }}>
            <input type="hidden" name="workId" value={workId} />
            <input type="hidden" name="commentId" value={comment.id} />
            <input type="hidden" name="talk" value={talk} />
            <button className="comment-action" type="submit">Delete</button>
          </form>
        ) : null}
        {(moderator || administrator) && comment.gif ? (
          <form action={clearCommentGif}>
            <input type="hidden" name="workId" value={workId} />
            <input type="hidden" name="commentId" value={comment.id} />
            <input type="hidden" name="talk" value={talk} />
            <button className="comment-action" type="submit">Remove GIF</button>
          </form>
        ) : null}
      </div>
      {open ? (
        <CommentComposer
          workId={workId}
          parentId={comment.id}
          talk={talk}
          placeholder={`Reply to ${comment.author}`}
          submitLabel="Reply"
        />
      ) : null}
      {replies.length > 0 ? (
        <div className="comment-replies">
          {replies.map((reply) => (
            <CommentItem key={reply.id} comment={reply} comments={comments} workId={workId} canComment={canComment} creator={creator} talk={talk} viewerId={viewerId} moderator={moderator} administrator={administrator} reportQueue={reportQueue} />
          ))}
        </div>
      ) : null}
    </article>
  );
}

function repliesUnder(rootId: number, comments: CommentCard[]) {
  const byId = new Map(comments.map((item) => [item.id, item]));
  function rootOf(item: CommentCard) {
    let current = item;
    const seen = new Set<number>();
    while (current.parentId != null) {
      if (seen.has(current.id)) return null;
      seen.add(current.id);
      const parent = byId.get(current.parentId);
      if (!parent || parent.parentId == null) return current.parentId;
      current = parent;
    }
    return null;
  }
  return comments.filter((item) => item.parentId != null && rootOf(item) === rootId && !gifOnly(item));
}

function gifOnly(item: CommentCard) {
  return Boolean(readExpression(item.gif)) && !item.body.trim();
}

function GifReactions({
  commentId,
  comments,
  viewerId,
  workId,
  signIn,
}: {
  commentId: number;
  comments: CommentCard[];
  viewerId: number;
  workId: string;
  signIn: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState("");
  const groups = new Map<string, { item: Expression; people: { id: number; name: string }[] }>();
  for (const item of comments) {
    if (item.parentId !== commentId) continue;
    const expression = readExpression(item.gif);
    if (!expression) continue;
    const group = groups.get(expression.item.id) || { item: expression.item, people: [] };
    if (!group.people.some((person) => person.id === item.authorId)) {
      group.people.push({ id: item.authorId, name: item.author });
    }
    groups.set(expression.item.id, group);
  }
  if (groups.size === 0) return null;

  async function toggle(gifId: string) {
    if (pending) return;
    setPending(gifId);
    try {
      await toggleGifReaction(Number(workId), commentId, gifId);
      router.refresh();
    } finally {
      setPending("");
    }
  }

  return (
    <div className="gif-reactions">
      {[...groups.values()].map((group) => {
        const mine = group.people.some((person) => person.id === viewerId);
        const names = group.people.map((person) => (person.id === viewerId ? "You" : person.name)).join(", ");
        const label = `${group.item.name}, ${group.people.length}. ${names}`;
        if (viewerId === 0) {
          return (
            <Link key={group.item.id} className="gif-reaction" href={signIn} title={names} aria-label={label}>
              <OctopusSprite mood={group.item.mood} size="react" label={group.item.name} />
              <span>{group.people.length}</span>
            </Link>
          );
        }
        return (
          <button
            key={group.item.id}
            className={mine ? "gif-reaction is-mine" : "gif-reaction"}
            type="button"
            title={names}
            aria-pressed={mine}
            aria-label={label}
            disabled={pending === group.item.id}
            onClick={() => toggle(group.item.id)}
          >
            <OctopusSprite mood={group.item.mood} size="react" label={group.item.name} />
            <span>{group.people.length}</span>
          </button>
        );
      })}
    </div>
  );
}

function shownBody(body: string, name: string) {
  if (!name) return body;
  const prefix = `@${name}`;
  if (body.slice(0, prefix.length).toLowerCase() !== prefix.toLowerCase()) return body;
  return body.slice(prefix.length).replace(/^\s+/, "");
}

function CommentMedia({ gif }: { gif: string }) {
  const expression = readExpression(gif);
  if (expression) {
    return (
      <OctopusSprite
        mood={expression.item.mood}
        size="gif"
        label={expression.item.name}
      />
    );
  }
  if (!gif) return null;
  return <p><a href={gif}>{gif}</a></p>;
}

function CommentComposer({
  workId,
  parentId,
  talk,
  placeholder,
  submitLabel,
}: {
  workId: string;
  parentId?: number;
  talk: "comments" | "feedbacks";
  placeholder: string;
  submitLabel: string;
}) {
  const feedback = talk === "feedbacks" && parentId == null;
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [gifId, setGifId] = useState("");
  const attached = readExpression(gifId ? `xpression-gif:${gifId}` : "");

  function insertEmoji(symbol: string) {
    const field = textRef.current;
    if (!field) return;
    const start = field.selectionStart ?? field.value.length;
    const end = field.selectionEnd ?? start;
    field.value = field.value.slice(0, start) + symbol + field.value.slice(end);
    const caret = start + symbol.length;
    field.setSelectionRange(caret, caret);
    field.focus();
  }

  if (feedback) {
    return (
      <form className="comment-form comment-compose" action={saveMentorFeedback}>
        <input type="hidden" name="workId" value={workId} />
        <input type="hidden" name="back" value={`/creator/desk/${workId}`} />
        <span className="composer-label">Add feedback</span>
        <label>
          Strengths
          <textarea name="strengths" rows={3} required placeholder="What is working in the piece." />
        </label>
        <label>
          Improvements
          <textarea name="improvements" rows={3} required placeholder="What to revise next." />
        </label>
        <label>
          Recommendation
          <textarea name="recommendation" rows={3} required placeholder="A next step for the creator." />
        </label>
        <div className="compose-actions">
          <button className="button" type="submit">Save feedback</button>
        </div>
      </form>
    );
  }

  return (
    <form className={parentId == null ? "comment-form comment-compose" : "comment-form"} action={addComment}>
      <input type="hidden" name="workId" value={workId} />
      {parentId != null ? <input type="hidden" name="parentId" value={parentId} /> : null}
      <input type="hidden" name="media" value={gifId ? `xpression-gif:${gifId}` : ""} />
      {parentId == null ? <span className="composer-label">Add a comment</span> : null}
      {attached ? (
        <div className="gif-draft">
          <OctopusSprite mood={attached.item.mood} size="picker" label={attached.item.name} />
          <button className="comment-action" type="button" onClick={() => setGifId("")}>Remove GIF</button>
          {parentId != null ? <p className="meta-line">This GIF sits on the comment you are replying to.</p> : null}
        </div>
      ) : null}
      <textarea ref={textRef} name="body" rows={3} placeholder={placeholder} />
      <div className="compose-actions">
        <ExpressionPicker onGif={setGifId} onEmoji={insertEmoji} />
        <button className="button" type="submit">{submitLabel}</button>
      </div>
    </form>
  );
}

export function CommentThread({
  workId,
  comments,
  canComment,
  notice,
  creator,
  showHeading = true,
  talk = "comments",
  allowRoot = true,
  saved = false,
  viewerId = 0,
  moderator = false,
  administrator = false,
  reportQueue = "",
}: {
  workId: string;
  comments: CommentCard[];
  canComment: boolean;
  notice?: string;
  creator: string;
  showHeading?: boolean;
  talk?: "comments" | "feedbacks";
  allowRoot?: boolean;
  saved?: boolean;
  viewerId?: number;
  moderator?: boolean;
  administrator?: boolean;
  reportQueue?: "" | "moderator" | "administrator";
}) {
  const roots = comments.filter((comment) => comment.parentId == null || !comments.some((item) => item.id === comment.parentId));
  const note = notice === "closed"
    ? "Comments are closed right now."
    : notice === "empty"
    ? talk === "feedbacks"
      ? "Fill in strengths, improvements, and a recommendation."
      : "Write a comment before posting."
    : notice === "account"
      ? talk === "feedbacks"
        ? "This sign-in is not a Mentor account in the database, so it cannot leave feedback."
        : "This sign-in is not a role account yet, so it cannot comment."
      : notice === "mentor"
        ? "Only a mentor can start a comment on this tab."
        : notice === "work"
          ? "That piece is not available for feedback."
          : notice === "owner"
            ? "You can only edit or unsend feedback you wrote."
            : notice === "report"
              ? "Choose a reason. If you choose Other, add a short explanation."
              : notice === "already"
                ? "You already reported this."
                : notice === "self"
                  ? "You cannot report your own post or comment."
                  : "";
  const signIn = `/sign-in?returnTo=${encodeURIComponent(talk === "feedbacks" ? `/creator/desk/${workId}?talk=feedbacks` : `/creator/desk/${workId}`)}`;

  return (
    <section className="thread">
      {showHeading ? <h2>Comments</h2> : null}
      {saved ? <p className="note">Your feedback is saved on this piece.</p> : null}
      {note ? <p className="note">{note}</p> : null}
      {canComment && allowRoot ? (
        <CommentComposer workId={workId} talk={talk} placeholder="Write your own comment" submitLabel={talk === "feedbacks" ? "Save feedback" : "Comment"} />
      ) : null}
      {!canComment && talk === "comments" ? <p><Link href={signIn}>Sign in to comment</Link></p> : null}
      {roots.length === 0 ? <p className="meta-line">{talk === "feedbacks" ? "No mentor feedback yet." : "No comments yet."}</p> : null}
      {roots.map((comment) => (
        <CommentItem key={comment.id} comment={comment} comments={comments} workId={workId} canComment={canComment} creator={creator} talk={talk} viewerId={viewerId} moderator={moderator} administrator={administrator} reportQueue={reportQueue} />
      ))}
    </section>
  );
}
