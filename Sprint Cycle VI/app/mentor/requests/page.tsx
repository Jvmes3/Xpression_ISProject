import Link from "next/link";
import { NameLink } from "../../components/PersonLink";
import { RoleSignIn } from "../../components/RoleSignIn";
import { accountLabel, canUseRole } from "../../lib/access";
import { decideMentorRequest } from "../../lib/actions";
import { listMentorRequests } from "../../lib/records";
import { currentAccount } from "../../lib/session";
import { accountForSession } from "../../lib/writes";

export const dynamic = "force-dynamic";

const notes: Record<string, string> = {
  accepted: "The request is accepted. Open the piece to write feedback.",
  declined: "The request is declined.",
  same: "That request was already answered.",
  used: "Feedback is already saved for that request, so it cannot be declined.",
  account: "This sign-in is not a Mentor row in the database.",
  invalid: "Choose a request and accept or decline it.",
};

export default async function MentorRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ request?: string }>;
}) {
  const account = await currentAccount();
  if (!canUseRole(account, "mentor")) {
    return (
      <RoleSignIn
        role="mentor"
        title="Review requests"
        next="/mentor/requests"
        signedInAs={account ? accountLabel(account) : undefined}
      />
    );
  }

  const params = await searchParams;
  const mentor = await accountForSession(account, "Mentor");
  const requests = mentor ? await listMentorRequests(mentor.account_id) : [];

  return (
    <main className="page">
      <p className="eyebrow">Creative Mentor</p>
      <h1>Review requests</h1>
      <p className="lede">Creators ask you to look at a specific piece. Accept it before you write feedback, or decline it.</p>
      {params.request && notes[params.request] ? <p className="note">{notes[params.request]}</p> : null}
      {!mentor ? <p className="note">This sign-in is not a Mentor row in the database.</p> : null}
      <div className="task-list">
        {requests.length === 0 ? <p>No review requests are assigned to you yet.</p> : null}
        {requests.map((item) => (
          <article key={item.request_id} className="panel">
            <p className="flag">{item.status}</p>
            <h2><Link href={`/creator/desk/${item.work_id}?talk=feedbacks`}>{item.title}</Link></h2>
            <p className="meta-line"><NameLink id={item.creator_id} name={String(item.creator_name)} /> · requested {item.requested_at}</p>
            {item.note ? <p>{item.note}</p> : null}
            <p><Link className="button" href={`/creator/desk/${item.work_id}?talk=feedbacks`}>Open the piece</Link></p>
            {item.status === "waiting" ? (
              <form className="task-actions" action={decideMentorRequest}>
                <input type="hidden" name="requestId" value={item.request_id} />
                <button className="button" type="submit" name="status" value="accepted">Accept</button>
                <button className="button button-quiet" type="submit" name="status" value="declined">Decline</button>
              </form>
            ) : null}
          </article>
        ))}
      </div>
    </main>
  );
}
