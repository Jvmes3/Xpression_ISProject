import { HistoryBoard } from "../../components/HistoryBoard";
import { RoleSignIn } from "../../components/RoleSignIn";
import { accountLabel, canUseRole } from "../../lib/access";
import { scoutHistory } from "../../lib/history";
import { currentAccount } from "../../lib/session";
import { accountForSession } from "../../lib/writes";

export const dynamic = "force-dynamic";

const tabs = [
  { id: "opportunities", label: "Opportunities" },
  { id: "invitations", label: "Invitations" },
  { id: "messages", label: "Messages" },
  { id: "saved", label: "Saved" },
  { id: "bookmarks", label: "Bookmark" },
  { id: "following", label: "Following" },
];

export default async function ScoutHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const account = await currentAccount();
  if (!canUseRole(account, "scout")) {
    return <RoleSignIn role="scout" title="Review history" next="/scout/history" signedInAs={account ? accountLabel(account) : undefined} />;
  }
  const requested = (await searchParams).tab;
  const tab = tabs.some((item) => item.id === requested) ? requested! : "opportunities";
  const scout = await accountForSession(account, "Talent Scout");
  const items = scout ? await scoutHistory(scout.account_id, tab) : [];
  return (
    <HistoryBoard
      eyebrow="Talent Scout"
      lede="Opportunities you created, invitations you sent, messages, saved pieces, and creators you follow."
      base="/scout/history"
      tab={tab}
      tabs={tabs}
      empty={scout ? "Nothing in this tab yet." : "This sign-in is not a Talent Scout row in the database."}
      items={items}
    />
  );
}
