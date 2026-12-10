import Link from "next/link";
import { NameLink } from "../../components/PersonLink";
import { SuggestInput } from "../../components/SuggestInput";
import { uniqueSuggestions } from "../../components/suggestions";
import { RoleSignIn } from "../../components/RoleSignIn";
import { WarnForm } from "../../components/WarnForm";
import { accountLabel, canUseRole } from "../../lib/access";
import { applyModerationAction } from "../../lib/actions";
import { listReports } from "../../lib/records";
import { currentAccount } from "../../lib/session";

export const dynamic = "force-dynamic";

export default async function ModeratorReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; case?: string; piece?: string; before?: string; action?: string; mod?: string; done?: string; who?: string; word?: string }>;
}) {
  const account = await currentAccount();
  if (!canUseRole(account, "moderator")) {
    return (
      <RoleSignIn
        role="moderator"
        title="Reported work"
        next="/moderator/reports"
        signedInAs={account ? accountLabel(account) : undefined}
      />
    );
  }

  const { case: caseNote, piece, before, action, mod, done, who, word, q: rawQuery } = await searchParams;
  const q = rawQuery?.trim() || "";
  const reports = await listReports(q);
  const suggestionRows = q ? await listReports("") : reports;
  const suggestions = uniqueSuggestions(suggestionRows.flatMap((report) => [
    { value: report.title, label: report.title, hint: report.creator_name, match: `${report.reason} ${report.creator_name}` },
    { value: report.creator_name, label: report.creator_name, hint: "Creator", match: report.title },
  ]));

  return (
    <main className="page">
      <p className="eyebrow">Community Moderator</p>
      <h1>Reported work</h1>
      <p className="lede">Keep, hide, or remove a reported piece, or warn the creator. Open the case to write findings, set the status, and close it when it is resolved.</p>
      {caseNote === "saved" ? <p className="note">{piece || "That piece"} was {before || "unchanged"} and is now {action}.</p> : null}
      {mod === "removed" ? <p className="note">{piece || "That piece"} is removed.</p> : null}
      {mod === "hidden" ? <p className="note">{piece || "That piece"} is hidden from the feed.</p> : null}
      {mod === "kept available" ? <p className="note">{piece || "That piece"} stays on the feed.</p> : null}
      {done === "sent" ? <p className="note">The warning was sent. They can read it in Notifications.</p> : null}
      {done === "empty" ? <p className="note">Write the warning before sending it.</p> : null}
      {done === "self" ? <p className="note">You cannot warn your own account.</p> : null}
      {done === "saved" && who && word ? <p className="note">{who} was {word}.</p> : null}
      {caseNote === "account" || done === "account" ? <p className="note">This sign-in is not a Moderator row in the database.</p> : null}
      <form className="discover" action="/moderator/reports" method="get">
        <SuggestInput name="q" defaultValue={q} suggestions={suggestions} placeholder="Title, creator, or reason" ariaLabel="Search reports" className="discover-search" />
        <button className="button" type="submit">Search</button>
      </form>
      <div className="task-list">
        {reports.length === 0 ? <p>No reports match that search.</p> : null}
        {reports.map((report) => (
          <article key={report.report_id} className="panel">
            <p className="flag">{report.case_status || "No case"}{report.action_taken ? ` · ${report.action_taken}` : ""}</p>
            <h2><Link href={`/creator/desk/${report.work_id}`}>{report.title}</Link></h2>
            <p className="meta-line">
              <NameLink id={report.creator_id} name={report.creator_name} />
              {" · reported by "}
              <NameLink id={report.reporter_id} name={report.reporter_name} />
            </p>
            <p className="report-copy">{report.reason}</p>
            {report.findings ? <p className="report-copy findings">{report.findings}</p> : null}
            <div className="task-actions">
              <form className="task-actions" action={applyModerationAction}>
                <input type="hidden" name="workId" value={report.work_id} />
                <input type="hidden" name="back" value="/moderator/reports" />
                <button className="button button-quiet" type="submit" name="action" value="kept available">Keep</button>
                <button className="button button-quiet" type="submit" name="action" value="hidden">Hide</button>
                <button className="button button-quiet" type="submit" name="action" value="removed">Remove</button>
              </form>
              <WarnForm accountId={Number(report.creator_id)} back="/moderator/reports" place="report" />
              <Link className="button button-quiet" href={`/creator/desk/${report.work_id}`}>Open the piece</Link>
              <Link className="button" href={report.case_id ? `/moderator/cases/${report.case_id}` : `/moderator/cases/new?report=${report.report_id}`}>
                {report.case_id ? "Update the case" : "Open the case"}
              </Link>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
