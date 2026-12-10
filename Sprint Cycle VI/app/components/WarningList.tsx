import { liftWarning } from "../lib/actions";
import { listOpenWarnings } from "../lib/finish";
import { NameLink } from "./PersonLink";

export async function WarningList({
  accountId,
  canLift,
  back,
}: {
  accountId: number;
  canLift: boolean;
  back: string;
}) {
  const warnings = await listOpenWarnings(accountId);
  if (warnings.length === 0) return null;
  return (
    <section className="warning-list" aria-label="Warnings">
      {warnings.map((item) => (
        <article key={item.id} className="panel warning-card">
          <p className="flag">Warning · {item.when}</p>
          <p>{item.note || "A moderator left a warning on this account."}</p>
          <p className="meta-line">From <NameLink id={item.staffId} name={item.staff} /></p>
          {canLift ? (
            <form action={liftWarning}>
              <input type="hidden" name="restrictionId" value={item.id} />
              <input type="hidden" name="back" value={back} />
              <button className="button button-quiet" type="submit">Undo warning</button>
            </form>
          ) : null}
        </article>
      ))}
    </section>
  );
}
