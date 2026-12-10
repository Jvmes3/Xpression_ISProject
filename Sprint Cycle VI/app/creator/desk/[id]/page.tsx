import Link from "next/link";
import { notFound } from "next/navigation";
import { SaveOrBookmark } from "../../../components/BookmarkButton";
import { CommentThread } from "../../../components/CommentThread";
import { PersonLink } from "../../../components/PersonLink";
import { PieceBody } from "../../../components/PieceBody";
import { PieceAdminMenu } from "../../../components/PieceAdminMenu";
import { FlagLink, ReportFlag, ReportMark, ReportNomination } from "../../../components/ReportFlag";
import { canUseRole, reportQueue, reportsPage } from "../../../lib/access";
import { applyModerationAction, saveOwnPiece, toggleSavedWork } from "../../../lib/actions";
import { activePostCategories } from "../../../lib/finish";
import { pieceFor } from "../../../lib/pieces";
import type { WorkCard } from "../../../lib/records";
import { bookmarkLabelFor, findWork, isWorkSaved, listComments, listWorkNominations, reportsForWork } from "../../../lib/records";
import { currentAccount } from "../../../lib/session";
import { accountForSession } from "../../../lib/writes";
import { formatWhen } from "../../../lib/when";

export const dynamic = "force-dynamic";

function isPicture(value: string) {
  return /\.(png|jpe?g|gif|webp)(\?.*)?$/i.test(value.startsWith("/uploads/") ? value : value.replace(/^https?:\/\/[^/]+/i, ""));
}

function postText(post: WorkCard) {
  if (post.description.trim()) return post.description.trim();
  const piece = pieceFor(post.id);
  if (!piece || piece.kind === "painting") return "";
  if (piece.kind === "lyrics") return piece.lines.join("\n");
  return piece.paragraphs.join("\n\n");
}

export default async function WorkDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; review?: string; talk?: string; piece?: string; edit?: string; mod?: string }>;
}) {
  const { id } = await params;
  const { notice, review, talk: rawTalk, piece: pieceNote, edit, mod } = await searchParams;
  const account = await currentAccount();
  const mentor = canUseRole(account, "mentor");
  const moderator = canUseRole(account, "moderator");
  const administrator = canUseRole(account, "administrator");
  const staff = moderator || administrator;
  const talk = rawTalk === "feedbacks" ? "feedbacks" : rawTalk === "nominations" && staff ? "nominations" : "comments";
  const queue = reportQueue(account);
  const post = await findWork(id, { includeArchived: true });
  if (!post) notFound();
  const text = postText(post);
  const picture = isPicture(post.link);
  const viewer = account && account.status === "active" ? await accountForSession(account) : null;
  const scout = canUseRole(account, "scout");
  const savedPost = viewer ? await isWorkSaved(viewer.account_id, id) : false;
  const bookmarkLabel = scout && viewer ? await bookmarkLabelFor(viewer.account_id, id) : "";
  const comments = talk === "nominations" ? [] : (await listComments(id, talk, viewer?.account_id || 0)).map((comment) => (
    queue ? comment : { ...comment, reportReasons: [] }
  ));
  const reports = queue ? await reportsForWork(id) : [];
  const nominations = talk === "nominations" ? await listWorkNominations(id) : [];
  const canComment = Boolean(account && account.status === "active");
  const ownPost = Boolean(viewer && Number(post.creatorId) === viewer.account_id);
  if ((post.archived || post.removed || post.ownerRemoved) && !ownPost && !moderator && !administrator) notFound();
  const editing = ownPost && !post.removed && (edit === "1" || pieceNote === "title" || pieceNote === "picture" || pieceNote === "music" || pieceNote === "writing" || pieceNote === "category");
  const categories = editing ? await activePostCategories() : [];
  const categoryChoices = post.tone && !categories.some((name) => name.toLowerCase() === post.tone.toLowerCase())
    ? [post.tone, ...categories]
    : categories;
  const signIn = `/sign-in?returnTo=${encodeURIComponent(`/creator/desk/${post.id}`)}`;

  return (
    <main className="page">
      <article className="piece">
        <p className="flag">{post.media}{post.tone ? ` · ${post.tone}` : ""}{post.featured ? " · Featured" : ""}</p>
        <div className="portfolio-name-row">
          <h1>
            {post.title}
            {queue && reports.length > 0 ? (
              <ReportMark reasons={reports.map((item) => item.reason)} href={reportsPage(queue, "work", post.id)} />
            ) : null}
          </h1>
          <div className="piece-tools">
            {viewer && scout ? (
              <SaveOrBookmark workId={post.id} saved={savedPost} label={bookmarkLabel} />
            ) : viewer ? (
              <form action={toggleSavedWork}>
                <input type="hidden" name="workId" value={post.id} />
                <button className="button button-quiet" type="submit">{savedPost ? "Unsave" : "Save"}</button>
              </form>
            ) : (
              <Link className="button button-quiet" href={signIn}>Save</Link>
            )}
            {viewer && !ownPost ? <ReportFlag workId={post.id} talk={talk === "feedbacks" ? "feedbacks" : "comments"} /> : null}
            {!viewer ? <FlagLink href={signIn} label="Report this post" /> : null}
            {administrator ? <PieceAdminMenu workId={post.id} creatorId={post.creatorId} /> : null}
          </div>
        </div>
        <p className="byline">
          <PersonLink id={post.creatorId} name={post.creator} photo={post.avatar} />
          {post.publishedAt ? <span>{formatWhen(post.publishedAt)}</span> : null}
        </p>
        {picture ? <img src={post.link} alt="" /> : post.media === "Visual art" && pieceFor(post.id)?.kind === "painting" ? <PieceBody piece={pieceFor(post.id)!} /> : null}
        {text ? text.split(/\n{2,}/).map((paragraph, index) => <p key={index}>{paragraph}</p>) : null}
        {post.link && !picture ? <p><a href={post.link}>{post.link}</a></p> : null}
        {/soundcloud\.com/i.test(post.link) ? (
          <iframe
            title={`${post.title} on SoundCloud`}
            width="100%"
            height="166"
            scrolling="no"
            frameBorder="0"
            allow="autoplay"
            src={`https://w.soundcloud.com/player/?url=${encodeURIComponent(post.link)}&color=%23c4491d&auto_play=false&hide_related=true&show_comments=false&show_user=true&show_reposts=false&show_teaser=false`}
          />
        ) : null}
        {notice === "bookmark" ? <p className="note">Name the bookmark before saving it.</p> : null}
        {post.removed ? <p className="note">A moderator removed this post. It is off the feed, and the creator cannot put it back.</p> : null}
        {post.ownerRemoved && !post.removed ? <p className="note">You removed this from your profile. Restore puts it back on the showcase.</p> : null}
        {post.archived && !post.removed && !post.ownerRemoved ? <p className="note">This post is archived. It is off the feed until you restore it.</p> : null}
        {mod === "removed" ? <p className="note">The post is removed.</p> : null}
        {mod === "hidden" || mod === "hide" ? <p className="note">The post is hidden from the feed.</p> : null}
        {mod === "kept available" || mod === "show" ? <p className="note">The post stays on the feed.</p> : null}
        {mod === "remove" ? <p className="note">The post is removed from the feed.</p> : null}
        {ownPost && !editing && !post.removed ? (
          <form className="post-manage" action={saveOwnPiece}>
            <input type="hidden" name="workId" value={post.id} />
            <input type="hidden" name="back" value={`/creator/desk/${post.id}`} />
            <Link className="button button-quiet" href={`/creator/desk/${post.id}?edit=1`}>Edit</Link>
            {post.archived || post.ownerRemoved ? (
              <button className="button button-quiet" type="submit" name="intent" value="restore">Restore</button>
            ) : (
              <>
                <button className="button button-quiet" type="submit" name="intent" value={post.featured ? "unfeature" : "feature"}>
                  {post.featured ? "Unfeature" : "Feature"}
                </button>
                <button className="button button-quiet" type="submit" name="intent" value="archive">Archive</button>
                <button className="button button-quiet" type="submit" name="intent" value="remove">Remove</button>
              </>
            )}
          </form>
        ) : null}
        {editing ? (
          <form className="form panel" action={saveOwnPiece}>
            <input type="hidden" name="workId" value={post.id} />
            <input type="hidden" name="intent" value="edit" />
            <h2>Edit this piece</h2>
            <label>
              Title
              <input name="title" required maxLength={160} defaultValue={post.title} />
            </label>
            <label>
              Category
              <select name="tone" required defaultValue={post.tone || ""}>
                {post.tone ? null : <option value="" disabled>Choose a category</option>}
                {categoryChoices.map((name) => <option key={name}>{name}</option>)}
              </select>
            </label>
            <label>
              {post.media === "Music" ? "Lyrics or notes" : "Description"}
              <textarea name="description" rows={8} defaultValue={text} />
            </label>
            {post.media === "Writing" ? (
              <label>
                Document
                <input name="link" defaultValue={post.link} placeholder="A PDF or text file, if the writing is attached" />
              </label>
            ) : null}
            {post.media === "Visual art" ? (
              <label>
                Picture
                <input name="link" defaultValue={picture ? post.link : ""} placeholder="https:// or /uploads/ picture" />
              </label>
            ) : null}
            {post.media === "Music" ? (
              <label>
                Link
                <input name="link" required defaultValue={post.link} placeholder="https://soundcloud.com/you/track" />
              </label>
            ) : null}
            <div className="task-actions">
              <button className="button" type="submit">Save changes</button>
              <Link className="button button-quiet" href={`/creator/desk/${post.id}`}>Cancel</Link>
            </div>
          </form>
        ) : null}
      </article>
      {talk === "feedbacks" && review === "edited" ? <p className="note">Your feedback is updated.</p> : null}
      {pieceNote === "saved" ? <p className="note">The piece is updated.</p> : null}
      {pieceNote === "title" ? <p className="note">Add a title of 160 characters or fewer.</p> : null}
      {pieceNote === "category" ? <p className="note">Choose a category.</p> : null}
      {pieceNote === "picture" ? <p className="note">Visual art needs a picture, or keep the description.</p> : null}
      {pieceNote === "music" ? <p className="note">Music needs a link that starts with http:// or https://.</p> : null}
      {pieceNote === "writing" ? <p className="note">Writing needs a description or an attached document.</p> : null}
      {talk === "feedbacks" && review === "unsent" ? <p className="note">That feedback is removed.</p> : null}
        {review === "reported" ? <p className="note">The report is in. A moderator can review it.</p> : null}
        {review === "already" ? <p className="note">You already reported that.</p> : null}
        {review === "self" ? <p className="note">You cannot report your own nomination.</p> : null}
        {review === "report" ? <p className="note">Choose a reason before sending the report.</p> : null}
      {review === "removed" ? <p className="note">That comment is removed.</p> : null}
      {review === "gif" ? <p className="note">That GIF is removed.</p> : null}
      {moderator ? (
        <section className="mod-bar" aria-label="Moderator actions">
          <form className="task-actions" action={applyModerationAction}>
            <input type="hidden" name="workId" value={post.id} />
            <input type="hidden" name="back" value={`/creator/desk/${post.id}`} />
            <button className="button button-quiet" type="submit" name="action" value="removed">Remove</button>
            <button className="button button-quiet" type="submit" name="action" value="hidden">Hide</button>
            <button className="button button-quiet" type="submit" name="action" value="kept available">Keep</button>
            <Link className="button button-quiet" href={post.creatorId ? `/moderator/users?account=${post.creatorId}` : "/moderator/users"}>Warn the creator</Link>
          </form>
        </section>
      ) : null}
      <nav className="talk-switch media-links" aria-label="Under this post">
        <a href={`/creator/desk/${post.id}`} aria-current={talk === "comments" ? "page" : undefined}>Comments</a>
        <a href={`/creator/desk/${post.id}?talk=feedbacks`} aria-current={talk === "feedbacks" ? "page" : undefined}>Feedbacks</a>
        {staff ? <a href={`/creator/desk/${post.id}?talk=nominations`} aria-current={talk === "nominations" ? "page" : undefined}>Nominations</a> : null}
      </nav>
      {talk === "nominations" ? (
        <section className="thread">
          {nominations.length === 0 ? <p className="meta-line">No nominations yet.</p> : null}
          {nominations.map((item) => {
            const ownNomination = Boolean(viewer && Number(item.mentor_id) === viewer.account_id);
            const nominationSignIn = `/sign-in?returnTo=${encodeURIComponent(`/creator/desk/${post.id}?talk=nominations`)}`;
            return (
              <article className="comment" key={item.nomination_id}>
                <p className="comment-by">
                  <PersonLink id={item.mentor_id} name={String(item.mentor_name)} />
                  {item.nominated_at ? <span>{formatWhen(String(item.nominated_at))}</span> : null}
                </p>
                <p className="flag">{item.status}{String(item.mentor_role) === "Talent Scout" ? " · Talent scout" : ""}</p>
                <p>{item.reason}</p>
                {ownNomination ? null : viewer ? (
                  <ReportNomination nominationId={Number(item.nomination_id)} returnTo={`/creator/desk/${post.id}`} />
                ) : (
                  <FlagLink href={nominationSignIn} label="Report this nomination" />
                )}
              </article>
            );
          })}
        </section>
      ) : (
        <CommentThread
          workId={post.id}
          comments={comments}
          canComment={canComment}
          notice={notice}
          creator={post.creator}
          showHeading={false}
          talk={talk}
          allowRoot={talk === "comments" || mentor}
          saved={talk === "feedbacks" && review === "saved"}
          viewerId={viewer?.account_id || 0}
          moderator={moderator}
          administrator={administrator}
          reportQueue={queue}
        />
      )}
      <p className="more">
        {mentor ? <Link href="/mentor/discover">Back to discover</Link> : null}
        {moderator ? <Link href="/moderator/reports">Back to reported work</Link> : null}
        {administrator ? <Link href="/administrator/content">Back to platform content</Link> : null}
        {!mentor && !moderator && !administrator ? <Link href="/feed">Back to the feed</Link> : null}
      </p>
    </main>
  );
}
