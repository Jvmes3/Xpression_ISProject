import { RoleHome } from "../../components/RoleHome";
import { RoleGate } from "../../components/RoleGate";
import { currentAccount } from "../../lib/session";

export const dynamic = "force-dynamic";

export default async function ModeratorDeskPage() {
  const account = await currentAccount();
  return (
    <RoleGate role="moderator" title="Moderator workspace" next="/moderator/desk">
      <RoleHome
        kicker={account?.email || "Community Moderator"}
        title="Moderator workspace"
        lede="Reports, users, nominations, and tickets each have their own page."
        cards={[
          {
            title: "Reported work",
            text: "Open a reported piece and create or update its case. Record findings, the action taken, and the status, then close it when it is resolved.",
            action: "Show reports",
            href: "/moderator/reports",
          },
          {
            title: "Reported users",
            text: "Open a case for a reported account. Record findings, warn, restrict, or refer it to an administrator, then close it when it is resolved.",
            action: "Show users",
            href: "/moderator/users",
          },
          {
            title: "Featured nominations",
            text: "Pieces mentors have asked to feature.",
            action: "Show nominations",
            href: "/moderator/nominations",
          },
          {
            title: "Help tickets",
            text: "Reply, resolve, set aside, or escalate a ticket.",
            action: "Show tickets",
            href: "/moderator/tickets",
          },
          {
            title: "Escalate Issues",
            text: "Send a serious policy, safety, copyright, account, or technical concern to an administrator.",
            action: "Escalate Serious Issues",
            href: "/moderator/escalate",
          },
          {
            title: "Review history",
            text: "Cases, warnings, nomination decisions, and reports from this account.",
            action: "Show history",
            href: "/moderator/history",
          },
        ]}
      />
    </RoleGate>
  );
}
