import Link from "next/link";
import { RoleSignIn } from "../../components/RoleSignIn";
import { SuggestInput } from "../../components/SuggestInput";
import { accountLabel, canUseRole } from "../../lib/access";
import { sendPrivateMessage } from "../../lib/actions";
import { listCreators } from "../../lib/records";
import { currentAccount } from "../../lib/session";

export const dynamic = "force-dynamic";

const notes: Record<string, string> = {
  sent: "The message is in the creator’s inbox.",
  empty: "Write a message before sending.",
  pair: "Choose an active creator.",
  account: "This sign-in is not a row in the database yet.",
};

export default async function ContactCreatorPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string; creator?: string }>;
}) {
  const account = await currentAccount();
  if (!canUseRole(account, "scout")) {
    return (
      <RoleSignIn role="scout" title="Contact a creator" next="/scout/contact" signedInAs={account ? accountLabel(account) : undefined} />
    );
  }
  const params = await searchParams;
  const creators = (await listCreators()).filter((creator) => creator.status === "active");

  return (
    <main className="page">
      <p className="eyebrow">Talent Scout</p>
      <h1>Contact a creator</h1>
      <p className="lede">A private note about a commission, collaboration, exhibition, or other opportunity.</p>
      {params.message && notes[params.message] ? <p className="note">{notes[params.message]}</p> : null}
      <form className="form panel" action={sendPrivateMessage}>
        <input type="hidden" name="back" value="/scout/contact" />
        <label>
          Creator
          <select name="recipientId" defaultValue={params.creator || creators[0]?.account_id || ""} required>
            {creators.map((creator) => (
              <option key={creator.account_id} value={creator.account_id}>
                {creator.name}{creator.discipline ? ` · ${creator.discipline}` : ""}
              </option>
            ))}
          </select>
        </label>
        <label>
          Message
          <textarea name="body" required placeholder="What you want to talk about." />
        </label>
        <button className="button" type="submit">Send message</button>
      </form>
      <p className="more"><Link href="/messages">Open messages</Link></p>
    </main>
  );
}
