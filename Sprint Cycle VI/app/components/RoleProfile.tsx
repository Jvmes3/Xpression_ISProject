import Link from "next/link";
import { canUseRole } from "../lib/access";
import { followState, listFollowPeople } from "../lib/finish";
import { listProfileCards, mentorCounts, profileStat, profileTabs } from "../lib/records";
import { currentAccount } from "../lib/session";
import { accountForSession } from "../lib/writes";
import { AccountStaff } from "./AccountStaff";
import { ProfileActions } from "./ProfileActions";
import { ReportAccount } from "./ReportFlag";
import { WarningList } from "./WarningList";

export async function RoleProfile({
  accountId,
  name,
  initial,
  role,
  roleLabel,
  discipline = "",
  bio,
  interests = "",
  website = "",
  photoUrl = "",
  mine = false,
  tab = "",
  saved = false,
  report = "",
  follow = "",
  staff = "",
}: {
  accountId: number;
  name: string;
  initial: string;
  role: string;
  roleLabel: string;
  discipline?: string;
  bio: string;
  interests?: string;
  website?: string;
  photoUrl?: string;
  mine?: boolean;
  tab?: string;
  saved?: boolean;
  report?: string;
  follow?: string;
  staff?: string;
}) {
  const tabs = profileTabs(role);
  const peopleTab = tab === "followers" || tab === "following" ? tab : "";
  const selected = peopleTab ? "" : tabs.some((item) => item.id === tab) ? tab : tabs[0]?.id || "";
  const base = mine ? "/profile" : `/profile/${accountId}`;
  const viewer = await currentAccount();
  const viewerRow = viewer && viewer.status === "active" ? await accountForSession(viewer) : null;
  const people = await followState(viewerRow?.account_id || 0, accountId);
  const names = peopleTab ? await listFollowPeople(accountId, peopleTab) : [];
  const mentor = role === "Mentor" ? await mentorCounts(accountId) : null;
  const stat = mentor ? null : await profileStat(accountId, role);
  const cards = selected ? await listProfileCards(accountId, role, selected) : [];
  const self = Boolean(viewerRow && viewerRow.account_id === accountId);
  const owner = mine || self;
  const staffMode = !owner && viewer
    ? canUseRole(viewer, "administrator")
      ? "administrator"
      : canUseRole(viewer, "moderator")
        ? "moderator"
        : ""
    : "";
  const actionBase = peopleTab
    ? `${base}?tab=${peopleTab}`
    : selected && selected !== tabs[0]?.id
      ? `${base}?tab=${selected}`
      : base;

  function tabHref(id: string) {
    const first = tabs[0]?.id;
    if (id === first) return base;
    return `${base}?tab=${id}`;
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
            {mentor ? (
              <>
                <span><strong>{mentor.likes}</strong> {mentor.likes === 1 ? "like" : "likes"}</span>
                <span><strong>{mentor.feedbacks}</strong> {mentor.feedbacks === 1 ? "feedback" : "feedbacks"}</span>
              </>
            ) : (
              <span><strong>{stat?.count ?? 0}</strong> {stat?.label}</span>
            )}
            <Link href={`${base}?tab=followers`} aria-current={peopleTab === "followers" ? "page" : undefined}><strong>{people.followers}</strong> followers</Link>
            <Link href={`${base}?tab=following`} aria-current={peopleTab === "following" ? "page" : undefined}><strong>{people.following}</strong> following</Link>
          </p>
          <p className="portfolio-fullname">{roleLabel}{discipline ? ` · ${discipline}` : ""}</p>
          <p className="portfolio-bio">{bio.trim() || "No bio yet."}</p>
          {interests ? <p className="meta-line">Interests: {interests}</p> : null}
          {website ? <p className="meta-line"><a href={website}>{website.replace(/^https?:\/\//, "")}</a></p> : null}
          <ProfileActions
            mine={owner}
            accountId={accountId}
            base={actionBase}
            following={people.followingThis}
            signedIn={Boolean(viewer && viewer.status === "active")}
          />
          {!owner && viewerRow ? <ReportAccount accountId={accountId} returnTo={base} /> : null}
          {staffMode ? <AccountStaff accountId={accountId} back={`/profile/${accountId}`} mode={staffMode} /> : null}
        </div>
      </section>
      {saved ? <p className="note">Profile saved.</p> : null}
      {follow === "self" ? <p className="note">You cannot follow your own profile.</p> : null}
      {follow === "missing" ? <p className="note">That profile cannot be followed.</p> : null}
      {follow === "account" ? <p className="note">This sign-in is not a row in the database yet.</p> : null}
      {report === "sent" ? <p className="note">The report is in. A moderator can review it.</p> : null}
      {report === "already" ? <p className="note">You already reported this profile for that reason.</p> : null}
      {report === "self" ? <p className="note">You cannot report your own profile.</p> : null}
      {report === "reason" ? <p className="note">Choose a reason. If you choose Other, add a short explanation.</p> : null}
      {staff ? <p className="note">{staff}</p> : null}
      {(owner || staffMode) && Number.isInteger(accountId) ? (
        <WarningList accountId={accountId} canLift={Boolean(staffMode)} back={`/profile/${accountId}`} />
      ) : null}
      {peopleTab ? (
        <section className="panel people-list">
          <h2>{peopleTab === "followers" ? "Followers" : "Following"}</h2>
          {names.length === 0 ? (
            <p className="people-empty">
              {peopleTab === "followers" ? "No followers yet." : "Not following anyone yet."}
            </p>
          ) : (
            <div className="task-list">
              {names.map((person) => (
                <Link key={person.id} className="open-card" href={`/profile/${person.id}`}>
                  <h3>{person.name}</h3>
                  <p className="meta-line">{roleName(person.role)}</p>
                </Link>
              ))}
            </div>
          )}
        </section>
      ) : tabs.length > 0 ? (
        <>
          <nav className="post-switch" aria-label="Profile">
            {tabs.map((item) => (
              <Link key={item.id} href={tabHref(item.id)} aria-current={selected === item.id ? "page" : undefined} aria-label={item.label} title={item.label}>
                <ProfileIcon id={item.id} />
              </Link>
            ))}
          </nav>
          <div className="post-grid">
            {cards.length === 0 ? <p className="post-empty">Nothing here yet.</p> : null}
            {cards.map((card) => (
              <Link key={card.key} className="post-cell" href={card.href}>
                <span>{card.flag}</span>
                <strong>{card.title}</strong>
              </Link>
            ))}
          </div>
        </>
      ) : null}
    </main>
  );
}

function roleName(role: string) {
  if (role === "Mentor") return "Creative Mentor";
  if (role === "Moderator") return "Community Moderator";
  return role;
}

function ProfileIcon({ id }: { id: string }) {
  if (id === "nominations") return <StarIcon />;
  if (id === "comments") return <CommentIcon />;
  if (id === "opportunities") return <CalendarIcon />;
  if (id === "invitations") return <MailIcon />;
  if (id === "cases") return <ShieldIcon />;
  if (id === "actions") return <CheckIcon />;
  if (id === "content") return <GridIcon />;
  return <FeedbackIcon />;
}

function FeedbackIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H11l-4 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m12 3 2.4 5.6L20.5 9.4l-4.2 3.8 1.2 5.8L12 16.2 6.5 19l1.2-5.8L3.5 9.4l6.1-.8z" />
    </svg>
  );
}

function CommentIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 6h14v2H5zM5 11h14v2H5zM5 16h9v2H5z" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 3h2v2h8V3h2v2h2v15H4V5h2zM6 9h12v9H6z" />
    </svg>
  );
}

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 6h18v12H3zM4 7.5 12 13l8-5.5" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3 5 6v6c0 4.2 2.8 7.2 7 9 4.2-1.8 7-4.8 7-9V6z" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9.2 16.6 4.8 12.2l1.4-1.4 3 3 8.6-8.6 1.4 1.4z" />
    </svg>
  );
}

function GridIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" />
    </svg>
  );
}
