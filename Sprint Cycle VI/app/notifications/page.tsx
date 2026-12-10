import Link from "next/link";
import { listNotices, noticeTabs } from "../lib/finish";
import { currentAccount } from "../lib/session";
import { accountForSession } from "../lib/writes";

export const dynamic = "force-dynamic";

const notes: Record<string, string> = {
  accepted: "You accepted the invitation.",
  declined: "You declined the invitation.",
  same: "That invitation was already answered.",
  account: "This sign-in is not a Creator row in the database.",
  invalid: "Choose accept or decline.",
};

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string; tab?: string }>;
}) {
  const account = await currentAccount();
  if (!account) {
    return (
      <main className="page">
        <h1>Notifications</h1>
        <p className="lede">Sign in to see activity on your account.</p>
        <p><Link className="button" href="/sign-in?returnTo=%2Fnotifications">Sign in</Link></p>
      </main>
    );
  }

  const params = await searchParams;
  const person = account.status === "active" ? await accountForSession(account) : null;
  const tabs = noticeTabs(person?.role || "");
  const tab = tabs.some((item) => item.id === params.tab) ? String(params.tab) : tabs[0].id;
  const notices = person ? (await listNotices(person.account_id, person.role)).filter((item) => item.tab === tab) : [];
  const current = tabs.find((item) => item.id === tab);

  return (
    <main className="page">
      <p className="eyebrow">Activity</p>
      <h1>Notifications</h1>
      <p className="lede">These tabs follow your role. Open a notice to go to that comment, piece, invitation, message, report, or warning.</p>
      {params.invite && notes[params.invite] ? <p className="note">{notes[params.invite]}</p> : null}
      {!person ? <p className="note">This sign-in is not a row in the database yet.</p> : null}
      <nav className="talk-switch media-links" aria-label="Notification types">
        {tabs.map((item) => (
          <Link key={item.id} href={`/notifications?tab=${item.id}`} aria-current={tab === item.id ? "page" : undefined}>
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="task-list">
        {notices.length === 0 ? <p>No {current?.label.toLowerCase()} yet.</p> : null}
        {notices.map((item) => (
          <Link key={item.id} className="panel open-card" href={item.href}>
            <p className="flag">{item.kind}</p>
            <h2>{item.title}</h2>
            <p>{item.detail}</p>
            <p className="meta-line">{item.when} · {item.meta}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
