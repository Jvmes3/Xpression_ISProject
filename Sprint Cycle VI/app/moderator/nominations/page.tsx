import Link from "next/link";
import { NameLink } from "../../components/PersonLink";
import { ReportNomination } from "../../components/ReportFlag";
import { RoleSignIn } from "../../components/RoleSignIn";
import { accountLabel, canUseRole } from "../../lib/access";
import { decideFeaturedNomination } from "../../lib/actions";
import { listNominations } from "../../lib/records";
import { currentAccount } from "../../lib/session";
import { accountForSession } from "../../lib/writes";

export const dynamic = "force-dynamic";

const notes: Record<string, string> = {
  approved: "That piece is now featured on the feed.",
  declined: "That nomination is declined.",
  same: "That nomination was already decided.",
  account: "This sign-in is not a Moderator row in the database.",
  invalid: "Choose a nomination and approve or decline it.",
  reported: "The report is in. It is with the other reported users.",
  already: "You already reported that nomination.",
  self: "You cannot report your own nomination.",
  report: "Choose a reason before sending the report.",
};

export default async function ModeratorNominationsPage({
  searchParams,
}: {
  searchParams: Promise<{ nomination?: string }>;
}) {
  const account = await currentAccount();
  if (!canUseRole(account, "moderator")) {
    return (
      <RoleSignIn
        role="moderator"
        title="Featured nominations"
        next="/moderator/nominations"
        signedInAs={account ? accountLabel(account) : undefined}
      />
    );
  }

  const params = await searchParams;
  const moderator = await accountForSession(account, "Moderator");
  const nominations = await listNominations();

  return (
    <main className="page">
      <p className="eyebrow">Community Moderator</p>
      <h1>Featured nominations</h1>
      <p className="lede">Approve a mentor’s nomination to feature the piece, or decline it.</p>
      {params.nomination && notes[params.nomination] ? <p className="note">{notes[params.nomination]}</p> : null}
      <div className="task-list">
        {nominations.length === 0 ? <p>No nominations yet.</p> : null}
        {nominations.map((item) => (
          <article key={item.nomination_id} className="panel">
            <p className="flag">{item.status}</p>
            <h2><Link href={`/creator/desk/${item.work_id}`}>{item.title}</Link></h2>
            <p className="meta-line"><NameLink id={item.mentor_id} name={String(item.mentor_name)} /> · nominated {item.nominated_at}</p>
            <p>{item.reason}</p>
            {!moderator || Number(item.mentor_id) !== moderator.account_id ? (
              <ReportNomination nominationId={Number(item.nomination_id)} returnTo="/moderator/nominations" />
            ) : null}
            {item.status === "pending" ? (
              <form className="task-actions" action={decideFeaturedNomination}>
                <input type="hidden" name="nominationId" value={item.nomination_id} />
                <button className="button" type="submit" name="status" value="approved">Approve for featured</button>
                <button className="button button-quiet" type="submit" name="status" value="declined">Decline</button>
              </form>
            ) : null}
          </article>
        ))}
      </div>
    </main>
  );
}
