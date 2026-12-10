import { HistoryBoard } from "../../components/HistoryBoard";
import { RoleSignIn } from "../../components/RoleSignIn";
import { accountLabel, canUseRole } from "../../lib/access";
import { moderatorHistory } from "../../lib/history";
import { currentAccount } from "../../lib/session";
import { accountForSession } from "../../lib/writes";

export const dynamic = "force-dynamic";

const tabs = [
  { id: "cases", label: "Cases" },
  { id: "warnings", label: "Warnings" },
  { id: "nominations", label: "Nominations" },
  { id: "reports", label: "Reports" },
];

export default async function ModeratorHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const account = await currentAccount();
  if (!canUseRole(account, "moderator")) {
    return <RoleSignIn role="moderator" title="Review history" next="/moderator/history" signedInAs={account ? accountLabel(account) : undefined} />;
  }
  const requested = (await searchParams).tab;
  const tab = tabs.some((item) => item.id === requested) ? requested! : "cases";
  const moderator = await accountForSession(account, "Moderator");
  const items = moderator ? await moderatorHistory(moderator.account_id, moderator.name, tab) : [];
  return (
    <HistoryBoard
      eyebrow="Community Moderator"
      lede="Cases you decided, warnings and restrictions you recorded, nominations you approved or declined, and reports you filed."
      base="/moderator/history"
      tab={tab}
      tabs={tabs}
      empty={moderator ? "Nothing in this tab yet." : "This sign-in is not a Moderator row in the database."}
      items={items}
    />
  );
}
