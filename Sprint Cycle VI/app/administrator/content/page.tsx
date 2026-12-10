import Link from "next/link";
import { PersonLink } from "../../components/PersonLink";
import { WarnForm } from "../../components/WarnForm";
import { RoleSignIn } from "../../components/RoleSignIn";
import { SuggestInput } from "../../components/SuggestInput";
import { uniqueSuggestions } from "../../components/suggestions";
import { accountLabel, canUseRole } from "../../lib/access";
import { setContentVisibility } from "../../lib/actions";
import { contentSearchSuggestions, listManagedWorks, searchPlatformContent } from "../../lib/finish";
import { currentAccount } from "../../lib/session";

export const dynamic = "force-dynamic";

const notes: Record<string, string> = {
  show: "The post is back on the feed.",
  hide: "The post is hidden from the feed.",
  remove: "The post is removed from the feed.",
  missing: "That post is not in the database.",
  invalid: "Choose show, hide, or remove.",
};

export default async function ContentPage({
  searchParams,
}: {
  searchParams: Promise<{ content?: string; title?: string; done?: string; q?: string }>;
}) {
  const account = await currentAccount();
  if (!canUseRole(account, "administrator")) {
    return <RoleSignIn role="administrator" title="Content" next="/administrator/content" signedInAs={account ? accountLabel(account) : undefined} />;
  }
  const params = await searchParams;
  const q = String(params.q || "").trim();
  const works = await listManagedWorks();
  const needle = q.toLowerCase();
  const shown = needle
    ? works.filter((work) => String(work.title).toLowerCase().includes(needle) || String(work.creator_name).toLowerCase().includes(needle))
    : works;
  const found = needle ? await searchPlatformContent(q) : null;
  const suggestions = uniqueSuggestions(await contentSearchSuggestions());
  const staff = params.done === "sent"
    ? "The warning was sent. They can read it in Notifications."
    : params.done === "empty"
      ? "Write the warning before sending it."
      : params.done === "self"
        ? "You cannot warn your own account."
        : "";
  const empty = needle && shown.length === 0 && found
    && found.comments.length === 0 && found.gifs.length === 0 && found.profiles.length === 0 && found.opportunities.length === 0;

  return (
    <main className="page">
      <p className="eyebrow">Administrator</p>
      <h1>Platform content</h1>
      <p className="lede">Search posts, comments, GIFs, profiles, and opportunities. Open one to show, hide, remove, warn, or close it.</p>
      {params.content && notes[params.content] ? <p className="note">{params.title ? `${params.title}: ` : ""}{notes[params.content]}</p> : null}
      {staff ? <p className="note">{staff}</p> : null}
      <form className="form" action="/administrator/content" method="get">
        <SuggestInput
          name="q"
          suggestions={suggestions}
          defaultValue={q}
          placeholder="Search a title, comment, name, or opportunity"
          ariaLabel="Search content"
        />
        <button className="button" type="submit">Search</button>
      </form>
      {empty ? <p className="note">Nothing matches that search.</p> : null}
      {shown.length ? (
        <section className="task-list" aria-label="Posts">
          {needle ? <h2>Posts</h2> : null}
          {shown.map((work) => (
            <article key={work.work_id} className="panel">
              <p className="flag">
                {work.media_type}
                {work.featured ? " · Featured" : ""}
                {Number(work.removed) ? " · Removed" : Number(work.archived) ? " · Hidden" : " · On the feed"}
              </p>
              <h2><Link href={`/creator/desk/${work.work_id}`}>{work.title}</Link></h2>
              <p className="meta-line">
                <PersonLink id={work.creator_id} name={String(work.creator_name)} photo={String(work.avatar_url || "")} />
              </p>
              <div className="task-actions">
                <form className="task-actions" action={setContentVisibility}>
                  <input type="hidden" name="workId" value={work.work_id} />
                  <button className="button" type="submit" name="action" value="show">Show</button>
                  <button className="button button-quiet" type="submit" name="action" value="hide">Hide</button>
                  <button className="button button-quiet" type="submit" name="action" value="remove">Remove</button>
                </form>
                <WarnForm accountId={Number(work.creator_id)} back="/administrator/content" place="content" />
              </div>
            </article>
          ))}
        </section>
      ) : null}
      {found && found.comments.length ? (
        <section className="task-list" aria-label="Comments">
          <h2>Comments</h2>
          {found.comments.map((row) => (
            <article key={row.comment_id} className="panel">
              <p className="flag">{String(row.author_name)} on {String(row.title)}</p>
              <p>{String(row.body || "").slice(0, 180)}</p>
              <Link className="button" href={`/creator/desk/${row.work_id}`}>Open the post</Link>
            </article>
          ))}
        </section>
      ) : null}
      {found && found.gifs.length ? (
        <section className="task-list" aria-label="GIFs">
          <h2>GIFs</h2>
          {found.gifs.map((row) => (
            <article key={`gif-${row.comment_id}`} className="panel">
              <p className="flag">{String(row.author_name)} on {String(row.title)}</p>
              <p>{String(row.body || "GIF")}</p>
              <Link className="button" href={`/creator/desk/${row.work_id}`}>Open the post</Link>
            </article>
          ))}
        </section>
      ) : null}
      {found && found.profiles.length ? (
        <section className="task-list" aria-label="Profiles">
          <h2>Profiles</h2>
          {found.profiles.map((row) => (
            <article key={row.account_id} className="panel">
              <p className="flag">{String(row.role)} · {String(row.status)}</p>
              <h2><Link href={`/profile/${row.account_id}`}>{String(row.name)}</Link></h2>
            </article>
          ))}
        </section>
      ) : null}
      {found && found.opportunities.length ? (
        <section className="task-list" aria-label="Opportunities">
          <h2>Opportunities</h2>
          {found.opportunities.map((row) => (
            <article key={row.opportunity_id} className="panel">
              <p className="flag">{String(row.scout_name)} · {String(row.status || "open")}</p>
              <h2><Link href={`/opportunities/${row.opportunity_id}`}>{String(row.title)}</Link></h2>
            </article>
          ))}
        </section>
      ) : null}
    </main>
  );
}
