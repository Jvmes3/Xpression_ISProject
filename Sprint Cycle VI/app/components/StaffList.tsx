import Link from "next/link";
import { readDatabase, type AccountRole } from "../lib/store";

export function StaffList({
  id,
  title,
  role,
}: {
  id: string;
  title: string;
  role: Extract<AccountRole, "moderator" | "administrator">;
}) {
  const people = readDatabase().accounts.filter(
    (account) => account.role === role && account.status !== "banned" && account.status !== "deactivated",
  );

  return (
    <section id={id} className="panel">
      <h2>{title}</h2>
      {people.length === 0 ? <p>No one is listed on this team yet.</p> : null}
      <div className="task-list">
        {people.map((person) => (
          <article key={person.id}>
            <h3><Link href={`/profile/${person.id}`}>{person.displayName?.trim() || person.email}</Link></h3>
            <p className="meta-line">{person.email}</p>
            <p>{person.background?.trim() || "Background has not been added for this account."}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
