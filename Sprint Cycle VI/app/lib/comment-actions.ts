"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { RowDataPacket } from "mysql2";
import { db } from "./db";
import { canUseRole } from "./access";
import { readExpression } from "./expressions";
import { ensureCommentThreadColumns, ensureCommentVotes, readAttachedPiece } from "./records";
import { currentAccount } from "./session";
import { platformSettings, ensureCycleSix, ensureExtraReports } from "./finish";
import { composeReportReason } from "./report-reasons";
import { accountForSession } from "./writes";

export async function addComment(formData: FormData) {
  const workId = Number(formData.get("workId"));
  const back = `/creator/desk/${Number.isInteger(workId) ? workId : ""}`;
  const account = await currentAccount();
  if (!account || account.status !== "active") redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);

  const settings = await platformSettings().catch(() => ({ commentsOpen: true, gifsAllowed: true, uploadNote: "", moderationRule: "" }));
  if (!settings.commentsOpen) redirect(`${back}?notice=closed`);
  const body = String(formData.get("body") || "").trim();
  const expression = settings.gifsAllowed ? readExpression(String(formData.get("media") || "")) : null;
  const parentRaw = String(formData.get("parentId") || "").trim();
  const parentId = parentRaw ? Number(parentRaw) : null;
  await ensureCommentThreadColumns();
  let channel = "comments";
  if (parentId === null && String(formData.get("channel") || "") === "feedbacks") {
    redirect(`${back}?talk=feedbacks&notice=mentor`);
  }
  if (parentId !== null) {
    if (!Number.isInteger(parentId)) redirect(back);
    const [parents] = await db().query<RowDataPacket[]>(
      "SELECT comment_id, channel FROM comment WHERE comment_id = ? AND work_id = ? LIMIT 1",
      [parentId, workId],
    );
    if (!parents[0]) redirect(back);
    if (String(parents[0].channel) === "feedbacks") channel = "feedbacks";
  }
  const place = channel === "feedbacks" ? `${back}?talk=feedbacks` : back;
  const withNotice = (notice: string) => (place.includes("?") ? `${place}&notice=${notice}` : `${place}?notice=${notice}`);
  if (!Number.isInteger(workId) || (!body && !expression)) redirect(withNotice("empty"));

  const emails = [account.email, account.application?.xpressionEmail || ""].filter(Boolean);
  const [people] = await db().query<RowDataPacket[]>(
    `SELECT account_id FROM account WHERE email IN (?, ?) LIMIT 1`,
    [emails[0] || "", emails[1] || emails[0] || ""],
  );
  const authorId = people[0] ? Number(people[0].account_id) : 0;
  if (!authorId) redirect(withNotice("account"));

  const gifUrl = expression ? `xpression-gif:${expression.item.id}` : null;
  if (parentId !== null && gifUrl && !body) {
    const [existing] = await db().query<RowDataPacket[]>(
      `SELECT comment_id FROM comment
       WHERE parent_comment_id = ? AND author_id = ? AND gif_url = ?
       LIMIT 1`,
      [parentId, authorId, gifUrl],
    );
    if (!existing[0]) {
      await db().query(
        `INSERT INTO comment (work_id, author_id, parent_comment_id, body, gif_url, created_at, channel)
         VALUES (?, ?, ?, '', ?, NOW(), ?)`,
        [workId, authorId, parentId, gifUrl, channel],
      );
    }
  } else {
    await db().query(
      `INSERT INTO comment (work_id, author_id, parent_comment_id, body, gif_url, created_at, channel)
       VALUES (?, ?, ?, ?, ?, NOW(), ?)`,
      [workId, authorId, parentId, body.slice(0, 4000), gifUrl, channel],
    );
  }
  revalidatePath(back);
  redirect(place);
}

export async function toggleGifReaction(workId: number, parentId: number, gifId: string) {
  const settings = await platformSettings().catch(() => ({ commentsOpen: true, gifsAllowed: true, uploadNote: "", moderationRule: "" }));
  if (!settings.gifsAllowed || !settings.commentsOpen) return;
  const gifUrl = `xpression-gif:${gifId}`;
  if (!readExpression(gifUrl) || !Number.isInteger(workId) || !Number.isInteger(parentId)) return;
  const account = await currentAccount();
  if (!account || account.status !== "active") return;
  const person = await accountForSession(account);
  const authorId = person ? Number(person.account_id) : 0;
  if (!authorId) return;
  await ensureCommentThreadColumns();
  const [parents] = await db().query<RowDataPacket[]>(
    `SELECT comment_id, channel FROM comment WHERE comment_id = ? AND work_id = ? LIMIT 1`,
    [parentId, workId],
  );
  const parent = parents[0];
  if (!parent) return;
  const channel = String(parent.channel) === "feedbacks" ? "feedbacks" : "comments";
  const [mine] = await db().query<RowDataPacket[]>(
    `SELECT comment_id, body FROM comment
     WHERE parent_comment_id = ? AND author_id = ? AND gif_url = ?`,
    [parentId, authorId, gifUrl],
  );
  if (mine.length) {
    await ensureCommentVotes();
    for (const row of mine) {
      const id = Number(row.comment_id);
      if (String(row.body || "").trim()) {
        await db().query(
          `UPDATE comment SET gif_url = NULL WHERE comment_id = ? AND author_id = ?`,
          [id, authorId],
        );
        continue;
      }
      await db().query(`UPDATE comment SET parent_comment_id = ? WHERE parent_comment_id = ?`, [parentId, id]);
      await db().query(`DELETE FROM comment_report WHERE comment_id = ?`, [id]);
      await db().query(`DELETE FROM comment_vote WHERE comment_id = ?`, [id]);
      await db().query(`DELETE FROM comment WHERE comment_id = ? AND author_id = ?`, [id, authorId]);
    }
  } else {
    await db().query(
      `INSERT INTO comment (work_id, author_id, parent_comment_id, body, gif_url, created_at, channel)
       VALUES (?, ?, ?, '', ?, NOW(), ?)`,
      [workId, authorId, parentId, gifUrl, channel],
    );
  }
  revalidatePath(`/creator/desk/${workId}`);
}

function piecePath(workId: number, talk: string) {
  const base = `/creator/desk/${Number.isInteger(workId) ? workId : ""}`;
  return talk === "feedbacks" ? `${base}?talk=feedbacks` : base;
}

function withNote(path: string, key: string, value: string) {
  return path.includes("?") ? `${path}&${key}=${value}` : `${path}?${key}=${value}`;
}

export async function reportPiece(formData: FormData) {
  const workId = Number(formData.get("workId"));
  const talk = String(formData.get("talk") || "") === "feedbacks" ? "feedbacks" : "comments";
  const back = piecePath(workId, talk);
  const account = await currentAccount();
  if (!account || account.status !== "active") redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  const person = await accountForSession(account);
  if (!person) redirect(withNote(back, "notice", "account"));
  const reason = composeReportReason(String(formData.get("category") || ""), String(formData.get("details") || ""), 2000);
  if (!Number.isInteger(workId) || !reason) redirect(withNote(back, "notice", "report"));
  const [works] = await db().query<RowDataPacket[]>(
    `SELECT work_id, creator_id FROM creative_work WHERE work_id = ? LIMIT 1`,
    [workId],
  );
  const work = works[0];
  if (!work) redirect(withNote(back, "notice", "report"));
  if (Number(work.creator_id) === person.account_id) redirect(withNote(back, "notice", "self"));
  const [existing] = await db().query<RowDataPacket[]>(
    `SELECT report_id FROM work_report WHERE work_id = ? AND reporter_name = ? LIMIT 1`,
    [workId, person.name],
  );
  if (existing[0]) redirect(withNote(back, "notice", "already"));
  await db().query(
    `INSERT INTO work_report (work_id, reason, reporter_name, reported_at)
     VALUES (?, ?, ?, NOW())`,
    [workId, reason.slice(0, 2000), person.name.slice(0, 120)],
  );
  revalidatePath(`/creator/desk/${workId}`);
  revalidatePath("/feed");
  revalidatePath("/moderator/reports");
  revalidatePath("/moderator/users");
  revalidatePath("/moderator/cases");
  redirect(withNote(back, "review", "reported"));
}

export async function reportComment(formData: FormData) {
  const workId = Number(formData.get("workId"));
  const commentId = Number(formData.get("commentId"));
  const talk = String(formData.get("talk") || "") === "feedbacks" ? "feedbacks" : "comments";
  const back = piecePath(workId, talk);
  const account = await currentAccount();
  if (!account || account.status !== "active") redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  const person = await accountForSession(account);
  if (!person) redirect(withNote(back, "notice", "account"));
  const reason = composeReportReason(String(formData.get("category") || ""), String(formData.get("details") || ""), 500);
  if (!Number.isInteger(workId) || !Number.isInteger(commentId) || !reason) redirect(withNote(back, "notice", "report"));
  await ensureCommentThreadColumns();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT comment_id, author_id FROM comment WHERE comment_id = ? AND work_id = ? LIMIT 1`,
    [commentId, workId],
  );
  const row = rows[0];
  if (!row) redirect(withNote(back, "notice", "report"));
  if (Number(row.author_id) === person.account_id) redirect(withNote(back, "notice", "self"));
  const [existing] = await db().query<RowDataPacket[]>(
    `SELECT comment_report_id FROM comment_report WHERE comment_id = ? AND reporter_id = ? LIMIT 1`,
    [commentId, person.account_id],
  );
  if (existing[0]) redirect(withNote(back, "notice", "already"));
  await db().query(
    `INSERT INTO comment_report (comment_id, reporter_id, reason, reported_at)
     VALUES (?, ?, ?, NOW())`,
    [commentId, person.account_id, reason.slice(0, 500)],
  );
  revalidatePath(`/creator/desk/${workId}`);
  revalidatePath("/moderator/users");
  redirect(withNote(back, "review", "reported"));
}

async function deleteCommentTree(commentId: number) {
  const [kids] = await db().query<RowDataPacket[]>(
    `SELECT comment_id FROM comment WHERE parent_comment_id = ?`,
    [commentId],
  );
  for (const kid of kids) await deleteCommentTree(Number(kid.comment_id));
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT feedback_id FROM comment WHERE comment_id = ? LIMIT 1`,
    [commentId],
  );
  const feedbackId = rows[0]?.feedback_id == null ? 0 : Number(rows[0].feedback_id);
  await db().query(`DELETE FROM comment_report WHERE comment_id = ?`, [commentId]);
  if (feedbackId) {
    const [notes] = await db().query<RowDataPacket[]>(
      `SELECT request_id FROM mentor_feedback WHERE feedback_id = ? LIMIT 1`,
      [feedbackId],
    );
    await db().query(`DELETE FROM feedback_reply WHERE feedback_id = ?`, [feedbackId]);
    await db().query(`DELETE FROM mentor_feedback WHERE feedback_id = ?`, [feedbackId]);
    const requestId = notes[0] ? Number(notes[0].request_id) : 0;
    if (requestId) {
      await db().query(
        `DELETE FROM review_request
         WHERE request_id = ?
           AND NOT EXISTS (SELECT 1 FROM mentor_feedback WHERE request_id = ?)`,
        [requestId, requestId],
      );
    }
  }
  await db().query(`DELETE FROM comment WHERE comment_id = ?`, [commentId]);
}

export async function removeComment(formData: FormData) {
  const workId = Number(formData.get("workId"));
  const commentId = Number(formData.get("commentId"));
  const talk = String(formData.get("talk") || "") === "feedbacks" ? "feedbacks" : "comments";
  const back = piecePath(workId, talk);
  const account = await currentAccount();
  if (!account || account.status !== "active") redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  const person = await accountForSession(account);
  if (!person) redirect(withNote(back, "notice", "account"));
  if (!Number.isInteger(workId) || !Number.isInteger(commentId)) redirect(back);
  await ensureCommentThreadColumns();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT comment_id, author_id, feedback_id FROM comment WHERE comment_id = ? AND work_id = ? LIMIT 1`,
    [commentId, workId],
  );
  const row = rows[0];
  if (!row) redirect(back);
  const moderator = canUseRole(account, "moderator");
  const administrator = canUseRole(account, "administrator");
  const own = Number(row.author_id) === person.account_id && row.feedback_id == null;
  if (!moderator && !administrator && !own) redirect(back);
  await deleteCommentTree(commentId);
  revalidatePath(`/creator/desk/${workId}`);
  revalidatePath("/moderator/users");
  const requested = String(formData.get("back") || "");
  if (requested.startsWith("/moderator/") || requested.startsWith("/administrator/content")) {
    revalidatePath("/moderator/users");
    revalidatePath("/administrator/content");
    redirect(`${requested}${requested.includes("?") ? "&" : "?"}done=removed`);
  }
  redirect(withNote(back, "review", "removed"));
}

export async function clearCommentGif(formData: FormData) {
  const workId = Number(formData.get("workId"));
  const commentId = Number(formData.get("commentId"));
  const talk = String(formData.get("talk") || "") === "feedbacks" ? "feedbacks" : "comments";
  const back = piecePath(workId, talk);
  const account = await currentAccount();
  if (!canUseRole(account, "administrator") && !canUseRole(account, "moderator")) {
    redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  }
  if (!Number.isInteger(workId) || !Number.isInteger(commentId)) redirect(back);
  await ensureCommentThreadColumns();
  const [result] = await db().query<import("mysql2").ResultSetHeader>(
    `UPDATE comment SET gif_url = NULL WHERE comment_id = ? AND work_id = ? AND gif_url IS NOT NULL AND gif_url <> ''`,
    [commentId, workId],
  );
  if (!result.affectedRows) redirect(back);
  revalidatePath(`/creator/desk/${workId}`);
  redirect(withNote(back, "review", "gif"));
}

export async function dismissCommentReport(formData: FormData) {
  const reportId = Number(formData.get("reportId"));
  const back = "/moderator/users";
  const account = await currentAccount();
  if (!canUseRole(account, "moderator")) redirect(`/sign-in?returnTo=${back}`);
  if (!Number.isInteger(reportId)) redirect(`${back}?done=invalid`);
  await ensureCommentThreadColumns();
  await db().query(`DELETE FROM comment_report WHERE comment_report_id = ?`, [reportId]);
  revalidatePath("/moderator/users");
  redirect(`${back}?done=dismissed`);
}

export async function reportAccount(formData: FormData) {
  const accountId = Number(formData.get("accountId"));
  const requested = String(formData.get("returnTo") || "");
  const back = requested.startsWith("/profile")
    ? requested.split("?")[0]
    : /^\/messages\?with=\d+$/.test(requested)
      ? requested
      : "/feed";
  const noted = (code: string) => `${back}${back.includes("?") ? "&" : "?"}report=${code}`;
  const account = await currentAccount();
  if (!account || account.status !== "active") redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  const person = await accountForSession(account);
  if (!person) redirect(noted("account"));
  const reason = composeReportReason(String(formData.get("category") || ""), String(formData.get("details") || ""), 1500);
  if (!Number.isInteger(accountId) || !reason) redirect(noted("reason"));
  if (accountId === person.account_id) redirect(noted("self"));
  const [people] = await db().query<RowDataPacket[]>(
    `SELECT account_id FROM account WHERE account_id = ? AND status = 'active' LIMIT 1`,
    [accountId],
  );
  if (!people[0]) redirect(noted("missing"));
  const marked = `${reason} (reported by ${person.name})`.slice(0, 2000);
  const [existing] = await db().query<RowDataPacket[]>(
    `SELECT user_report_id FROM user_report
     WHERE account_id = ? AND reason LIKE ? LIMIT 1`,
    [accountId, `${reason.split(".")[0]}% (reported by ${person.name})`],
  );
  if (existing[0]) redirect(noted("already"));
  await db().query(
    `INSERT INTO user_report (account_id, reason, reported_at) VALUES (?, ?, NOW())`,
    [accountId, marked],
  );
  revalidatePath("/moderator/users");
  revalidatePath(back.split("?")[0]);
  redirect(noted("sent"));
}

export async function reportMessage(formData: FormData) {
  const messageId = Number(formData.get("messageId"));
  const withId = Number(formData.get("withId"));
  const back = Number.isInteger(withId) && withId > 0 ? `/messages?with=${withId}` : "/messages";
  const noted = (code: string) => `${back}${back.includes("?") ? "&" : "?"}report=${code}`;
  const account = await currentAccount();
  if (!account || account.status !== "active") redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  const person = await accountForSession(account);
  if (!person) redirect(noted("account"));
  const reason = composeReportReason(String(formData.get("category") || ""), String(formData.get("details") || ""), 800);
  if (!Number.isInteger(messageId) || messageId < 1 || !reason) redirect(noted("reason"));
  await ensureCycleSix();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT message_id, sender_id, recipient_id, body
     FROM direct_message
     WHERE message_id = ? AND (sender_id = ? OR recipient_id = ?)
     LIMIT 1`,
    [messageId, person.account_id, person.account_id],
  );
  const row = rows[0];
  if (!row) redirect(noted("missing"));
  if (Number(row.sender_id) === person.account_id) redirect(noted("self"));
  const excerpt = readAttachedPiece(String(row.body || "")).text.replace(/\s+/g, " ").trim().slice(0, 140);
  const marked = `Message #${messageId}: "${excerpt}". ${reason} (reported by ${person.name})`.slice(0, 2000);
  const [existing] = await db().query<RowDataPacket[]>(
    `SELECT user_report_id FROM user_report
     WHERE account_id = ? AND reason LIKE ? LIMIT 1`,
    [row.sender_id, `Message #${messageId}:% (reported by ${person.name})`],
  );
  if (existing[0]) redirect(noted("already"));
  await db().query(
    `INSERT INTO user_report (account_id, reason, reported_at) VALUES (?, ?, NOW())`,
    [row.sender_id, marked],
  );
  revalidatePath("/moderator/users");
  revalidatePath("/messages");
  redirect(noted("sent"));
}

function reportPath(requested: string, fallback: string) {
  const path = requested.split("?")[0];
  if (path === "/moderator/nominations" || path === "/opportunities") return path;
  if (/^\/creator\/desk\/\d+$/.test(path) || /^\/opportunities\/\d+$/.test(path)) return path;
  return fallback;
}

export async function reportNomination(formData: FormData) {
  const nominationId = Number(formData.get("nominationId"));
  const back = reportPath(String(formData.get("returnTo") || ""), "/feed");
  const noted = (code: string) => back.startsWith("/creator/desk/")
    ? `${back}?talk=nominations&review=${code === "sent" ? "reported" : code}`
    : `${back}?nomination=${code === "sent" ? "reported" : code}`;
  const account = await currentAccount();
  if (!account || account.status !== "active") redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  const person = await accountForSession(account);
  if (!person) redirect(noted("account"));
  const reason = composeReportReason(String(formData.get("category") || ""), String(formData.get("details") || ""), 500);
  if (!Number.isInteger(nominationId) || !reason) redirect(noted("report"));
  await ensureExtraReports();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT nomination_id, mentor_id, work_id FROM nomination WHERE nomination_id = ? LIMIT 1`,
    [nominationId],
  );
  const row = rows[0];
  if (!row) redirect(noted("report"));
  if (Number(row.mentor_id) === person.account_id) redirect(noted("self"));
  const [existing] = await db().query<RowDataPacket[]>(
    `SELECT nomination_report_id FROM nomination_report WHERE nomination_id = ? AND reporter_id = ? LIMIT 1`,
    [nominationId, person.account_id],
  );
  if (existing[0]) redirect(noted("already"));
  await db().query(
    `INSERT INTO nomination_report (nomination_id, reporter_id, reason, reported_at)
     VALUES (?, ?, ?, NOW())`,
    [nominationId, person.account_id, reason.slice(0, 500)],
  );
  revalidatePath("/moderator/users");
  revalidatePath("/moderator/nominations");
  revalidatePath("/administrator/analytics");
  revalidatePath(`/creator/desk/${row.work_id}`);
  redirect(noted("sent"));
}

export async function reportOpportunity(formData: FormData) {
  const opportunityId = Number(formData.get("opportunityId"));
  const back = reportPath(String(formData.get("returnTo") || ""), "/opportunities");
  const noted = (code: string) => `${back}${back.includes("?") ? "&" : "?"}report=${code}`;
  const account = await currentAccount();
  if (!account || account.status !== "active") redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  const person = await accountForSession(account);
  if (!person) redirect(noted("account"));
  const reason = composeReportReason(String(formData.get("category") || ""), String(formData.get("details") || ""), 500);
  if (!Number.isInteger(opportunityId) || !reason) redirect(noted("reason"));
  await ensureExtraReports();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT opportunity_id, scout_id FROM opportunity WHERE opportunity_id = ? LIMIT 1`,
    [opportunityId],
  );
  const row = rows[0];
  if (!row) redirect(noted("missing"));
  if (Number(row.scout_id) === person.account_id) redirect(noted("self"));
  const [existing] = await db().query<RowDataPacket[]>(
    `SELECT opportunity_report_id FROM opportunity_report WHERE opportunity_id = ? AND reporter_id = ? LIMIT 1`,
    [opportunityId, person.account_id],
  );
  if (existing[0]) redirect(noted("already"));
  await db().query(
    `INSERT INTO opportunity_report (opportunity_id, reporter_id, reason, reported_at)
     VALUES (?, ?, ?, NOW())`,
    [opportunityId, person.account_id, reason.slice(0, 500)],
  );
  revalidatePath("/moderator/users");
  revalidatePath("/opportunities");
  revalidatePath(`/opportunities/${opportunityId}`);
  revalidatePath("/administrator/analytics");
  redirect(noted("sent"));
}

export async function dismissStoredReport(formData: FormData) {
  const source = String(formData.get("source") || "");
  const reportId = Number(formData.get("reportId"));
  const back = "/moderator/users";
  const account = await currentAccount();
  if (!canUseRole(account, "moderator")) redirect(`/sign-in?returnTo=${back}`);
  if ((source !== "nomination" && source !== "opportunity") || !Number.isInteger(reportId)) redirect(`${back}?done=invalid`);
  await ensureExtraReports();
  await db().query(
    source === "nomination"
      ? `DELETE FROM nomination_report WHERE nomination_report_id = ?`
      : `DELETE FROM opportunity_report WHERE opportunity_report_id = ?`,
    [reportId],
  );
  await db().query(`DELETE FROM account_case WHERE source = ? AND report_id = ?`, [source, reportId]);
  revalidatePath("/moderator/users");
  revalidatePath("/administrator/analytics");
  redirect(`${back}?done=dismissed`);
}

export async function setReaction(
  commentId: number,
  likeDelta: number,
  dislikeDelta: number,
  workId: string,
  vote: "" | "like" | "dislike" = "",
) {
  await ensureCommentThreadColumns();
  const account = await currentAccount();
  const person = account && account.status === "active" ? await accountForSession(account) : null;
  if (!person) return;
  const like = Math.trunc(likeDelta);
  const dislike = Math.trunc(dislikeDelta);
  if (!Number.isInteger(commentId) || ![-1, 0, 1].includes(like) || ![-1, 0, 1].includes(dislike)) return;
  await db().query(
    `UPDATE comment SET likes = GREATEST(0, likes + ?), dislikes = GREATEST(0, dislikes + ?) WHERE comment_id = ?`,
    [like, dislike, commentId],
  );
  if (vote === "like" || vote === "dislike" || vote === "") {
    await ensureCommentVotes();
    if (vote === "like" || vote === "dislike") {
      await db().query(
        `INSERT INTO comment_vote (account_id, comment_id, vote) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE vote = VALUES(vote)`,
        [person.account_id, commentId, vote],
      );
    } else {
      await db().query(
        `DELETE FROM comment_vote WHERE account_id = ? AND comment_id = ?`,
        [person.account_id, commentId],
      );
    }
  }
  revalidatePath(`/creator/desk/${workId}`);
}
