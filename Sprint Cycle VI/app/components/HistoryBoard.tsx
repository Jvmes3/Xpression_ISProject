import Link from "next/link";
import type { HistoryItem } from "../lib/history";

export function HistoryBoard({
  eyebrow,
  lede,
  base,
  tab,
  tabs,
  empty,
  items,
}: {
  eyebrow: string;
  lede: string;
  base: string;
  tab: string;
  tabs: { id: string; label: string }[];
  empty: string;
  items: HistoryItem[];
}) {
  const groups = grouped(items);
  return (
    <main className="page">
      <p className="eyebrow">{eyebrow}</p>
      <h1>Review history</h1>
      <p className="lede">{lede}</p>
      <nav className="talk-switch media-links" aria-label="Review history">
        {tabs.map((item) => (
          <Link key={item.id} href={`${base}?tab=${item.id}`} aria-current={tab === item.id ? "page" : undefined}>
            {item.label}
          </Link>
        ))}
      </nav>
      <section className="panel">
        <h2>{tabs.find((item) => item.id === tab)?.label}</h2>
        {items.length === 0 ? <p>{empty}</p> : null}
        {groups ? (
          <div className="task-list">
            {groups.map((group) => (
              <section key={group.title}>
                <h3>{group.title}</h3>
                <div className="task-list">
                  {group.items.map((entry) => (
                    <HistoryCard key={entry.key} entry={entry} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="task-list">
            {items.map((entry) => (
              <HistoryCard key={entry.key} entry={entry} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function HistoryCard({ entry }: { entry: HistoryItem }) {
  return (
    <Link className="open-card" href={entry.href}>
      <p className="flag">{entry.flag}</p>
      <h3>{entry.title}</h3>
      {entry.detail ? <p>{entry.detail}</p> : null}
      <p className="meta-line">{entry.meta}</p>
    </Link>
  );
}

function grouped(items: HistoryItem[]) {
  if (!items.some((entry) => entry.group)) return null;
  const groups: { title: string; items: HistoryItem[] }[] = [];
  for (const entry of items) {
    const title = entry.group || "Bookmark";
    const found = groups.find((group) => group.title.toLowerCase() === title.toLowerCase());
    if (found) found.items.push(entry);
    else groups.push({ title, items: [entry] });
  }
  return groups;
}
