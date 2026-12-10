import { RoleSignIn } from "../../components/RoleSignIn";
import { accountLabel, canUseRole } from "../../lib/access";
import { saveSystemSettings } from "../../lib/actions";
import { platformSettings } from "../../lib/finish";
import { currentAccount } from "../../lib/session";

export const dynamic = "force-dynamic";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ settings?: string }>;
}) {
  const account = await currentAccount();
  if (!canUseRole(account, "administrator")) {
    return <RoleSignIn role="administrator" title="Settings" next="/administrator/settings" signedInAs={account ? accountLabel(account) : undefined} />;
  }
  const params = await searchParams;
  const settings = await platformSettings();
  return (
    <main className="page">
      <p className="eyebrow">Administrator</p>
      <h1>System configuration</h1>
      <p className="lede">Comments, GIFs, uploads, and the moderation rule. Closing comments stops new comments. Turning GIFs off keeps the text and drops the GIF.</p>
      {params.settings === "saved" ? <p className="note">Settings saved.</p> : null}
      <form className="form panel" action={saveSystemSettings}>
        <label>
          Comments
          <select name="commentsOpen" defaultValue={settings.commentsOpen ? "yes" : "no"}>
            <option value="yes">Open</option>
            <option value="no">Closed</option>
          </select>
        </label>
        <label>
          GIFs on comments
          <select name="gifsAllowed" defaultValue={settings.gifsAllowed ? "yes" : "no"}>
            <option value="yes">Allowed</option>
            <option value="no">Not allowed</option>
          </select>
        </label>
        <label>
          Upload note
          <textarea name="uploadNote" defaultValue={settings.uploadNote} placeholder="What members should know before uploading." />
        </label>
        <label>
          Moderation rule
          <textarea name="moderationRule" defaultValue={settings.moderationRule} placeholder="How reported work is handled." />
        </label>
        <button className="button" type="submit">Save settings</button>
      </form>
    </main>
  );
}
