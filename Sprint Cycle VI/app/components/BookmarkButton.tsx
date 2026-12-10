"use client";

import { useState } from "react";
import { bookmarkWork, toggleSavedWork } from "../lib/actions";

export function SaveOrBookmark({
  workId,
  saved = false,
  label = "",
}: {
  workId: string;
  saved?: boolean;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [ask, setAsk] = useState(false);
  const [name, setName] = useState(label);

  return (
    <div className="bookmark-box">
      <button
        type="button"
        className="button button-quiet"
        aria-expanded={open}
        onClick={() => {
          setOpen((value) => !value);
          setAsk(false);
        }}
      >
        Save or Bookmark
      </button>
      {open ? (
        <div className="bookmark-ask">
          <form action={toggleSavedWork}>
            <input type="hidden" name="workId" value={workId} />
            <button className="button button-quiet" type="submit">{saved ? "Unsave" : "Save"}</button>
          </form>
          {ask ? (
            <form action={bookmarkWork}>
              <input type="hidden" name="workId" value={workId} />
              <label>
                Bookmark as:
                <input
                  name="label"
                  maxLength={80}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="A name you will remember"
                  aria-label="Bookmark as:"
                />
              </label>
              <button className="button" type="submit">Save bookmark</button>
              {label ? <button className="button button-quiet" type="submit" name="remove" value="yes">Remove bookmark</button> : null}
            </form>
          ) : (
            <button type="button" className="button button-quiet" onClick={() => setAsk(true)}>
              {label ? "Bookmarked" : "Bookmark"}
            </button>
          )}
        </div>
      ) : null}
    </div>
  );
}
