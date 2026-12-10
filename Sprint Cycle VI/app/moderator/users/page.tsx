import Link from "next/link";
import { NameLink } from "../../components/PersonLink";
import { ReportSubject, reportSubjectTitle } from "../../components/ReportSubject";
import { WarnForm } from "../../components/WarnForm";
import { dismissCommentReport, dismissStoredReport, removeComment } from "../../lib/comment-actions";
import { RoleSignIn } from "../../components/RoleSignIn";
import { accountLabel, canUseRole } from "../../lib/access";
import { applyModerationAction, moderateAccount } from "../../lib/actions";
import { findAccountName, listUserReports } from "../../lib/records";
import { currentAccount } from "../../lib/session";

export const dynamic = "force-dynamic";

const sourceLabel: Record<string, string> = {
  account: "Account",
  post: "Post",
  comment: "Comment",
  nomination: "Nomination",
  opportunity: "Opportunity",
};

export default async function ModeratorUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ account?: string; work?: string; comment?: string; done?: string; who?: string; word?: string; mod?: string; piece?: string }>;
}) {
  const account = await currentAccount();
  if (!canUseRole(account, "moderator")) {
    return (
      <RoleSignIn
        role="moderator"
        title="Reported users"
        next="/moderator/users"
        signedInAs={account ? accountLabel(account) : undefined}
      />
    );
  }

  const query = await searchParams;
  const focus = Number(query.account);
  const workId = Number(query.work);
  const commentId = Number(query.comment);
  const reports = await listUserReports();
  const opened = Number.isInteger(commentId)
    ? reports.filter((item) => String(item.source) === "comment" && Number(item.comment_id) === commentId)
    : Number.isInteger(workId)
      ? reports.filter((item) => String(item.source) === "post" && Number(item.work_id) === workId)
      : null;
  const ordered = opened
    ?? (Number.isInteger(focus)
      ? [
          ...reports.filter((item) => Number(item.account_id) === focus),
          ...reports.filter((item) => Number(item.account_id) !== focus),
        ]
      : reports);
  const focused = Number.isInteger(focus) ? reports.some((item) => Number(item.account_id) === focus) : false;
  const missing = !opened && Number.isInteger(focus) && !focused ? await findAccountName(query.account || "") : null;
  const openedItem = opened?.[0];
  const openedKind = openedItem && String(openedItem.source) === "comment" ? "comment" : "post";
  const heading = openedItem
    ? reportSubjectTitle(openedKind, openedKind === "comment" ? String(openedItem.body || "") : String(openedItem.title || ""))
    : "Reported users";
  const openedBack = Number.isInteger(commentId)
    ? `/moderator/users?comment=${commentId}`
    : `/moderator/users?work=${workId}`;

  return (
    <main className="page">
      <p className="eyebrow">Community Moderator</p>
      {openedItem ? (
        <ReportSubject
          title={heading}
          person={String(openedItem.name)}
          accountId={Number(openedItem.account_id)}
          back={openedBack}
        />
      ) : (
        <>
          <h1>{heading}</h1>
          <p className="lede">Warn, restrict, or refer a reported account. Keep, hide, or remove a reported post. Open the case to write findings and close it when it is resolved.</p>
        </>
      )}
      {query.mod === "removed" ? <p className="note">{query.piece || "That piece"} is removed.</p> : null}
      {query.mod === "hidden" ? <p className="note">{query.piece || "That piece"} is hidden from the feed.</p> : null}
      {query.mod === "kept available" ? <p className="note">{query.piece || "That piece"} stays on the feed.</p> : null}
      {query.done === "sent" ? <p className="note">The warning was sent. They can read it in Notifications.</p> : null}
      {query.done === "empty" ? <p className="note">Write the warning before sending it.</p> : null}
      {query.done === "removed" ? <p className="note">That comment is removed.</p> : null}
      {query.done === "dismissed" ? <p className="note">That report is dismissed.</p> : null}
      {query.done === "saved" && query.who && query.word ? <p className="note">{query.who} was {query.word}.</p> : null}
      {query.done === "self" ? <p className="note">You cannot take that action on your own account.</p> : null}
      {query.done === "missing" || query.done === "invalid" || query.done === "account" ? <p className="note">That action did not save.</p> : null}
      {opened ? <p className="note"><Link href="/moderator/users">All reported users</Link></p> : null}
      {missing ? <p className="note"><NameLink id={missing.account_id} name={String(missing.name)} /> has no report on file.</p> : null}
      <div className="task-list">
        {ordered.length === 0 ? <p>{opened ? "That report is no longer on file." : "No accounts have been reported."}</p> : null}
        {ordered.map((item) => {
          const pieceId = item.work_id == null ? "" : String(item.work_id);
          const href = kind === "opportunity" && pieceId
            ? `/opportunities/${pieceId}`
            : pieceId && kind !== "account"
              ? `/creator/desk/${pieceId}${String(item.channel) === "feedbacks" ? "?talk=feedbacks" : ""}`
              : "";
          const source = sourceLabel[String(item.source)] || "Report";
          const kind = String(item.source);
          const reporter = String(item.reporter_name || "");
          return (
            <article
              key={`${item.source}-${item.report_id}`}
              className={opened || Number(item.account_id) === focus ? "panel is-reported" : "panel"}
            >
              <p className="flag">{source} · {item.case_status || "No case"} · {String(item.reported_at)}</p>
              <h2><NameLink id={item.account_id} name={String(item.name)} /></h2>
              {reporter ? <p className="meta-line">Reported by <NameLink id={item.reporter_id} name={reporter} /></p> : null}
              {opened ? null : <p className="meta-line">{String(item.email)}{item.title ? ` · ${String(item.title)}` : ""}</p>}
              <p className="report-copy">{String(item.reason)}</p>
              {item.findings ? <p className="report-copy findings">{String(item.findings)}</p> : null}
              <div className="task-actions">
                {kind === "post" && pieceId ? (
                  <form className="task-actions" action={applyModerationAction}>
                    <input type="hidden" name="workId" value={pieceId} />
                    <input type="hidden" name="back" value="/moderator/users" />
                    <button className="button button-quiet" type="submit" name="action" value="kept available">Keep</button>
                    <button className="button button-quiet" type="submit" name="action" value="hidden">Hide</button>
                    <button className="button button-quiet" type="submit" name="action" value="removed">Remove</button>
                  </form>
                ) : null}
                <WarnForm accountId={Number(item.account_id)} back="/moderator/users" place="report" />
                <form className="task-actions" action={moderateAccount}>
                  <input type="hidden" name="accountId" value={String(item.account_id)} />
                  <input type="hidden" name="back" value="/moderator/users" />
                  <button className="button button-quiet" type="submit" name="task" value="kick">Restrict</button>
                  <button className="button button-quiet" type="submit" name="task" value="ban">Refer for ban</button>
                </form>
                {kind === "nomination" || kind === "opportunity" ? (
                  <form action={dismissStoredReport}>
                    <input type="hidden" name="source" value={kind} />
                    <input type="hidden" name="reportId" value={String(item.report_id)} />
                    <button className="button button-quiet" type="submit">Dismiss report</button>
                  </form>
                ) : null}
                {kind === "comment" && item.comment_id ? (
                  <>
                    <form action={removeComment}>
                      <input type="hidden" name="workId" value={pieceId} />
                      <input type="hidden" name="commentId" value={String(item.comment_id)} />
                      <input type="hidden" name="talk" value={String(item.channel) === "feedbacks" ? "feedbacks" : "comments"} />
                      <input type="hidden" name="back" value="/moderator/users" />
                      <button className="button button-quiet" type="submit">Remove comment</button>
                    </form>
                    <form action={dismissCommentReport}>
                      <input type="hidden" name="reportId" value={String(item.report_id)} />
                      <button className="button button-quiet" type="submit">Dismiss report</button>
                    </form>
                  </>
                ) : null}
                {href ? <Link className="button button-quiet" href={href}>{kind === "opportunity" ? "Open the opportunity" : "Open the piece"}</Link> : null}
                <Link
                  className="button"
                  href={kind === "post"
                    ? item.case_id
                      ? `/moderator/cases/${item.case_id}`
                      : `/moderator/cases/new?report=${item.report_id}`
                    : `/moderator/users/case?source=${item.source}&report=${item.report_id}`}
                >
                  {item.case_id ? "Update the case" : "Open the case"}
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </main>
  );
}
