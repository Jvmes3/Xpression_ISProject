import Link from "next/link";
import { NameLink } from "../../components/PersonLink";
import { RoleSignIn } from "../../components/RoleSignIn";
import { SuggestInput } from "../../components/SuggestInput";
import { accountLabel, canUseRole } from "../../lib/access";
import { sendOpportunityInvite } from "../../lib/actions";
import { listCreators, listOpportunities, listScoutInvitations } from "../../lib/records";
import { currentAccount } from "../../lib/session";
import { accountForSession } from "../../lib/writes";

export const dynamic = "force-dynamic";

export default async function ScoutResponsesPage() {
  const account = await currentAccount();
  if (!canUseRole(account, "scout")) {
    return (
      <RoleSignIn
        role="scout"
        title="Responses"
        next="/scout/responses"
        signedInAs={account ? accountLabel(account) : undefined}
      />
    );
  }

  const scout = await accountForSession(account, "Talent Scout");
  const invitations = scout ? await listScoutInvitations(scout.account_id) : [];
  const mine = scout
    ? (await listOpportunities()).filter((item) => Number(item.scout_id) === scout.account_id && String(item.status) !== "closed")
    : [];
  const creators = scout ? (await listCreators()).filter((creator) => creator.status === "active") : [];

  return (
    <main className="page">
      <p className="eyebrow">Talent Scout</p>
      <h1>Responses</h1>
      <p className="lede">Invitations you have already sent, and whether the creator accepted or declined.</p>
      {!scout ? <p className="note">This sign-in is not a Talent Scout row in the database.</p> : null}
      <div className="task-list">
        {invitations.length === 0 ? <p>No invitations are on record for this scout yet.</p> : null}
        {invitations.map((item) => (
          <article key={item.invitation_id} className="panel">
            <p className="flag">{item.status}</p>
            <h2><Link href={`/opportunities/${item.opportunity_id}`}>{item.title}</Link></h2>
            <p className="meta-line"><NameLink id={item.creator_id} name={String(item.creator_name)} /> · invited {item.invited_at}</p>
          </article>
        ))}
      </div>
      {mine.length > 0 && creators.length > 0 ? (
        <form className="form panel" action={sendOpportunityInvite}>
          <h2>Send an invitation</h2>
          <label>
            Opportunity
            <select name="opportunityId" defaultValue={mine[0]?.opportunity_id || ""}>
              {mine.map((item) => <option key={item.opportunity_id} value={item.opportunity_id}>{String(item.title)}</option>)}
            </select>
          </label>
          <label>
            Creator
            <select name="creatorId" defaultValue={creators[0]?.account_id || ""}>
              {creators.map((creator) => <option key={creator.account_id} value={creator.account_id}>{creator.name}</option>)}
            </select>
          </label>
          <button className="button" type="submit">Send invitation</button>
        </form>
      ) : null}
    </main>
  );
}
