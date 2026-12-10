import Link from "next/link";
import { canUseRole, reportQueue, reportsPage } from "../lib/access";
import { followState, listFollowPeople } from "../lib/finish";
import { reportReasonByWork, type WorkCard } from "../lib/records";
import { currentAccount } from "../lib/session";
import { accountForSession } from "../lib/writes";
import { saveOwnPiece } from "../lib/actions";
import { AccountStaff } from "./AccountStaff";
import { ProfileActions } from "./ProfileActions";
import { ReportAccount, ReportMark } from "./ReportFlag";
import { WarningList } from "./WarningList";

const postKinds = ["Writing", "Visual art", "Music"] as const;

export async function PortfolioView({
  name,
  initial,
  discipline,
  bio,
  website = "",
  music = "",
  practices = "",
  interests = "",
  photoUrl = "",
  openToCommissions,
  status,
  works,
  creatorId,
  mine = false,
  tab = "work",
  media = "",
  shelf = "",
  saved = false,
  report = "",
  piece = "",
  follow = "",
  staff = "",
}: {
  name: string;
  initial: string;
  discipline: string;
  bio: string;
  website?: string;
  music?: string;
  practices?: string;
  interests?: string;
  photoUrl?: string;
  openToCommissions: boolean;
  status: string;
  works: WorkCard[];
  creatorId: string;
  mine?: boolean;
  tab?: "work" | "about" | "followers" | "following";
  media?: string;
  shelf?: string;
  saved?: boolean;
  report?: string;
  piece?: string;
  follow?: string;
  staff?: string;
}) {
  const base = mine ? "/profile" : `/profile/${creatorId}`;
  const selectedMedia = postKinds.includes(media as (typeof postKinds)[number]) ? media : "";
  const archiveShelf = mine && shelf === "archive";
  const visible = works.filter((work) => mine || (!work.archived && !work.ownerRemoved));
  const shelfWorks = archiveShelf
    ? visible.filter((work) => work.archived || work.ownerRemoved)
    : visible.filter((work) => !work.archived && !work.ownerRemoved);
  const shown = selectedMedia ? shelfWorks.filter((work) => work.media === selectedMedia) : shelfWorks;
  const viewer = await currentAccount();
  const viewerRow = viewer && viewer.status === "active" ? await accountForSession(viewer) : null;
  const creatorNumber = Number(creatorId);
  const people = Number.isInteger(creatorNumber) ? await followState(viewerRow?.account_id || 0, creatorNumber) : { followers: 0, following: 0, followingThis: false };
  const names = tab === "followers" || tab === "following" ? await listFollowPeople(creatorNumber, tab) : [];
  const queue = reportQueue(viewer);
  const reported = queue ? await reportReasonByWork() : {};
  const practiceLine = practices || discipline;
  const ownProfile = mine || Boolean(viewerRow && viewerRow.account_id === creatorNumber);
  const staffMode = !ownProfile && viewer
    ? canUseRole(viewer, "administrator")
      ? "administrator"
      : canUseRole(viewer, "moderator")
        ? "moderator"
        : ""
    : "";

  function hrefFor(next: "work" | "about" | "followers" | "following") {
    if (next === "work") return base;
    return `${base}?tab=${next}`;
  }

  function listHref(nextShelf: "showcase" | "archive", nextMedia: string) {
    const params = new URLSearchParams();
    if (nextShelf === "archive") params.set("shelf", "archive");
    if (nextMedia) params.set("media", nextMedia);
    const query = params.toString();
    return query ? `${base}?${query}` : base;
  }

  function mediaHref(value: string) {
    const nextMedia = !value || value === selectedMedia ? "" : value;
    return listHref(archiveShelf ? "archive" : "showcase", nextMedia);
  }

  return (
    <main className="page">
      <section className="portfolio-head">
        <div className="portfolio-avatar" aria-hidden="true">
          {photoUrl ? <img src={photoUrl} alt="" /> : initial}
        </div>
        <div className="portfolio-id">
          <h1>{name}</h1>
          <p className="portfolio-stats">
            <Link href={hrefFor("work")}><strong>{visible.filter((work) => !work.archived && !work.ownerRemoved).length}</strong> posts</Link>
            <Link href={hrefFor("followers")} aria-current={tab === "followers" ? "page" : undefined}><strong>{people.followers}</strong> followers</Link>
            <Link href={hrefFor("following")} aria-current={tab === "following" ? "page" : undefined}><strong>{people.following}</strong> following</Link>
          </p>
          <p className="portfolio-fullname">{practiceLine || "Creator"}{openToCommissions ? " · Open to commissions" : ""}</p>
          <p className="portfolio-bio">{bio || "No bio yet."}</p>
          {interests ? <p className="meta-line">Interests: {interests}</p> : null}
          {website ? <p className="meta-line"><a href={website}>{website.replace(/^https?:\/\//, "")}</a></p> : null}
          {music ? <p className="meta-line"><a href={music}>{music.replace(/^https?:\/\//, "")}</a></p> : null}
          <p className="meta-line">{status}</p>
          <ProfileActions
            mine={ownProfile}
            accountId={creatorNumber}
            base={selectedMedia ? `${base}?media=${encodeURIComponent(selectedMedia)}` : base}
            following={people.followingThis}
            signedIn={Boolean(viewer && viewer.status === "active")}
          />
          {!ownProfile && viewerRow ? <ReportAccount accountId={creatorNumber} returnTo={base} /> : null}
          {staffMode ? <AccountStaff accountId={creatorNumber} back={`/profile/${creatorNumber}`} mode={staffMode} /> : null}
        </div>
      </section>

      {saved ? <p className="note">Profile saved.</p> : null}
      {piece === "saved" ? <p className="note">That post is updated.</p> : null}
      {piece === "removed" ? <p className="note">A moderator removed that post, so it cannot be restored.</p> : null}
      {report === "sent" ? <p className="note">The report is in. A moderator can review it.</p> : null}
      {report === "already" ? <p className="note">You already reported this profile for that reason.</p> : null}
      {report === "self" ? <p className="note">You cannot report your own profile.</p> : null}
      {report === "reason" ? <p className="note">Choose a reason. If you choose Other, add a short explanation.</p> : null}
      {follow === "self" ? <p className="note">You cannot follow your own profile.</p> : null}
      {follow === "missing" ? <p className="note">That profile cannot be followed.</p> : null}
      {follow === "account" ? <p className="note">This sign-in is not a row in the database yet.</p> : null}
      {staff ? <p className="note">{staff}</p> : null}
      {(ownProfile || staffMode) && Number.isInteger(creatorNumber) ? (
        <WarningList accountId={creatorNumber} canLift={Boolean(staffMode)} back={`/profile/${creatorNumber}`} />
      ) : null}

      {tab === "followers" || tab === "following" ? (
        <section className="panel people-list">
          <h2>{tab === "followers" ? "Followers" : "Following"}</h2>
          {names.length === 0 ? (
            <p className="people-empty">
              {tab === "followers" ? "No followers yet." : "Not following anyone yet."}
            </p>
          ) : (
            <div className="task-list">
              {names.map((person) => (
                <Link key={person.id} className="open-card" href={`/profile/${person.id}`}>
                  <h3>{person.name}</h3>
                  <p className="meta-line">{person.role === "Mentor" ? "Creative Mentor" : person.role === "Moderator" ? "Community Moderator" : person.role}</p>
                </Link>
              ))}
            </div>
          )}
        </section>
      ) : tab === "about" ? (
        <section className="panel">
          <h2>About</h2>
          <p>{bio || "This creator has not added a bio yet."}</p>
          <p className="meta-line">{practiceLine || "No discipline listed"}</p>
          {interests ? <p className="meta-line">Interests: {interests}</p> : null}
        </section>
      ) : (
        <>
          <nav className="post-switch" aria-label="Post types">
          {mine && !archiveShelf ? (
            <p className="meta-line">Published work stays on this profile. Reorder it, or edit, feature, archive, and remove a piece.</p>
          ) : null}
          {archiveShelf ? <p className="meta-line">These posts are off your profile. Restore puts one back.</p> : null}
            <Link href={mediaHref("")} aria-current={selectedMedia ? undefined : "page"} aria-label="All posts" title="All">
              <GridIcon />
            </Link>
            <Link href={mediaHref("Writing")} aria-current={selectedMedia === "Writing" ? "page" : undefined} aria-label="Writing" title="Writing">
              <WritingIcon />
            </Link>
            <Link href={mediaHref("Visual art")} aria-current={selectedMedia === "Visual art" ? "page" : undefined} aria-label="Visual art" title="Visual art">
              <VisualIcon />
            </Link>
            <Link href={mediaHref("Music")} aria-current={selectedMedia === "Music" ? "page" : undefined} aria-label="Music" title="Music">
              <MusicIcon />
            </Link>
          </nav>
          <div className="post-grid">
            {shown.length === 0 ? (
              <p className="post-empty">
                {archiveShelf
                  ? "Nothing is archived."
                  : selectedMedia
                    ? `No ${selectedMedia.toLowerCase()} posts yet.`
                    : "No posts yet."}
              </p>
            ) : null}
            {shown.map((work, index) => {
              const edge = shown.length === 1 ? "only" : index === 0 ? "first" : index === shown.length - 1 ? "last" : "middle";
              const back = listHref(archiveShelf ? "archive" : "showcase", selectedMedia);
              return (
                <div key={work.id} className="post-slot">
                  <Link className="post-cell" href={`/creator/desk/${work.id}`} data-media={work.media}>
                    <span>
                      {work.media}
                      {work.featured ? " · Featured" : ""}
                      {work.ownerRemoved ? " · Removed" : work.archived ? " · Archived" : ""}
                    </span>
                    <strong>{work.title}</strong>
                  </Link>
                  {queue && reported[work.id]?.length ? (
                    <ReportMark reasons={reported[work.id]} href={reportsPage(queue, "work", work.id)} />
                  ) : null}
                  {mine ? (
                    <form className="post-manage" action={saveOwnPiece}>
                      <input type="hidden" name="workId" value={work.id} />
                      <input type="hidden" name="back" value={back} />
                      {selectedMedia ? <input type="hidden" name="media" value={selectedMedia} /> : null}
                      {archiveShelf ? (
                        <button className="button button-quiet" type="submit" name="intent" value="restore">Restore</button>
                      ) : (
                        <>
                          <Link className="button button-quiet" href={`/creator/desk/${work.id}?edit=1`}>Edit</Link>
                          <button className="button button-quiet" type="submit" name="intent" value="earlier" disabled={edge === "first" || edge === "only"}>Move up</button>
                          <button className="button button-quiet" type="submit" name="intent" value="later" disabled={edge === "last" || edge === "only"}>Move down</button>
                          <button className="button button-quiet" type="submit" name="intent" value={work.featured ? "unfeature" : "feature"}>
                            {work.featured ? "Unfeature" : "Feature"}
                          </button>
                          <button className="button button-quiet" type="submit" name="intent" value="archive">Archive</button>
                          <button className="button button-quiet" type="submit" name="intent" value="remove">Remove</button>
                        </>
                      )}
                    </form>
                  ) : null}
                </div>
              );
            })}
          </div>
        </>
      )}
    </main>
  );
}

function GridIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />
    </svg>
  );
}

function WritingIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 5h14v2H5zM5 11h14v2H5zM5 17h9v2H5z" />
    </svg>
  );
}

function VisualIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 6h16v12H4zM4 15l4-4 3 3 2-2 5 5" />
    </svg>
  );
}

function MusicIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 17a3 3 0 1 1-2-2.83V6l10-2v9.17A3 3 0 1 1 15 16V7.2L9 8.4z" />
    </svg>
  );
}
