import { HistoryBoard } from "../../components/HistoryBoard";
import { RoleSignIn } from "../../components/RoleSignIn";
import { accountLabel, canUseRole } from "../../lib/access";
import { administratorHistory } from "../../lib/history";
import { currentAccount } from "../../lib/session";
import { accountForSession } from "../../lib/writes";

export const dynamic = "force-dynamic";

const tabs = [
  { id: "accounts", label: "Accounts" },
  { id: "applications", label: "Applications" },
  { id: "reports", label: "Reports" },
  { id: "actions", label: "Actions" },
];

export default async function AdministratorHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const account = await currentAccount();
  if (!canUseRole(account, "administrator")) {
    return <RoleSignIn role="administrator" title="Review history" next="/administrator/history" signedInAs={account ? accountLabel(account) : undefined} />;
  }
  const requested = (await searchParams).tab;
  const tab = tabs.some((item) => item.id === requested) ? requested! : "accounts";
  const admin = await accountForSession(account, "Administrator");
  const items = admin ? await administratorHistory(admin.account_id, tab) : [];
  return (
    <HistoryBoard
      eyebrow="Administrator"
      lede="Account status changes, application decisions, downloaded reports, and later changes to roles, categories, content, and settings."
      base="/administrator/history"
      tab={tab}
      tabs={tabs}
      empty={admin ? "Nothing in this tab yet." : "This sign-in is not an Administrator row in the database."}
      items={items}
    />
  );
}
