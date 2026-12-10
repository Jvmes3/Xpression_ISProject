import { HistoryBoard } from "../../components/HistoryBoard";
import { RoleSignIn } from "../../components/RoleSignIn";
import { accountLabel, canUseRole } from "../../lib/access";
import { creatorHistory } from "../../lib/history";
import { currentAccount } from "../../lib/session";
import { accountForSession } from "../../lib/writes";

export const dynamic = "force-dynamic";

const tabs = [
  { id: "posts", label: "Posts" },
  { id: "comments", label: "Comments" },
  { id: "requests", label: "Requests" },
  { id: "replies", label: "Replies" },
  { id: "saved", label: "Saved" },
  { id: "following", label: "Following" },
  { id: "invitations", label: "Invitations" },
  { id: "messages", label: "Messages" },
  { id: "reports", label: "Reports" },
];

export default async function CreatorHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const account = await currentAccount();
  if (!canUseRole(account, "creator")) {
    return <RoleSignIn role="creator" title="Review history" next="/creator/history" signedInAs={account ? accountLabel(account) : undefined} />;
  }
  const requested = (await searchParams).tab;
  const tab = tabs.some((item) => item.id === requested) ? requested! : "posts";
  const creator = await accountForSession(account, "Creator");
  const items = creator ? await creatorHistory(creator.account_id, creator.name, tab) : [];
  return (
    <HistoryBoard
      eyebrow="Creator"
      lede="Posts, comments, requests, replies, saved work, follows, invitations, messages, and reports from this account."
      base="/creator/history"
      tab={tab}
      tabs={tabs}
      empty={creator ? "Nothing in this tab yet." : "This sign-in is not a Creator row in the database."}
      items={items}
    />
  );
}
