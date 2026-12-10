"use client";

import { useState } from "react";
import { SuggestInput } from "../../components/SuggestInput";
import { uniqueSuggestions } from "../../components/suggestions";
import { createAnalyticsReport } from "../../lib/actions";
import type { ReportChoice } from "../../lib/finish";

const placeholders: Record<string, string> = {
  accounts: "Search a reported account",
  "creative posts": "Search a reported post",
};

export function AnalyticsForm({
  accounts,
  posts,
}: {
  accounts: ReportChoice[];
  posts: ReportChoice[];
}) {
  const [type, setType] = useState("");
  const list = type === "accounts" ? accounts : type === "creative posts" ? posts : [];
  const suggestions = uniqueSuggestions(list.map((item) => ({
    value: item.id,
    label: item.label,
    hint: item.hint,
    match: item.match,
  })));

  return (
    <form className="form panel" action={createAnalyticsReport}>
      <label>
        Report
        <select
          name="reportType"
          required
          value={type}
          onChange={(event) => setType(event.target.value)}
        >
          <option value="">Choose a report</option>
          <option value="accounts">accounts</option>
          <option value="creative posts">creative posts</option>
        </select>
      </label>
      {type ? (
        <>
          <label>
            Search
            <SuggestInput
              key={type}
              mode="choice"
              name="subjectId"
              required
              suggestions={suggestions}
              placeholder={placeholders[type]}
              ariaLabel={placeholders[type]}
            />
          </label>
          {list.length === 0 ? <p className="note">Nothing in that list has been reported.</p> : null}
          <label>
            From
            <input name="dateFrom" type="date" required />
          </label>
          <label>
            To
            <input name="dateTo" type="date" required />
          </label>
          <button className="button" type="submit">Generate report</button>
        </>
      ) : null}
    </form>
  );
}
