"use client";

import Link from "next/link";
import { useState } from "react";
import { reportAccount, reportComment, reportMessage, reportNomination, reportOpportunity, reportPiece } from "../lib/comment-actions";
import { reportReasons } from "../lib/report-reasons";

export function ReportMark({ reasons, href }: { reasons: string[]; href: string }) {
  const [open, setOpen] = useState(false);
  const list = reasons.map((item) => item.trim()).filter(Boolean);
  if (!href || list.length === 0) return null;
  const shown = list.slice(0, 3);
  const more = list.length > 3;
  return (
    <span className="report-mark-wrap">
      <button
        className={open ? "report-mark is-open" : "report-mark"}
        type="button"
        aria-expanded={open}
        aria-label="Reports"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOpen((value) => !value);
        }}
      >
        !
      </button>
      {open ? (
        <span className="report-pop" onClick={(event) => event.stopPropagation()}>
          {shown.map((reason, index) => (
            <span className="report-pop-line" key={`${index}-${reason.slice(0, 40)}`}>{reason}</span>
          ))}
          <span className="report-pop-more">
            {more ? <span>...</span> : null}
            <Link href={href}>View reports</Link>
          </span>
        </span>
      ) : null}
    </span>
  );
}

export function FlagLink({ href, label }: { href: string; label: string }) {
  return (
    <Link className="comment-action" href={href}>
      {label.replace(/^Report this /, "Report ")}
    </Link>
  );
}

function ReasonFields() {
  const [category, setCategory] = useState<string>(reportReasons[0]);
  return (
    <>
      <label>
        Reason
        <select name="category" required value={category} onChange={(event) => setCategory(event.target.value)}>
          {reportReasons.map((reason) => <option key={reason}>{reason}</option>)}
        </select>
      </label>
      <label>
        Details
        <textarea
          name="details"
          rows={3}
          required={category === "Other"}
          placeholder={category === "Other" ? "Tell a moderator what is wrong." : "Anything else they should know. Optional."}
        />
      </label>
    </>
  );
}

export function ReportFlag({
  workId,
  commentId,
  talk = "comments",
}: {
  workId: string;
  commentId?: number;
  talk?: "comments" | "feedbacks";
}) {
  const [open, setOpen] = useState(false);
  const label = commentId ? "Report this comment" : "Report this post";
  return (
    <div className={commentId ? "report-flag" : "report-flag report-flag-post"}>
      <button
        className={open ? "comment-action is-on" : "comment-action"}
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {open ? "Cancel" : "Report"}
      </button>
      {open ? (
        <form className="comment-form report-form" action={commentId ? reportComment : reportPiece}>
          <input type="hidden" name="workId" value={workId} />
          <input type="hidden" name="talk" value={talk} />
          {commentId ? <input type="hidden" name="commentId" value={commentId} /> : null}
          <ReasonFields />
          <div className="compose-actions">
            <button className="button" type="submit">Send report</button>
            <button className="button button-quiet" type="button" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

export function ReportMessage({ messageId, withId }: { messageId: number; withId: number }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="report-flag report-flag-message">
      <button className={open ? "comment-action is-on" : "comment-action"} type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {open ? "Cancel" : "Report"}
      </button>
      {open ? (
        <form className="comment-form report-form" action={reportMessage}>
          <input type="hidden" name="messageId" value={messageId} />
          <input type="hidden" name="withId" value={withId} />
          <ReasonFields />
          <div className="compose-actions">
            <button className="button" type="submit">Send report</button>
            <button className="button button-quiet" type="button" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

function ReportChoice({
  action,
  fields,
}: {
  action: (formData: FormData) => void | Promise<void>;
  fields: Record<string, string | number>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="report-flag">
      <button className={open ? "comment-action is-on" : "comment-action"} type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {open ? "Cancel" : "Report"}
      </button>
      {open ? (
        <form className="comment-form report-form" action={action}>
          {Object.entries(fields).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <ReasonFields />
          <div className="compose-actions">
            <button className="button" type="submit">Send report</button>
            <button className="button button-quiet" type="button" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

export function ReportNomination({ nominationId, returnTo }: { nominationId: number; returnTo: string }) {
  return <ReportChoice action={reportNomination} fields={{ nominationId, returnTo }} />;
}

export function ReportOpportunity({ opportunityId, returnTo }: { opportunityId: number; returnTo: string }) {
  return <ReportChoice action={reportOpportunity} fields={{ opportunityId, returnTo }} />;
}

export function ReportAccount({ accountId, returnTo }: { accountId: number; returnTo: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="report-flag">
      <button className={open ? "button button-quiet is-on" : "button button-quiet"} type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {open ? "Cancel" : "Report"}
      </button>
      {open ? (
        <form className="comment-form report-form" action={reportAccount}>
          <input type="hidden" name="accountId" value={accountId} />
          <input type="hidden" name="returnTo" value={returnTo} />
          <ReasonFields />
          <div className="compose-actions">
            <button className="button" type="submit">Send report</button>
            <button className="button button-quiet" type="button" onClick={() => setOpen(false)}>Cancel</button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
