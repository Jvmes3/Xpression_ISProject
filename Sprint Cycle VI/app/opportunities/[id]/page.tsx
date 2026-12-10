import Link from "next/link";
import { NameLink } from "../../components/PersonLink";
import { ReportOpportunity } from "../../components/ReportFlag";
import { notFound } from "next/navigation";
import { RoleSignIn } from "../../components/RoleSignIn";
import { SuggestInput } from "../../components/SuggestInput";
import { uniqueSuggestions } from "../../components/suggestions";
import { accountLabel, canUseRole } from "../../lib/access";
import { answerInvitation, saveOpportunityChanges, sendOpportunityInvite, setOpportunityAccess } from "../../lib/actions";
import { findOpportunity, listCreators } from "../../lib/records";
import { currentAccount } from "../../lib/session";
import { accountForSession } from "../../lib/writes";

export const dynamic = "force-dynamic";

const inviteNotes: Record<string, string> = {
  sent: "The invitation is sent.",
  same: "That creator is already invited to this opportunity.",
  closed: "This opportunity is closed, so no new invitation can be sent.",
  creator: "Choose an active creator.",
  missing: "That opportunity is not yours.",
  account: "This sign-in is not a Talent Scout row in the database.",
};

const creatorInviteNotes: Record<string, string> = {
  accepted: "You accepted the invitation.",
  declined: "You declined the invitation.",
  same: "That invitation was already answered.",
  invalid: "Choose accept or decline.",
  account: "This sign-in is not a Creator row in the database.",
};

const saveNotes: Record<string, string> = {
  saved: "The opportunity is updated.",
  required: "Add a title and a start date.",
  range: "The end date has to be on or after the start date.",
  missing: "That opportunity is not yours.",
  gone: "That opportunity is not in the list.",
  open: "The opportunity is open.",
  closed: "The opportunity is closed.",
  invalid: "Choose open or close.",
};

const reportNotes: Record<string, string> = {
  sent: "The report is in. A moderator can review it.",
  already: "You already reported this opportunity.",
  self: "You cannot report your own opportunity.",
  reason: "Choose a reason before sending the report.",
  missing: "That opportunity is not in the list.",
  account: "This sign-in is not in the database.",
};

export default async function OpportunityPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ invite?: string; opportunity?: string; report?: string }>;
}) {
  const account = await currentAccount();
  const { id } = await params;
  const query = await searchParams;
  const found = await findOpportunity(id);
  if (!found) notFound();
  const item = found.opportunity;
  const scout = account && canUseRole(account, "scout") ? await accountForSession(account, "Talent Scout") : null;
  const creator = account && canUseRole(account, "creator") ? await accountForSession(account, "Creator") : null;
  const administrator = canUseRole(account, "administrator");
  const invited = creator ? found.invites.find((row) => Number(row.creator_id) === creator.account_id) : null;
  if (!scout && !invited && !administrator) {
    return (
      <RoleSignIn
        role="scout"
        title="Opportunity"
        next={`/opportunities/${id}`}
        signedInAs={account ? accountLabel(account) : undefined}
      />
    );
  }
  const mine = scout && Number(item.scout_id) === scout.account_id;
  const creators = mine ? (await listCreators()).filter((person) => person.status === "active") : [];
  const closed = String(item.status || "open") === "closed";

  return (
    <main className="page">
      <p className="eyebrow">{invited && !scout ? "Invitation" : administrator && !mine ? "Administrator" : "Talent Scout"}</p>
      <h1>{String(item.title)}</h1>
      <p className="lede"><NameLink id={item.scout_id} name={String(item.scout_name)} />{mine ? " · Your opportunity" : ""}{closed ? " · Closed" : " · Open"}</p>
      {invited && query.invite && creatorInviteNotes[query.invite] ? <p className="note">{creatorInviteNotes[query.invite]}</p> : null}
      {!invited && query.invite && inviteNotes[query.invite] ? <p className="note">{inviteNotes[query.invite]}</p> : null}
      {query.opportunity && saveNotes[query.opportunity] ? <p className="note">{saveNotes[query.opportunity]}</p> : null}
      {query.report && reportNotes[query.report] ? <p className="note">{reportNotes[query.report]}</p> : null}
      {!mine ? <ReportOpportunity opportunityId={Number(item.opportunity_id)} returnTo={`/opportunities/${item.opportunity_id}`} /> : null}
      <p className="meta-line">
        {String(item.starts_on).slice(0, 10)}
        {item.ends_on ? ` to ${String(item.ends_on).slice(0, 10)}` : ""}
      </p>
      {item.description ? <p>{String(item.description)}</p> : null}
      {invited ? (
        <section className="panel">
          <h2>Your invitation</h2>
          <p className="flag">{String(invited.status)}</p>
          {String(invited.status) === "sent" ? (
            <form className="task-actions" action={answerInvitation}>
              <input type="hidden" name="invitationId" value={String(invited.invitation_id)} />
              <input type="hidden" name="back" value={`/opportunities/${item.opportunity_id}`} />
              <button className="button" type="submit" name="status" value="accepted">Accept</button>
              <button className="button button-quiet" type="submit" name="status" value="declined">Decline</button>
            </form>
          ) : (
            <p>You {String(invited.status)} this invitation.</p>
          )}
        </section>
      ) : null}
      {administrator && !mine ? (
        <section className="panel" aria-label="Administrator actions">
          <h2>Administrator</h2>
          <form className="task-actions" action={setOpportunityAccess}>
            <input type="hidden" name="opportunityId" value={item.opportunity_id} />
            {closed ? (
              <button className="button" type="submit" name="status" value="open">Reopen</button>
            ) : (
              <button className="button button-quiet" type="submit" name="status" value="closed">Close</button>
            )}
          </form>
          <p><Link href="/administrator/content">Back to platform content</Link></p>
        </section>
      ) : null}
      {mine ? (
        <form className="form panel" action={saveOpportunityChanges}>
          <input type="hidden" name="opportunityId" value={item.opportunity_id} />
          <h2>Update</h2>
          <label>
            Title
            <input name="title" required defaultValue={String(item.title)} />
          </label>
          <label>
            Starts
            <input name="startsOn" type="date" required defaultValue={String(item.starts_on).slice(0, 10)} />
          </label>
          <label>
            Ends
            <input name="endsOn" type="date" defaultValue={item.ends_on ? String(item.ends_on).slice(0, 10) : ""} />
          </label>
          <label>
            Description
            <textarea name="description" defaultValue={item.description ? String(item.description) : ""} />
          </label>
          <div className="task-actions">
            <button className="button" type="submit" name="close" value="keep">Save changes</button>
            {closed ? (
              <button className="button button-quiet" type="submit" name="close" value="reopen">Reopen opportunity</button>
            ) : (
              <button className="button button-quiet" type="submit" name="close" value="yes">Close opportunity</button>
            )}
          </div>
        </form>
      ) : null}
      {scout ? (
      <section className="panel">
        <h2>Invitations</h2>
        {found.invites.length === 0 ? <p>No creators have been invited to this opportunity yet.</p> : null}
        <div className="task-list">
          {found.invites.map((invite) => (
            <Link key={Number(invite.invitation_id)} className="open-card" href={`/profile/${invite.creator_id}`}>
              <p className="flag">{String(invite.status)}</p>
              <h3>{String(invite.creator_name)}</h3>
              <p className="meta-line">Invited {String(invite.invited_at)}</p>
            </Link>
          ))}
        </div>
        {mine && !closed ? (
          <form className="form" action={sendOpportunityInvite}>
            <input type="hidden" name="opportunityId" value={item.opportunity_id} />
            <label>
              Invite a creator
              <SuggestInput
                mode="choice"
                name="creatorId"
                required
                suggestions={uniqueSuggestions(creators.map((person) => ({
                  value: String(person.account_id),
                  label: person.name,
                  hint: person.discipline || undefined,
                  match: person.email,
                })))}
                placeholder="Search a creator"
                ariaLabel="Invite a creator"
              />
            </label>
            <button className="button" type="submit">Send invitation</button>
          </form>
        ) : null}
      </section>
      ) : null}
      <p className="more">
        {invited && !scout ? <Link href="/notifications?tab=invitations">Back to notifications</Link> : <Link href="/opportunities">Back to opportunities</Link>}
      </p>
    </main>
  );
}
