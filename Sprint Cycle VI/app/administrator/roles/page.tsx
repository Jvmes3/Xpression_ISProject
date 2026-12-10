import { RoleSignIn } from "../../components/RoleSignIn";
import { accountLabel, canUseRole } from "../../lib/access";
import { listAccounts } from "../../lib/records";
import { currentAccount } from "../../lib/session";
import { RoleForm } from "./form";

export const dynamic = "force-dynamic";

const notes: Record<string, string> = {
  saved: "The role is updated. That person should sign in again.",
  self: "An administrator cannot change their own role.",
  works: "That account has published work, so it has to stay a Creator.",
  calls: "That account has opportunities, so it has to stay a Talent Scout.",
  last: "The last active administrator cannot be given another role.",
  account: "This sign-in is not an Administrator row in the database.",
  missing: "That account is not in the database.",
  invalid: "Choose an account and one of the five roles.",
};

export default async function RolesPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const account = await currentAccount();
  if (!canUseRole(account, "administrator")) {
    return <RoleSignIn role="administrator" title="Roles" next="/administrator/roles" signedInAs={account ? accountLabel(account) : undefined} />;
  }
  const params = await searchParams;
  const users = await listAccounts();
  const people = users.map((user) => ({
    id: String(user.account_id),
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
  }));
  return (
    <main className="page">
      <p className="eyebrow">Administrator</p>
      <h1>Roles and permissions</h1>
      <p className="lede">Search a name, then assign Creator, Mentor, Talent Scout, Moderator, or Administrator. The person signs in again with the new role.</p>
      {params.role && notes[params.role] ? <p className="note">{notes[params.role]}</p> : null}
      <RoleForm people={people} />
    </main>
  );
}
