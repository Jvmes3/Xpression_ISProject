import type { RowDataPacket } from "mysql2";
import { db } from "./db";
import { ensureAccountCases, ensureBookmarkLabel, ensureCycleSix } from "./finish";
import { ensureCommentThreadColumns, readAttachedPiece } from "./records";

export type HistoryItem = {
  key: string;
  flag: string;
  title: string;
  detail: string;
  href: string;
  meta: string;
  group?: string;
};

function item(row: {
  key: string;
  flag: string;
  title: string;
  detail?: string;
  href: string;
  meta?: string;
  group?: string;
}): HistoryItem {
  return {
    key: row.key,
    flag: row.flag,
    title: row.title,
    detail: row.detail || "",
    href: row.href,
    meta: row.meta || "Open",
    group: row.group,
  };
}

export async function creatorHistory(accountId: number, name: string, tab: string): Promise<HistoryItem[]> {
  await ensureCycleSix();
  await ensureCommentThreadColumns();
  if (tab === "posts") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT work_id, title, media_type, featured, archived,
              DATE_FORMAT(published_at, '%Y-%m-%d') AS published_at
       FROM creative_work WHERE creator_id = ? AND removed = 0
       ORDER BY published_at DESC`,
      [accountId],
    );
    return rows.map((row) => item({
      key: `post-${row.work_id}`,
      flag: `${row.media_type}${row.featured ? " · Featured" : ""}${row.archived ? " · Archived" : ""} · ${row.published_at}`,
      title: String(row.title),
      href: `/creator/desk/${row.work_id}`,
      meta: "Open the piece",
    }));
  }
  if (tab === "comments") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT c.comment_id, c.body, w.work_id, w.title, DATE_FORMAT(c.created_at, '%Y-%m-%d %H:%i') AS created_at
       FROM comment AS c JOIN creative_work AS w ON w.work_id = c.work_id
       WHERE c.author_id = ? AND (c.channel IS NULL OR c.channel = 'comments')
       ORDER BY c.created_at DESC`,
      [accountId],
    );
    return rows.map((row) => item({
      key: `comment-${row.comment_id}`,
      flag: String(row.created_at),
      title: String(row.title),
      detail: row.body ? String(row.body) : "GIF",
      href: `/creator/desk/${row.work_id}`,
      meta: "Open the piece",
    }));
  }
  if (tab === "requests") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT r.request_id, r.status, r.note, w.work_id, w.title, a.name AS mentor_name,
              DATE_FORMAT(r.requested_at, '%Y-%m-%d') AS requested_at
       FROM review_request AS r
       JOIN creative_work AS w ON w.work_id = r.work_id
       JOIN account AS a ON a.account_id = r.mentor_id
       WHERE r.creator_id = ?
       ORDER BY r.requested_at DESC`,
      [accountId],
    );
    return rows.map((row) => item({
      key: `request-${row.request_id}`,
      flag: `${row.status} · ${row.requested_at}`,
      title: String(row.title),
      detail: `${row.mentor_name}${row.note ? ` · ${row.note}` : ""}`,
      href: `/creator/desk/${row.work_id}?talk=feedbacks`,
      meta: "Open feedback",
    }));
  }
  if (tab === "replies") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT fr.reply_id, fr.reply_text, w.work_id, w.title,
              DATE_FORMAT(fr.replied_at, '%Y-%m-%d') AS replied_at
       FROM feedback_reply AS fr
       JOIN mentor_feedback AS f ON f.feedback_id = fr.feedback_id
       JOIN creative_work AS w ON w.work_id = f.work_id
       WHERE w.creator_id = ?
       ORDER BY fr.replied_at DESC`,
      [accountId],
    );
    return rows.map((row) => item({
      key: `reply-${row.reply_id}`,
      flag: String(row.replied_at),
      title: String(row.title),
      detail: String(row.reply_text),
      href: `/creator/feedback`,
      meta: "Open feedback",
    }));
  }
  if (tab === "saved") return savedItems(accountId);
  if (tab === "following") return followingItems(accountId);
  if (tab === "invitations") return invitationItems(accountId, "creator");
  if (tab === "messages") return messageItems(accountId);
  if (tab === "reports") return reportItems(accountId, name);
  return [];
}

export async function scoutHistory(accountId: number, tab: string): Promise<HistoryItem[]> {
  await ensureCycleSix();
  if (tab === "opportunities") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT opportunity_id, title, status,
              DATE_FORMAT(starts_on, '%Y-%m-%d') AS starts_on
       FROM opportunity WHERE scout_id = ?
       ORDER BY opportunity_id DESC`,
      [accountId],
    );
    return rows.map((row) => item({
      key: `opp-${row.opportunity_id}`,
      flag: `${row.status || "open"} · ${row.starts_on}`,
      title: String(row.title),
      href: `/opportunities/${row.opportunity_id}`,
      meta: "Open the opportunity",
    }));
  }
  if (tab === "invitations") return invitationItems(accountId, "scout");
  if (tab === "messages") return messageItems(accountId);
  if (tab === "saved") return savedItems(accountId);
  if (tab === "following") return followingItems(accountId);
  if (tab === "bookmarks") return bookmarkItems(accountId);
  return [];
}

export async function moderatorHistory(accountId: number, name: string, tab: string): Promise<HistoryItem[]> {
  await ensureCycleSix();
  if (tab === "cases") {
    await ensureAccountCases();
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT item_key, action_taken, status, title, href,
              DATE_FORMAT(recorded_at, '%Y-%m-%d %H:%i') AS recorded_at
       FROM (
         SELECT CONCAT('work-', mc.case_id) AS item_key, mc.action_taken, mc.status, w.title,
                CONCAT('/moderator/cases/', mc.case_id) AS href,
                mc.recorded_at
         FROM moderation_case AS mc
         JOIN work_report AS wr ON wr.report_id = mc.report_id
         JOIN creative_work AS w ON w.work_id = wr.work_id
         WHERE mc.moderator_id = ?
         UNION ALL
         SELECT CONCAT('person-', ac.case_id), ac.action_taken, ac.status,
                COALESCE(ua.name, ca.name, 'Reported account'),
                CONCAT('/moderator/users/case?source=', ac.source, '&report=', ac.report_id),
                ac.recorded_at
         FROM account_case AS ac
         LEFT JOIN user_report AS ur ON ac.source = 'account' AND ur.user_report_id = ac.report_id
         LEFT JOIN account AS ua ON ua.account_id = ur.account_id
         LEFT JOIN comment_report AS cr ON ac.source = 'comment' AND cr.comment_report_id = ac.report_id
         LEFT JOIN comment AS c ON c.comment_id = cr.comment_id
         LEFT JOIN account AS ca ON ca.account_id = c.author_id
         WHERE ac.moderator_id = ?
       ) AS cases
       ORDER BY recorded_at DESC`,
      [accountId, accountId],
    );
    return rows.map((row) => item({
      key: String(row.item_key),
      flag: `${row.status} · ${row.action_taken} · ${row.recorded_at}`,
      title: String(row.title),
      href: String(row.href),
    }));
  }
  if (tab === "warnings") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT ar.restriction_id, ar.action_type, ar.note, a.account_id, a.name,
              DATE_FORMAT(ar.recorded_at, '%Y-%m-%d %H:%i') AS recorded_at,
              DATE_FORMAT(ar.lifted_at, '%Y-%m-%d %H:%i') AS lifted_at
       FROM account_restriction AS ar
       JOIN user_report AS ur ON ur.user_report_id = ar.user_report_id
       JOIN account AS a ON a.account_id = ur.account_id
       WHERE ar.moderator_id = ?
       ORDER BY ar.recorded_at DESC`,
      [accountId],
    );
    return rows.map((row) => item({
      key: `warn-${row.restriction_id}`,
      flag: `${row.action_type}${row.lifted_at ? " · removed" : ""} · ${row.recorded_at}`,
      title: String(row.name),
      href: `/profile/${row.account_id}`,
      meta: row.lifted_at ? "This warning was removed." : String(row.note || "Open the profile"),
    }));
  }
  if (tab === "nominations") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT n.nomination_id, n.status, w.work_id, w.title,
              DATE_FORMAT(n.decided_at, '%Y-%m-%d') AS decided_at
       FROM nomination AS n
       JOIN creative_work AS w ON w.work_id = n.work_id
       WHERE n.moderator_id = ?
       ORDER BY n.decided_at DESC`,
      [accountId],
    );
    return rows.map((row) => item({
      key: `nom-${row.nomination_id}`,
      flag: `${row.status} · ${row.decided_at || ""}`,
      title: String(row.title),
      href: `/creator/desk/${row.work_id}`,
      meta: "Open the piece",
    }));
  }
  if (tab === "reports") return reportItems(accountId, name);
  return [];
}

export async function administratorHistory(accountId: number, tab: string): Promise<HistoryItem[]> {
  await ensureCycleSix();
  if (tab === "accounts") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT s.change_id, s.new_status, a.account_id, a.name,
              DATE_FORMAT(s.changed_at, '%Y-%m-%d %H:%i') AS changed_at
       FROM status_change AS s
       JOIN account AS a ON a.account_id = s.account_id
       WHERE s.administrator_id = ?
       ORDER BY s.changed_at DESC`,
      [accountId],
    );
    return rows.map((row) => item({
      key: `status-${row.change_id}`,
      flag: `${row.new_status} · ${row.changed_at}`,
      title: String(row.name),
      href: `/profile/${row.account_id}`,
      meta: "Open the profile",
    }));
  }
  if (tab === "reports") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT report_id, report_type,
              DATE_FORMAT(generated_at, '%Y-%m-%d %H:%i') AS generated_at
       FROM analytics_report WHERE administrator_id = ?
       ORDER BY generated_at DESC`,
      [accountId],
    );
    return rows.map((row) => item({
      key: `report-${row.report_id}`,
      flag: String(row.generated_at),
      title: String(row.report_type),
      href: `/administrator/analytics/${row.report_id}`,
      meta: "Download the report",
    }));
  }
  if (tab === "applications") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT ra.application_id, ra.applicant_name, ra.requested_role, ra.status, a.account_id,
              DATE_FORMAT(ra.decided_at, '%Y-%m-%d') AS decided_at
       FROM role_application AS ra
       LEFT JOIN account AS a ON a.email = ra.email
       WHERE ra.administrator_id = ?
       ORDER BY ra.decided_at DESC`,
      [accountId],
    );
    return rows.map((row) => item({
      key: `app-${row.application_id}`,
      flag: `${row.status} · ${row.decided_at || ""}`,
      title: String(row.applicant_name),
      detail: String(row.requested_role),
      href: row.account_id ? `/profile/${row.account_id}` : "/administrator/applications",
      meta: row.account_id ? "Open the profile" : "Open applications",
    }));
  }
  if (tab === "actions") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT action_id, kind, summary, href,
              DATE_FORMAT(acted_at, '%Y-%m-%d %H:%i') AS acted_at
       FROM staff_action WHERE account_id = ?
       ORDER BY acted_at DESC`,
      [accountId],
    );
    return rows.map((row) => item({
      key: `act-${row.action_id}`,
      flag: `${row.kind} · ${row.acted_at}`,
      title: String(row.summary),
      href: row.href ? String(row.href) : "/administrator/desk",
      meta: "Open",
    }));
  }
  return [];
}

async function savedItems(accountId: number) {
  await ensureBookmarkLabel();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT w.work_id, w.title, w.media_type, DATE_FORMAT(s.saved_at, '%Y-%m-%d') AS saved_at
     FROM saved_work AS s
     JOIN creative_work AS w ON w.work_id = s.work_id
     WHERE s.account_id = ? AND s.kept = 1
     ORDER BY s.saved_at DESC`,
    [accountId],
  );
  return rows.map((row) => item({
    key: `save-${row.work_id}`,
    flag: `${row.media_type} · ${row.saved_at}`,
    title: String(row.title),
    href: `/creator/desk/${row.work_id}`,
    meta: "Open the piece",
  }));
}

async function bookmarkItems(accountId: number) {
  await ensureBookmarkLabel();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT w.work_id, w.title, w.media_type, a.name AS creator_name, s.bookmark_label,
            DATE_FORMAT(s.saved_at, '%Y-%m-%d') AS saved_at
     FROM saved_work AS s
     JOIN creative_work AS w ON w.work_id = s.work_id
     JOIN account AS a ON a.account_id = w.creator_id
     WHERE s.account_id = ? AND IFNULL(s.bookmark_label, '') <> ''
     ORDER BY s.saved_at DESC`,
    [accountId],
  );
  return rows.map((row) => item({
    key: `bookmark-${row.work_id}`,
    flag: `${row.media_type} · ${row.saved_at}`,
    title: String(row.title),
    detail: String(row.creator_name),
    href: `/creator/desk/${row.work_id}`,
    meta: "Open the piece",
    group: String(row.bookmark_label),
  }));
}

async function followingItems(accountId: number) {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT a.account_id, a.name, a.discipline
     FROM follow AS f JOIN account AS a ON a.account_id = f.creator_id
     WHERE f.follower_id = ? ORDER BY a.name`,
    [accountId],
  );
  return rows.map((row) => item({
    key: `follow-${row.account_id}`,
    flag: row.discipline ? String(row.discipline) : "Creator",
    title: String(row.name),
    href: `/profile/${row.account_id}`,
    meta: "Open the profile",
  }));
}

async function invitationItems(accountId: number, side: "creator" | "scout") {
  const [rows] = await db().query<RowDataPacket[]>(
    side === "creator"
      ? `SELECT i.invitation_id, i.status, o.opportunity_id, o.title, a.name AS other_name,
                DATE_FORMAT(i.invited_at, '%Y-%m-%d') AS invited_at
         FROM invitation AS i
         JOIN opportunity AS o ON o.opportunity_id = i.opportunity_id
         JOIN account AS a ON a.account_id = o.scout_id
         WHERE i.creator_id = ?
         ORDER BY i.invited_at DESC`
      : `SELECT i.invitation_id, i.status, o.opportunity_id, o.title, a.name AS other_name,
                DATE_FORMAT(i.invited_at, '%Y-%m-%d') AS invited_at
         FROM invitation AS i
         JOIN opportunity AS o ON o.opportunity_id = i.opportunity_id
         JOIN account AS a ON a.account_id = i.creator_id
         WHERE o.scout_id = ?
         ORDER BY i.invited_at DESC`,
    [accountId],
  );
  return rows.map((row) => item({
    key: `invite-${row.invitation_id}`,
    flag: `${row.status} · ${row.invited_at}`,
    title: String(row.title),
    detail: String(row.other_name),
    href: `/opportunities/${row.opportunity_id}`,
    meta: "Open the opportunity",
  }));
}

async function messageItems(accountId: number) {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT m.message_id, m.body, a.account_id, a.name,
            DATE_FORMAT(m.sent_at, '%Y-%m-%d %H:%i') AS sent_at
     FROM direct_message AS m
     JOIN account AS a ON a.account_id = m.recipient_id
     WHERE m.sender_id = ?
     ORDER BY m.sent_at DESC`,
    [accountId],
  );
  return rows.map((row) => {
    const message = readAttachedPiece(String(row.body));
    const detail = message.workId
      ? [message.text, "Piece attached"].filter(Boolean).join(" · ")
      : message.text;
    return item({
      key: `msg-${row.message_id}`,
      flag: String(row.sent_at),
      title: String(row.name),
      detail,
      href: `/messages?with=${row.account_id}`,
      meta: "Open the conversation",
    });
  });
}

async function reportItems(accountId: number, name: string) {
  await ensureCommentThreadColumns();
  const [comments] = await db().query<RowDataPacket[]>(
    `SELECT r.comment_report_id, r.reason, w.work_id, w.title,
            DATE_FORMAT(r.reported_at, '%Y-%m-%d %H:%i') AS reported_at
     FROM comment_report AS r
     JOIN comment AS c ON c.comment_id = r.comment_id
     JOIN creative_work AS w ON w.work_id = c.work_id
     WHERE r.reporter_id = ?
     ORDER BY r.reported_at DESC`,
    [accountId],
  );
  const [works] = await db().query<RowDataPacket[]>(
    `SELECT r.report_id, r.reason, w.work_id, w.title,
            DATE_FORMAT(r.reported_at, '%Y-%m-%d %H:%i') AS reported_at
     FROM work_report AS r
     JOIN creative_work AS w ON w.work_id = r.work_id
     WHERE r.reporter_name = ?
     ORDER BY r.reported_at DESC`,
    [name],
  );
  return [
    ...works.map((row) => item({
      key: `work-report-${row.report_id}`,
      flag: `Post · ${row.reported_at}`,
      title: String(row.title),
      detail: String(row.reason),
      href: `/creator/desk/${row.work_id}`,
      meta: "Open the piece",
    })),
    ...comments.map((row) => item({
      key: `comment-report-${row.comment_report_id}`,
      flag: `Comment · ${row.reported_at}`,
      title: String(row.title),
      detail: String(row.reason),
      href: `/creator/desk/${row.work_id}`,
      meta: "Open the piece",
    })),
  ];
}
