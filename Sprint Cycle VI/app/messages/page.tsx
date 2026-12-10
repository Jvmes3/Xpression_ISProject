import Link from "next/link";
import { ReportMessage } from "../components/ReportFlag";
import { SuggestInput } from "../components/SuggestInput";
import { textSuggestions } from "../components/suggestions";
import { sendPrivateMessage } from "../lib/actions";
import { listThread, listThreads } from "../lib/finish";
import { listPieceTitles, readAttachedPiece } from "../lib/records";
import { currentAccount } from "../lib/session";
import { accountForSession } from "../lib/writes";

export const dynamic = "force-dynamic";

const notes: Record<string, string> = {
  sent: "Message sent.",
  empty: "Write a message before sending.",
  pair: "Your role cannot message this role.",
  first: "You cannot message them first. A moderator or administrator has to message you before you can reply.",
  closed: "This account cannot be messaged.",
  self: "You cannot message your own account.",
  account: "This sign-in is not a row in the database yet.",
};

const blocked: Record<string, string> = {
  pair: "Your role cannot message this role.",
  first: "You cannot message them first. A moderator or administrator has to message you before you can reply.",
  closed: "This account cannot be messaged.",
  self: "You cannot message your own account.",
};

export default async function MessagesPage({
  searchParams,
}: {
  searchParams: Promise<{ with?: string; q?: string; message?: string; report?: string }>;
}) {
  const account = await currentAccount();
  if (!account) {
    return (
      <main className="page">
        <h1>Messages</h1>
        <p className="lede">Sign in to open your messages.</p>
        <p><Link className="button" href="/sign-in?returnTo=%2Fmessages">Sign in</Link></p>
      </main>
    );
  }

  const params = await searchParams;
  const name = account.application?.name?.trim() || account.displayName?.trim() || account.email;
  const person = account.status === "active" ? await accountForSession(account) : null;
  const q = params.q?.trim() || "";
  const threads = person ? await listThreads(person.account_id, q) : [];
  const withId = Number(params.with);
  const thread = person && Number.isInteger(withId) ? await listThread(person.account_id, withId) : null;
  const messages = (thread?.messages || []).map((item) => ({
    ...item,
    ...readAttachedPiece(String(item.body)),
  }));
  const pieces = new Map((await listPieceTitles(messages.map((item) => item.workId))).map((piece) => [piece.id, piece]));

  return (
    <main className="page">
      <section className={thread?.person ? "ig-inbox is-open" : "ig-inbox"} aria-label="Messages">
        <aside className="ig-side">
          <header className="ig-side-head">
            <h1>{person ? <Link className="name-link" href={`/profile/${person.account_id}`}>{name}</Link> : name}</h1>
          </header>
          <form action="/messages" method="get">
            {params.with ? <input type="hidden" name="with" value={params.with} /> : null}
            <input className="ig-search" type="search" name="q" defaultValue={q} placeholder="Search" aria-label="Search messages" />
          </form>
          <p className="ig-side-label">Messages</p>
          {threads.length === 0 ? <p className="ig-empty-list">No messages yet.</p> : null}
          <div className="ig-people">
            {threads.map((item) => (
              <div
                key={item.account_id}
                className={Number(item.account_id) === withId ? "ig-person is-current" : "ig-person"}
              >
                <Link className="ig-person-name name-link" href={`/profile/${item.account_id}`}>{item.name}</Link>
                <Link className="ig-person-meta" href={`/messages?with=${item.account_id}${q ? `&q=${encodeURIComponent(q)}` : ""}`}>
                  {item.role} · {item.sent_at}
                </Link>
              </div>
            ))}
          </div>
        </aside>
        <section className="ig-thread">
          {!thread?.person ? (
            <div className="ig-thread-empty">
              <h2>Your messages</h2>
              <p>Creators, creative mentors, and talent scouts can message each other. Administrators and moderators can message each other, and they can message those roles first.</p>
            </div>
          ) : (
            <div className="ig-chat">
              <header className="ig-chat-head">
                <Link className="ig-back" href="/messages" aria-label="All messages">‹</Link>
                <h2>Messages with <Link className="name-link" href={`/profile/${thread.person.account_id}`}>{String(thread.person.name)}</Link></h2>
              </header>
              {params.message && notes[params.message] ? <p className="note">{notes[params.message]}</p> : null}
              {params.report === "sent" ? <p className="note">The report is in. A moderator can review that message.</p> : null}
              {params.report === "already" ? <p className="note">You already reported that message.</p> : null}
              {params.report === "self" ? <p className="note">You cannot report your own message.</p> : null}
              {params.report === "reason" ? <p className="note">Choose a reason. If you choose Other, add a short explanation.</p> : null}
              {params.report === "missing" ? <p className="note">That message is no longer in this conversation.</p> : null}
              <div className="ig-log">
                {messages.length === 0 ? <p className="ig-empty-list">No messages in this conversation yet.</p> : null}
                {messages.map((item) => {
                  const mine = Number(item.sender_id) === person?.account_id;
                  const piece = item.workId ? pieces.get(item.workId) : undefined;
                  return (
                    <div key={item.message_id} className={mine ? "ig-row mine" : "ig-row"}>
                      <div className="ig-bubble">
                        <p className="message-body">{item.text}</p>
                        {item.workId ? (
                          <p className="meta-line">
                            {piece?.open ? <Link href={`/creator/desk/${piece.id}`}>Piece: {piece.title}</Link> : "This piece is no longer available."}
                          </p>
                        ) : null}
                      </div>
                      <div className="ig-meta">
                        <span className="ig-time">{item.sent_at}</span>
                        {!mine ? <ReportMessage messageId={Number(item.message_id)} withId={Number(thread.person.account_id)} /> : null}
                      </div>
                    </div>
                  );
                })}
              </div>
              {thread.limit === "ok" ? (
                <form className="ig-compose" action={sendPrivateMessage}>
                  <input type="hidden" name="recipientId" value={thread.person.account_id} />
                  <input type="hidden" name="back" value={`/messages?with=${thread.person.account_id}`} />
                  <input name="body" required placeholder="Message" aria-label="Message" autoComplete="off" />
                  <button className="ig-send" type="submit" aria-label="Send">
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M3.2 11.2 20.8 3.2 14.2 20.8l-2.6-6.4z" />
                    </svg>
                  </button>
                </form>
              ) : (
                <div className="ig-compose" role="status">
                  <p className="ig-compose-note">{blocked[thread.limit] || blocked.pair}</p>
                </div>
              )}
            </div>
          )}
        </section>
      </section>
    </main>
  );
}
