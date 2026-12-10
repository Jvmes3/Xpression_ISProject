import { RoleHome } from "../../components/RoleHome";
import { RoleGate } from "../../components/RoleGate";
import { currentAccount } from "../../lib/session";

export const dynamic = "force-dynamic";

export default async function AdministratorDeskPage() {
  const account = await currentAccount();
  return (
    <RoleGate role="administrator" title="Administrator workspace" next="/administrator/desk">
      <RoleHome
        kicker={account?.email || "Administrator"}
        title="Administrator workspace"
        lede="Accounts, applications, and platform settings each have their own page."
        cards={[
          {
            title: "Accounts",
            text: "Search people, then activate, deactivate, suspend, or ban an account.",
            action: "Show accounts",
            href: "/administrator/accounts",
          },
          {
            title: "Roles",
            text: "Permissions for creators, mentors, talent scouts, moderators, and administrators.",
            action: "Show roles",
            href: "/administrator/roles",
          },
          {
            title: "Applications",
            text: "Approve or reject a creative mentor or talent scout application.",
            action: "Review applications",
            href: "/administrator/applications",
          },
          {
            title: "Categories",
            text: "Add a genre. It shows up when someone creates a post.",
            action: "Show categories",
            href: "/administrator/categories",
          },
          {
            title: "Content",
            text: "Search posts, comments, GIFs, profiles, and opportunities, then take action.",
            action: "Show content",
            href: "/administrator/content",
          },
          {
            title: "Reported activity",
            text: "Escalated cases, serious reports, copyright concerns, and fraudulent opportunities.",
            action: "Show reports",
            href: "/administrator/activity",
          },
          {
            title: "Analytics",
            text: "Reports on users, posts, comments, portfolios, opportunities, and moderation.",
            action: "Show analytics",
            href: "/administrator/analytics",
          },
          {
            title: "Settings",
            text: "Media types, upload limits, account policies, comments, and moderation rules.",
            action: "Show settings",
            href: "/administrator/settings",
          },
          {
            title: "Help tickets",
            text: "Tickets a moderator escalated.",
            action: "Show tickets",
            href: "/administrator/tickets",
          },
          {
            title: "Review history",
            text: "Account changes, application decisions, reports, and other actions from this account.",
            action: "Show history",
            href: "/administrator/history",
          },
        ]}
      />
    </RoleGate>
  );
}
