import { RoleSignIn } from "../../components/RoleSignIn";
import { uniqueSuggestions } from "../../components/suggestions";
import { accountLabel, canUseRole } from "../../lib/access";
import { db } from "../../lib/db";
import { currentAccount } from "../../lib/session";
import { EscalateForm } from "./form";

export const dynamic = "force-dynamic";

const notes: Record<string, string> = {
  sent: "The concern was sent to an administrator.",
  kind: "Choose user, post, policy, or technical concerns.",
  details: "Write the details before sending it.",
  title: "Add a title for the policy or technical concern.",
  choose: "Choose one of the suggestions.",
  account: "This sign-in is not a Moderator row in the database.",
};

export default async function EscalatePage({
  searchParams,
}: {
  searchParams: Promise<{ issue?: string }>;
}) {
  const account = await currentAccount();
  if (!canUseRole(account, "moderator")) {
    return (
      <RoleSignIn
        role="moderator"
        title="Escalate Serious Issues"
        next="/moderator/escalate"
        signedInAs={account ? accountLabel(account) : undefined}
      />
    );
  }

  const { issue = "" } = await searchParams;
  const [people] = await db().query<import("mysql2").RowDataPacket[]>(
    `SELECT account_id, name, role, email FROM account WHERE status <> 'banned' ORDER BY name`,
  );
  const [works] = await db().query<import("mysql2").RowDataPacket[]>(
    `SELECT w.work_id, w.title, a.name AS creator_name, IFNULL(w.description, '') AS description
     FROM creative_work AS w
     JOIN account AS a ON a.account_id = w.creator_id
     ORDER BY w.published_at DESC`,
  );
  const users = uniqueSuggestions(people.map((row) => ({
    value: String(row.account_id),
    label: String(row.name),
    hint: String(row.role),
    match: String(row.email),
  })));
  const posts = uniqueSuggestions(works.map((row) => ({
    value: String(row.work_id),
    label: String(row.title),
    hint: String(row.creator_name),
    match: `${row.creator_name} ${row.description}`,
  })));

  return (
    <main className="page">
      <p className="eyebrow">Community Moderator</p>
      <h1>Escalate Serious Issues</h1>
      <p className="lede">A moderator can escalate serious policy, safety, copyright, account, or technical concerns to an administrator.</p>
      {notes[issue] ? <p className="note">{notes[issue]}</p> : null}
      <EscalateForm users={users} posts={posts} />
    </main>
  );
}
