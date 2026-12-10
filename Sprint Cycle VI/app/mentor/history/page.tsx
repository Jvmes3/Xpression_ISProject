import Link from "next/link";
import { NameLink } from "../../components/PersonLink";
import { RoleSignIn } from "../../components/RoleSignIn";
import { accountLabel, canUseRole } from "../../lib/access";
import { feedbackParts } from "../../lib/feedback-copy";
import { listMentorComments, listMentorFeedback, listMentorMessages, listMentorNominations, listMentorRequests } from "../../lib/records";
import { currentAccount } from "../../lib/session";
import { accountForSession } from "../../lib/writes";

export const dynamic = "force-dynamic";

const tabs = [
  { id: "comments", label: "Comments" },
  { id: "feedbacks", label: "Feedbacks" },
  { id: "nominations", label: "Nominations" },
  { id: "requests", label: "Requests" },
  { id: "messages", label: "Messages" },
] as const;

type HistoryTab = (typeof tabs)[number]["id"];

function selectedTab(value: string | undefined): HistoryTab {
  return tabs.some((tab) => tab.id === value) ? value as HistoryTab : "comments";
}

export default async function ReviewHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const account = await currentAccount();
  if (!canUseRole(account, "mentor")) {
    return (
      <RoleSignIn
        role="mentor"
        title="Review history"
        next="/mentor/history"
        signedInAs={account ? accountLabel(account) : undefined}
      />
    );
  }

  const params = await searchParams;
  const tab = selectedTab(params.tab);
  const mentor = await accountForSession(account, "Mentor");
  const comments = mentor && tab === "comments" ? await listMentorComments(mentor.account_id) : [];
  const feedback = mentor && tab === "feedbacks" ? await listMentorFeedback(mentor.account_id) : [];
  const nominations = mentor && tab === "nominations" ? await listMentorNominations(mentor.account_id) : [];
  const requests = mentor && tab === "requests" ? await listMentorRequests(mentor.account_id) : [];
  const messages = mentor && tab === "messages" ? await listMentorMessages(mentor.account_id) : [];

  return (
    <main className="page">
      <p className="eyebrow">Creative Mentor</p>
      <h1>Review history</h1>
      <p className="lede">Comments and feedback you have already left, plus the other mentor work you have done.</p>
      {!mentor ? <p className="note">This sign-in is not a Mentor row in the database.</p> : null}
      <nav className="talk-switch media-links" aria-label="Review history">
        {tabs.map((item) => (
          <Link key={item.id} href={`/mentor/history?tab=${item.id}`} aria-current={tab === item.id ? "page" : undefined}>
            {item.label}
          </Link>
        ))}
      </nav>

      {tab === "comments" ? (
        <section className="panel">
          <h2>Previous comments</h2>
          {comments.length === 0 ? <p>You have not commented on a piece yet.</p> : null}
          <div className="task-list">
            {comments.map((item) => (
              <Link key={item.comment_id} className="open-card" href={`/creator/desk/${item.work_id}`}>
                <p className="flag">{item.created_at}</p>
                <h3>{item.title}</h3>
                <p>{item.body ? String(item.body) : "GIF"}</p>
                <p className="meta-line">Open the piece</p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {tab === "feedbacks" ? (
        <section className="panel">
          <h2>Previous feedback</h2>
          {feedback.length === 0 ? <p>You have not saved structured feedback yet.</p> : null}
          <div className="task-list">
            {feedback.map((item) => (
              <Link key={item.feedback_id} className="open-card" href={`/creator/desk/${item.work_id}?talk=feedbacks`}>
                <p className="flag">{item.written_at}</p>
                <h3>{item.title}</h3>
                {feedbackParts(String(item.strengths), String(item.improvements), String(item.recommendation)).map((part) => (
                  <p key={part.label || "note"}>{part.label ? <strong>{part.label}. </strong> : null}{part.text}</p>
                ))}
                <p className="meta-line">Open feedback</p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {tab === "nominations" ? (
        <section className="panel">
          <h2>Nominations</h2>
          {nominations.length === 0 ? <p>You have not nominated a piece yet.</p> : null}
          <div className="task-list">
            {nominations.map((item) => (
              <Link key={item.nomination_id} className="open-card" href={`/creator/desk/${item.work_id}`}>
                <p className="flag">{item.status} · {item.nominated_at}</p>
                <h3>{item.title}</h3>
                <p>{item.reason}</p>
                <p className="meta-line">Open the piece</p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {tab === "requests" ? (
        <section className="panel">
          <h2>Review requests</h2>
          {requests.length === 0 ? <p>No creators have asked you for a review yet.</p> : null}
          <div className="task-list">
            {requests.map((item) => (
              <article key={item.request_id} className="panel">
                <p className="flag">{item.status} · {item.requested_at}</p>
                <h3><Link href={`/creator/desk/${item.work_id}?talk=feedbacks`}>{item.title}</Link></h3>
                <p className="meta-line"><NameLink id={item.creator_id} name={String(item.creator_name)} /></p>
                {item.note ? <p>{item.note}</p> : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {tab === "messages" ? (
        <section className="panel">
          <h2>Messages</h2>
          {messages.length === 0 ? <p>You have not sent a message yet.</p> : null}
          <div className="task-list">
            {messages.map((item) => (
              <article key={item.message_id} className="panel">
                <p className="flag">{item.sent_at}</p>
                <h3><NameLink id={item.account_id} name={String(item.name)} /></h3>
                <p>{item.body}</p>
                <p className="meta-line"><Link href={`/messages?with=${item.account_id}`}>Open the conversation</Link></p>
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </main>
  );
}
