"use client";

import { useState } from "react";
import { moderateAccount } from "../lib/actions";

export function WarnForm({
  accountId,
  back,
  place,
  appearance = "button",
}: {
  accountId: number;
  back: string;
  place: "profile" | "content" | "report" | "piece" | "comment";
  appearance?: "button" | "comment" | "menu";
}) {
  const [open, setOpen] = useState(false);
  const closedClass = appearance === "comment" ? "comment-action" : appearance === "menu" ? "piece-menu-item" : "button button-quiet";
  if (!open) {
    return (
      <button className={closedClass} type="button" onClick={() => setOpen(true)}>
        Warn
      </button>
    );
  }
  return (
    <form className={appearance === "button" ? "warn-compose" : "warn-compose warn-compose-fit"} action={moderateAccount}>
      <input type="hidden" name="accountId" value={accountId} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="place" value={place} />
      <input name="body" required maxLength={1000} placeholder="Write the warning" aria-label="Warning" autoComplete="off" />
      <button className="ig-send" type="submit" name="task" value="warn" aria-label="Send warning">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3.2 11.2 20.8 3.2 14.2 20.8l-2.6-6.4z" />
        </svg>
      </button>
      <button className={appearance === "comment" ? "comment-action" : "button button-quiet"} type="button" onClick={() => setOpen(false)}>Cancel</button>
    </form>
  );
}
