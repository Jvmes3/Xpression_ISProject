import Link from "next/link";
import { moderateAccount } from "../lib/actions";
import { WarnForm } from "./WarnForm";

export function reportSubjectTitle(kind: "post" | "comment", name: string) {
  const text = name.replace(/\s+/g, " ").trim();
  const subject = text
    ? text.length > 80 ? `${text.slice(0, 77)}...` : text
    : kind === "comment" ? "Comment" : "Post";
  return `Reports under ${subject}`;
}

async function personHref(accountId: number) {
  if (!Number.isInteger(accountId) || accountId <= 0) return "";
  return `/profile/${accountId}`;
}

export async function ReportSubject({
  title,
  person,
  accountId,
  back,
  mode = "moderator",
}: {
  title: string;
  person: string;
  accountId: number;
  back: string;
  mode?: "moderator" | "administrator";
}) {
  const href = await personHref(accountId);
  return (
    <>
      <h1>{title}</h1>
      <div className="report-subject">
        <p className="report-person">{href ? <Link href={href}>{person}</Link> : person}</p>
        <div className="task-actions">
          <WarnForm accountId={accountId} back={back} place="report" />
          <form className="task-actions" action={moderateAccount}>
            <input type="hidden" name="accountId" value={accountId} />
            <input type="hidden" name="back" value={back} />
            <button className="button button-quiet" type="submit" name="task" value="kick">{mode === "administrator" ? "Suspend" : "Restrict"}</button>
            <button className="button button-quiet" type="submit" name="task" value="ban">{mode === "administrator" ? "Ban" : "Refer for ban"}</button>
          </form>
        </div>
      </div>
    </>
  );
}
