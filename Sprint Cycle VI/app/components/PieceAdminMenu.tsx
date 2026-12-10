"use client";

import { useState } from "react";
import { setContentVisibility } from "../lib/actions";
import { WarnForm } from "./WarnForm";

export function PieceAdminMenu({ workId, creatorId }: { workId: string; creatorId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="profile-menu-wrap">
      <button
        type="button"
        className="profile-menu"
        aria-expanded={open}
        aria-label={open ? "Close post actions" : "Post actions"}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="bars" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      </button>
      {open ? (
        <div className="profile-menu-list piece-admin-list">
          <form action={setContentVisibility}>
            <input type="hidden" name="workId" value={workId} />
            <input type="hidden" name="back" value={`/creator/desk/${workId}`} />
            <button type="submit" name="action" value="show">Show</button>
            <button type="submit" name="action" value="hide">Hide</button>
            <button type="submit" name="action" value="remove">Remove</button>
          </form>
          {creatorId ? <WarnForm accountId={Number(creatorId)} back={`/creator/desk/${workId}`} place="piece" appearance="menu" /> : null}
        </div>
      ) : null}
    </div>
  );
}
