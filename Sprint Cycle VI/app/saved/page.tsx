import Link from "next/link";
import { NameLink } from "../components/PersonLink";
import { ReportMark } from "../components/ReportFlag";
import { canUseRole, reportQueue, reportsPage } from "../lib/access";
import { listFollowPeople, listSavedCreators } from "../lib/finish";
import { listSavedWorks, reportReasonByWork } from "../lib/records";
import { currentAccount } from "../lib/session";
import { accountForSession } from "../lib/writes";

export const dynamic = "force-dynamic";

export default async function SavedPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const account = await currentAccount();
  if (!account) {
    return (
      <main className="page">
        <p className="eyebrow">Settings and activity</p>
        <h1>Saved/Bookmarks</h1>
        <p className="lede">Sign in to see posts you saved and bookmarks you named.</p>
        <p><Link className="button" href="/sign-in?returnTo=%2Fsaved">Sign in</Link></p>
      </main>
    );
  }

  const params = await searchParams;
  const tab = params.tab === "bookmark" ? "bookmark" : "save";
  const record = await accountForSession(account);
  const works = record ? await listSavedWorks(record.account_id) : [];
  const savedPosts = works.filter((work) => work.kept);
  const bookmarkGroups = bookmarkGroupsFrom(works.filter((work) => work.bookmark));
  const following = record ? await listFollowPeople(record.account_id, "following") : [];
  const scout = canUseRole(account, "scout") && record ? await accountForSession(account, "Talent Scout") : null;
  const savedCreators = scout ? await listSavedCreators(scout.account_id) : [];
  const queue = reportQueue(account);
  const reported = queue ? await reportReasonByWork() : {};

  return (
    <main className="page">
      <p className="eyebrow">Settings and activity</p>
      <h1>Saved/Bookmarks</h1>
      <p className="lede">Save keeps posts, creators, and people you follow. Bookmark groups pieces under a name you choose.</p>
      {!record ? <p className="note">This sign-in is not a row in the database yet.</p> : null}
      <nav className="talk-switch media-links" aria-label="Saved and bookmarks">
        <Link href="/saved?tab=save" aria-current={tab === "save" ? "page" : undefined}>Save</Link>
        <Link href="/saved?tab=bookmark" aria-current={tab === "bookmark" ? "page" : undefined}>Bookmark</Link>
      </nav>
      {tab === "save" ? (
        <>
          {savedPosts.length === 0 ? <p>No saved posts yet. Open a piece and choose Save.</p> : null}
          <div className="task-list">
            {savedPosts.map((work) => (
              <article key={work.id} className="panel">
                <p className="flag">{work.media}</p>
                <h2>
                  <Link href={`/creator/desk/${work.id}`}>{work.title}</Link>
                  {queue && reported[work.id]?.length ? <ReportMark reasons={reported[work.id]} href={reportsPage(queue, "work", work.id)} /> : null}
                </h2>
                <p className="meta-line"><NameLink id={work.creatorId} name={work.creator} /></p>
              </article>
            ))}
          </div>
          {scout ? (
            <section className="panel">
              <h2>Saved creators</h2>
              {savedCreators.length === 0 ? <p>No saved creators yet. Search creators and choose Save creator.</p> : null}
              <div className="task-list">
                {savedCreators.map((person) => (
                  <Link key={person.id} className="open-card" href={`/profile/${person.id}`}>
                    <h3>{person.name}</h3>
                    <p className="meta-line">{[person.discipline, person.interests].filter(Boolean).join(" · ") || "Creator"}</p>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
          <section className="panel">
            <h2>Following</h2>
            {following.length === 0 ? <p>You are not following anyone yet. Open a profile and choose Follow.</p> : null}
            <div className="task-list">
              {following.map((person) => (
                <Link key={person.id} className="open-card" href={`/profile/${person.id}`}>
                  <h3>{person.name}</h3>
                  <p className="meta-line">{person.role === "Mentor" ? "Creative Mentor" : person.role === "Moderator" ? "Community Moderator" : person.role}</p>
                </Link>
              ))}
            </div>
          </section>
        </>
      ) : (
        <>
          {bookmarkGroups.length === 0 ? <p>No bookmarks yet. Open a piece and choose Bookmark, then name it.</p> : null}
          <div className="task-list">
            {bookmarkGroups.map((group) => (
              <section key={group.title} className="panel">
                <h2>{group.title}</h2>
                <div className="task-list">
                  {group.works.map((work) => (
                    <article key={work.id}>
                      <p className="flag">{work.media}</p>
                      <h3>
                        <Link href={`/creator/desk/${work.id}`}>{work.title}</Link>
                        {queue && reported[work.id]?.length ? <ReportMark reasons={reported[work.id]} href={reportsPage(queue, "work", work.id)} /> : null}
                      </h3>
                      <p className="meta-line"><NameLink id={work.creatorId} name={work.creator} /></p>
                    </article>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </main>
  );
}

function bookmarkGroupsFrom<T extends { bookmark: string }>(works: T[]) {
  const groups: { title: string; works: T[] }[] = [];
  for (const work of works) {
    const found = groups.find((group) => group.title.toLowerCase() === work.bookmark.toLowerCase());
    if (found) found.works.push(work);
    else groups.push({ title: work.bookmark, works: [work] });
  }
  return groups;
}
