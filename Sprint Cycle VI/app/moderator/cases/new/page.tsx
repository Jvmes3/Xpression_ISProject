import Link from "next/link";
import { NameLink } from "../../../components/PersonLink";
import { notFound, redirect } from "next/navigation";
import { RoleSignIn } from "../../../components/RoleSignIn";
import { accountLabel, canUseRole } from "../../../lib/access";
import { openReportCase } from "../../../lib/actions";
import { findWork, findWorkReport } from "../../../lib/records";
import { currentAccount } from "../../../lib/session";

export const dynamic = "force-dynamic";

const actions = ["kept available", "hidden", "removed"];
const statuses = ["open", "in review", "escalated", "closed"];

export default async function NewModerationCasePage({
  searchParams,
}: {
  searchParams: Promise<{ report?: string; work?: string; action?: string; case?: string }>;
}) {
  const account = await currentAccount();
  const query = await searchParams;
  const next = query.report
    ? `/moderator/cases/new?report=${query.report}`
    : `/moderator/cases/new?work=${query.work || ""}`;
  if (!canUseRole(account, "moderator")) {
    return (
      <RoleSignIn
        role="moderator"
        title="Moderation case"
        next={next}
        signedInAs={account ? accountLabel(account) : undefined}
      />
    );
  }

  const report = query.report ? await findWorkReport(query.report) : null;
  if (query.report && !report) notFound();
  if (report?.case_id) redirect(`/moderator/cases/${report.case_id}${query.action ? `?action=${encodeURIComponent(query.action)}` : ""}`);
  const work = !report && query.work ? await findWork(query.work, { includeArchived: true }) : null;
  if (!report && !work) notFound();

  const title = report ? String(report.title) : work?.title || "Piece";
  const chosen = actions.includes(query.action || "") ? query.action : "kept available";

  return (
    <main className="page">
      <p className="eyebrow">Community Moderator</p>
      <h1>{title}</h1>
      {report ? <p className="report-copy">{String(report.reason)}</p> : <p className="lede">This piece has not been reported. The decision you write here opens the case.</p>}
      {report ? (
        <p className="meta-line">
          <NameLink id={report.creator_id} name={String(report.creator_name)} />
          {" · reported by "}
          <NameLink id={report.reporter_id} name={String(report.reporter_name)} />
        </p>
      ) : work ? (
        <p className="meta-line"><NameLink id={work.creatorId} name={work.creator} /></p>
      ) : null}
      <p><Link href={`/creator/desk/${report ? report.work_id : work?.id}`}>Open the piece</Link></p>
      {query.case === "saved" ? <p className="note">The decision is saved.</p> : null}
      {query.case === "required" ? <p className="note">Write what you found before saving the decision.</p> : null}
      {query.case === "action" || query.case === "status" || query.case === "missing" ? <p className="note">Choose an action and a case status.</p> : null}
      {query.case === "account" ? <p className="note">This sign-in is not a Moderator row in the database.</p> : null}
      <form className="form panel" action={openReportCase}>
        <h2>Create the case</h2>
        <p className="meta-line">Write the findings, choose the action taken, and set the status. Close the case when it is resolved.</p>
        {report ? <input type="hidden" name="reportId" value={String(report.report_id)} /> : null}
        {!report && work ? <input type="hidden" name="workId" value={work.id} /> : null}
        <label>
          Findings
          <textarea name="findings" required placeholder="What you found when you reviewed the piece." />
        </label>
        <label>
          Action taken
          <select name="action" defaultValue={chosen || "kept available"}>
            {actions.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label>
          Case status
          <select name="caseStatus" defaultValue="open">
            {statuses.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <div className="task-actions">
          <button className="button" type="submit">Save case</button>
          <button className="button button-quiet" type="submit" name="close" value="yes">Close case</button>
        </div>
      </form>
      <p className="more"><Link href="/moderator/reports">Back to reported work</Link></p>
    </main>
  );
}
