import Link from "next/link";
import { notFound } from "next/navigation";
import { NameLink } from "../../../components/PersonLink";
import { RoleSignIn } from "../../../components/RoleSignIn";
import { accountLabel, canUseRole } from "../../../lib/access";
import { saveUserCase } from "../../../lib/actions";
import { findUserCase } from "../../../lib/records";
import { currentAccount } from "../../../lib/session";

export const dynamic = "force-dynamic";

const statuses = ["open", "in review", "escalated", "closed"];
const accountActions = ["noted", "warned", "restricted", "referred for ban"];
const commentActions = ["noted", "comment removed", "report dismissed"];

const notes: Record<string, string> = {
  saved: "The case is saved.",
  required: "Write what you found before saving the case.",
  action: "Choose an action taken.",
  status: "Choose a case status.",
  missing: "That report is not on file.",
  self: "You cannot open a case on your own account.",
  account: "This sign-in is not a Moderator row in the database.",
};

export default async function UserCasePage({
  searchParams,
}: {
  searchParams: Promise<{ source?: string; report?: string; case?: string }>;
}) {
  const query = await searchParams;
  const source = query.source === "comment" || query.source === "account" || query.source === "nomination" || query.source === "opportunity"
    ? query.source
    : "";
  const next = `/moderator/users/case?source=${source}&report=${query.report || ""}`;
  const account = await currentAccount();
  if (!canUseRole(account, "moderator")) {
    return <RoleSignIn role="moderator" title="Moderation case" next={next} signedInAs={account ? accountLabel(account) : undefined} />;
  }
  if (!source) notFound();
  const report = await findUserCase(source, query.report || "");
  if (!report) notFound();
  const actions = source === "comment" ? commentActions : accountActions;
  const chosen = actions.includes(String(report.action_taken || "")) ? String(report.action_taken) : actions[0];
  const status = statuses.includes(String(report.case_status || "")) ? String(report.case_status) : "open";

  return (
    <main className="page">
      <p className="eyebrow">Community Moderator</p>
      <h1>{report.case_id ? "Update the case" : "Create the case"}</h1>
      <p className="report-copy">{String(report.reason)}</p>
      {(source === "comment" || source === "nomination" || source === "opportunity") && report.body ? <p className="report-copy quoted">{String(report.body)}</p> : null}
      <p className="meta-line">
        <NameLink id={report.account_id} name={String(report.name)} />
        {report.title ? ` · ${String(report.title)}` : ""}
      </p>
      <p><Link href={`/profile/${report.account_id}`}>Open the profile</Link></p>
      {query.case && notes[query.case] ? <p className="note">{notes[query.case]}</p> : null}
      <form className="form panel" action={saveUserCase}>
        <h2>{report.case_id ? "Update the case" : "Create the case"}</h2>
        <p className="meta-line">Write the findings, choose the action taken, and set the status. Close the case when it is resolved.</p>
        <input type="hidden" name="source" value={source} />
        <input type="hidden" name="reportId" value={String(report.report_id)} />
        <label>
          Findings
          <textarea name="findings" required defaultValue={report.findings ? String(report.findings) : ""} placeholder="What you found when you reviewed this report." />
        </label>
        <label>
          Action taken
          <select name="action" defaultValue={chosen}>
            {actions.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label>
          Case status
          <select name="caseStatus" defaultValue={status}>
            {statuses.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <div className="task-actions">
          <button className="button" type="submit">Save case</button>
          <button className="button button-quiet" type="submit" name="close" value="yes">Close case</button>
        </div>
      </form>
      <p className="more"><Link href="/moderator/users">Back to reported users</Link></p>
    </main>
  );
}
