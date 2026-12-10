import Link from "next/link";
import { currentAccount } from "../lib/session";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const account = await currentAccount();
  if (!account) {
    return (
      <main className="page">
        <h1>Settings and activity</h1>
        <p className="lede">Sign in to open your settings.</p>
        <p><Link className="button" href="/sign-in?returnTo=%2Fsettings">Sign in</Link></p>
      </main>
    );
  }

  const items = [
    { href: "/saved", label: "Saved/Bookmarks", text: "Posts you saved, and bookmarks you named." },
    { href: "/activity", label: "Your activity", text: "Comments, feedback, and opportunities from this account." },
    { href: "/notifications", label: "Notifications", text: "Comments, feedback, invitations, messages, and reports for your role." },
    { href: "/messages", label: "Messages", text: "Conversations your role is allowed to open." },
    { href: "/profile/edit", label: "Edit profile", text: "Name, photo, interests, and bio." },
  ];

  return (
    <main className="page">
      <p className="eyebrow">Profile</p>
      <h1>Settings and activity</h1>
      <div className="settings-list">
        {items.map((item) => (
          <Link key={item.href} href={item.href}>
            <strong>{item.label}</strong>
            <span>{item.text}</span>
          </Link>
        ))}
      </div>
    </main>
  );
}
