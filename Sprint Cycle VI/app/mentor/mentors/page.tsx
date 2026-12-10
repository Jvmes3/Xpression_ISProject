import Link from "next/link";
import { MentorCard, MentorFinder } from "../../components/MentorCard";
import { RoleSignIn } from "../../components/RoleSignIn";
import { accountLabel, canUseRole } from "../../lib/access";
import { listMentorDirectory } from "../../lib/records";
import { currentAccount } from "../../lib/session";
import { accountForSession } from "../../lib/writes";

export const dynamic = "force-dynamic";

export default async function MentorPeersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; sort?: string }>;
}) {
  const account = await currentAccount();
  if (!canUseRole(account, "mentor")) {
    return (
      <RoleSignIn
        role="mentor"
        title="Other mentors"
        next="/mentor/mentors"
        signedInAs={account ? accountLabel(account) : undefined}
      />
    );
  }

  const params = await searchParams;
  const q = params.q?.trim() || "";
  const sort = params.sort === "rating" || params.sort === "feedbacks" ? params.sort : "";
  const me = await accountForSession(account, "Mentor");
  const directory = await listMentorDirectory(q, sort);
  const mentors = directory.mentors.filter((mentor) => !me || mentor.account_id !== me.account_id);

  return (
    <main className="page">
      <p className="eyebrow">Creative Mentor</p>
      <h1>Other mentors</h1>
      <p className="lede">Search by name. Highest rated follows likes on their feedback. Most feedbacks follows how many notes they have written.</p>
      <MentorFinder action="/mentor/mentors" q={q} sort={sort} />
      {directory.total > mentors.length ? (
        <p className="meta-line">Showing {mentors.length} of {directory.total}. Search to narrow the list.</p>
      ) : null}
      <div className="task-list">
        {mentors.length === 0 ? <p>No mentors match that name.</p> : null}
        {mentors.map((mentor) => (
          <MentorCard key={mentor.account_id} mentor={mentor}>
            <p><Link className="button" href={`/profile/${mentor.account_id}`}>View and contact</Link></p>
          </MentorCard>
        ))}
      </div>
    </main>
  );
}
