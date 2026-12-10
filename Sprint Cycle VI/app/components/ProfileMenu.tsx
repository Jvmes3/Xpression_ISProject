"use client";

import Link from "next/link";
import { useState } from "react";

export function ProfileMenu() {
  const [open, setOpen] = useState(false);
  return (
    <div className="profile-menu-wrap">
      <button
        type="button"
        className="profile-menu"
        aria-expanded={open}
        aria-label={open ? "Close profile menu" : "Open profile menu"}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="bars" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      </button>
      {open ? (
        <div className="profile-menu-list">
          <Link href="/profile?shelf=archive" onClick={() => setOpen(false)}>Archive</Link>
          <Link href="/settings" onClick={() => setOpen(false)}>Settings and activity</Link>
        </div>
      ) : null}
    </div>
  );
}
