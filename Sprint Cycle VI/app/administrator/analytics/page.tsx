import { AnalyticsForm } from "./form";
import { RoleSignIn } from "../../components/RoleSignIn";
import { accountLabel, canUseRole } from "../../lib/access";
import { listAnalytics, presentSavedReport, reportedChoices } from "../../lib/finish";
import { listAccounts, listReports, listWorks } from "../../lib/records";
import { currentAccount } from "../../lib/session";

export const dynamic = "force-dynamic";

const notes: Record<string, string> = {
  saved: "The report is saved below.",
  date: "Use a real start date and end date.",
  range: "The end date has to be on or after the start date.",
  type: "Choose accounts or creative posts.",
  subject: "Choose one of the suggestions.",
  account: "This sign-in is not an Administrator row in the database.",
};

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ report?: string }>;
}) {
  const account = await currentAccount();
  if (!canUseRole(account, "administrator")) {
    return <RoleSignIn role="administrator" title="Analytics" next="/administrator/analytics" signedInAs={account ? accountLabel(account) : undefined} />;
  }
  const params = await searchParams;
  const [accounts, works, reports, saved, choices] = await Promise.all([
    listAccounts(),
    listWorks(),
    listReports(),
    listAnalytics(),
    reportedChoices(),
  ]);
  const openCases = reports.filter((report) => report.case_status === "open" || report.case_status === "in review" || report.case_status === "escalated");

  return (
    <main className="page">
      <p className="eyebrow">Administrator</p>
      <h1>Analytics and reports</h1>
      <p className="lede">Choose accounts or creative posts. Search suggests matches as you type. Then generate a report for a date range.</p>
      {params.report && notes[params.report] ? <p className="note">{notes[params.report]}</p> : null}
      <div className="cards">
        <article className="panel">
          <h2>{accounts.length}</h2>
          <p>Accounts</p>
        </article>
        <article className="panel">
          <h2>{works.length}</h2>
          <p>Posts on the feed</p>
        </article>
        <article className="panel">
          <h2>{openCases.length}</h2>
          <p>Open cases</p>
        </article>
      </div>
      <AnalyticsForm accounts={choices.accounts} posts={choices.posts} />
      <section className="panel">
        <h2>Saved reports</h2>
        {saved.length === 0 ? <p>No reports have been generated yet.</p> : null}
        {saved.map((item) => {
          const view = presentSavedReport(item);
          return (
            <article key={item.report_id} className="saved-report">
              <p className="flag">{view.type}</p>
              <h3>{view.title}</h3>
              <p className="meta-line">{item.date_from} to {item.date_to} · Generated {item.generated_at}</p>
              {view.detail.map((line, index) => (
                <p key={`${item.report_id}-${index}`} className={line === "Reports" ? "meta-line" : undefined}>{line}</p>
              ))}
              <p className="more"><a href={`/administrator/analytics/${item.report_id}`}>Download</a></p>
            </article>
          );
        })}
      </section>
    </main>
  );
}
