"use client";

import { useState } from "react";
import { SuggestInput } from "../../components/SuggestInput";
import type { Suggestion } from "../../components/suggestions";
import { escalateIssue } from "../../lib/actions";

export function EscalateForm({
  users,
  posts,
}: {
  users: Suggestion[];
  posts: Suggestion[];
}) {
  const [kind, setKind] = useState("");
  const titled = kind === "policy" || kind === "technical";

  return (
    <form className="form panel" action={escalateIssue}>
      <label>
        Concern
        <select name="kind" required value={kind} onChange={(event) => setKind(event.target.value)}>
          <option value="">Choose a concern</option>
          <option value="user">User</option>
          <option value="post">Post</option>
          <option value="policy">Policy</option>
          <option value="technical">Technical concerns</option>
        </select>
      </label>
      {kind === "user" ? (
        <label>
          User
          <SuggestInput
            mode="choice"
            name="subjectId"
            required
            suggestions={users}
            placeholder="Search a user"
            ariaLabel="Search a user"
          />
        </label>
      ) : null}
      {kind === "post" ? (
        <label>
          Post
          <SuggestInput
            mode="choice"
            name="subjectId"
            required
            suggestions={posts}
            placeholder="Search a post"
            ariaLabel="Search a post"
          />
        </label>
      ) : null}
      {titled ? (
        <label>
          Title
          <input
            name="title"
            required
            maxLength={160}
            placeholder={kind === "policy" ? "Title the policy concern" : "Title the technical concern"}
          />
        </label>
      ) : null}
      <label>
        Details
        <textarea name="details" required maxLength={2000} placeholder="Describe the escalation for an administrator." />
      </label>
      <button className="button" type="submit">Send to an administrator</button>
    </form>
  );
}
