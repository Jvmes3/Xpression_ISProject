import { moderateAccount } from "../lib/actions";
import { WarnForm } from "./WarnForm";

export function AccountStaff({
  accountId,
  back,
  mode,
}: {
  accountId: number;
  back: string;
  mode: "moderator" | "administrator";
}) {
  return (
    <div className="profile-staff">
      <div className="task-actions">
        <WarnForm accountId={accountId} back={back} place="profile" />
        {mode === "administrator" ? (
          <form className="task-actions" action={moderateAccount}>
            <input type="hidden" name="accountId" value={accountId} />
            <input type="hidden" name="back" value={back} />
            <input type="hidden" name="place" value="profile" />
            <button className="button button-quiet" type="submit" name="task" value="kick">Suspend</button>
            <button className="button button-quiet" type="submit" name="task" value="ban">Ban</button>
          </form>
        ) : null}
      </div>
    </div>
  );
}
