import type { ReactNode } from "react";
import type { MentorCard as MentorRecord } from "../lib/records";
import { siteSuggestions } from "../lib/records";
import { NameLink } from "./PersonLink";
import { SuggestInput } from "./SuggestInput";
import { uniqueSuggestions } from "./suggestions";

function countLabel(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

export function MentorCard({
  mentor,
  selected = false,
  children,
}: {
  mentor: MentorRecord;
  selected?: boolean;
  children?: ReactNode;
}) {
  const initial = mentor.name.slice(0, 1).toUpperCase();
  return (
    <article className={selected ? "panel mentor-card is-selected" : "panel mentor-card"}>
      <div className="mentor-id">
        <div className="mentor-avatar" aria-hidden="true">
          {mentor.avatar ? <img src={mentor.avatar} alt="" /> : initial}
        </div>
        <div>
          {selected ? <p className="flag">Selected</p> : null}
          <h2><NameLink id={mentor.account_id} name={mentor.name} /></h2>
          <p className="meta-line">{mentor.discipline || "Creative Mentor"}</p>
          <p className="meta-line">{countLabel(mentor.likes, "like", "likes")}</p>
          <p className="meta-line">{countLabel(mentor.feedbacks, "feedback", "feedbacks")}</p>
        </div>
      </div>
      <p><strong>Bio. </strong>{mentor.bio || "This mentor has not added a bio yet."}</p>
      {mentor.quote ? (
        <blockquote className="mentor-quote">
          <p>{mentor.quote}</p>
          <p className="meta-line">{mentor.quotePiece} · {mentor.quoteLikes === 1 ? "1 like" : `${mentor.quoteLikes} likes`}</p>
        </blockquote>
      ) : null}
      {children}
    </article>
  );
}

export async function MentorFinder({
  action,
  q,
  sort,
  extra,
}: {
  action: string;
  q: string;
  sort: string;
  extra?: Record<string, string>;
}) {
  function href(next: string) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (next) params.set("sort", next);
    for (const [key, value] of Object.entries(extra || {})) {
      if (value) params.set(key, value);
    }
    const query = params.toString();
    return query ? `${action}?${query}` : action;
  }

  const label = sort === "rating" ? "Filter: Highest rated" : sort === "feedbacks" ? "Filter: Most feedbacks" : "Filter";
  const catalog = await siteSuggestions();
  const suggestions = uniqueSuggestions(
    catalog.people
      .filter((person) => person.role === "Mentor")
      .map((person) => ({
        value: person.name,
        label: person.name,
        hint: person.discipline,
        match: `${person.discipline} ${person.interests} ${person.bio}`,
      })),
  );
    <form className="discover" action={action} method="get">
      {sort ? <input type="hidden" name="sort" value={sort} /> : null}
      {Object.entries(extra || {}).map(([key, value]) => value ? <input key={key} type="hidden" name={key} value={value} /> : null)}
      <label className="search">
        <span className="sr-only">Search by name</span>
        <input name="q" defaultValue={q} placeholder="Search by name" />
      </label>
      <button className="button" type="submit">Search</button>
      <details className="filter-menu filter-icon">
        <summary>{label}</summary>
        <div className="filter-panel">
          <a href={href(sort === "rating" ? "" : "rating")} aria-current={sort === "rating" ? "page" : undefined}>Highest rated</a>
          <a href={href(sort === "feedbacks" ? "" : "feedbacks")} aria-current={sort === "feedbacks" ? "page" : undefined}>Most feedbacks</a>
        </div>
      </details>
    </form>
  );
}
