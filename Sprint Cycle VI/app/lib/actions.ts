"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { canUseRole } from "./access";
import { passwordIsTemporary, roleHome, type ApplicantRole } from "./application";
import { credentialError, emailError, passwordError } from "./credentials.mjs";
import { db } from "./db";
import {
  activePostCategories,
  addCategory as addCreativeCategory,
  decideNomination,
  decideReviewRequest,
  ensureBookmarkLabel,
  ensureCycleSix,
  ensureIssueEscalations,
  followCreator,
  generateAnalytics,
  inviteToOpportunity,
  mergeCategories,
  removeCategory,
  replyToFeedback,
  respondToInvitation,
  savePlatformSettings,
  sendDirectMessage,
  recordStaffAction,
  moveOwnPiece,
  setOwnPiece,
  setPostVisibility,
  updateCategory,
  updateOpportunity,
  setOpportunityStanding,
} from "./finish";
import { feedbackParts } from "./feedback-copy";
import { ensureCommentThreadColumns, hasPieceInteraction, reportsForWork, saveRoleAccount } from "./records";
import { saveUpload } from "./uploads";
import {
  accountForSession,
  createOpportunity,
  publishPiece,
  editProblem,
  publishProblem,
  readAccountByEmail,
  readCreatorProfile,
  applyAccountTask,
  recordAccountStatus,
  nominatePiece,
  requestMentorReview,
  saveAccountProfile,
  saveMentorComment,
  saveStructuredFeedback,
  openModerationCase,
  saveAccountCase,
  updateModerationCase,
} from "./writes";
import { ensureSampleAccounts } from "./sample-accounts";
import { clearSessionCookie, currentAccount, currentToken, writeSessionCookie } from "./session";
import {
  addCategory,
  authenticate,
  clearSession,
  createApplicant,
  generateReport,
  addScoutNote,
  addTicket,
  answerTicketRecord,
  needsTempPasswordChange,
  reopenApplication,
  readDatabase,
  replaceRolePassword,
  reviewApplication,
  saveCase,
  saveFeedback,
  setReviewStatus,
  saveDraft,
  saveSettings,
  setAccountRoleByEmail,
  setAccountStatus,
  setCategory,
  setNominationStatus,
  setPostStatus,
  setReportStatus,
  setSessionToken,
  setTicketStatus,
  type AccountStatus,
  type ModCase,
  type Nomination,
  type PlatformPost,
  type ReportStatus,
  type ReviewRequest,
  type ScoutNote,
} from "./store";

function safeNext(value: string) {
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("://") || value.includes("\\")) return "";
  return value;
}

function destination(role: "applicant" | "moderator" | "administrator", via: "record" | "xpression", applied: ApplicantRole | "") {
  if (role === "moderator") return "/moderator/desk";
  if (role === "administrator") return "/administrator/desk";
  if (via === "xpression") return roleHome(applied);
  return "/account";
}

export async function signIn(first: { error: string } | FormData | undefined, second?: FormData): Promise<{ error: string }> {
  const formData = first instanceof FormData ? first : second;
  if (!formData) return { error: "credentials" };
  const email = String(formData.get("email") || "");
  const password = String(formData.get("password") || "");
  const rawReturn = String(formData.get("returnTo") || "");
  const requested = safeNext(rawReturn);
  const problem = credentialError(email, password);
  if (problem) return { error: problem };
  await ensureSampleAccounts();
  const match = authenticate(email, password);
  if (!match) return { error: "credentials" };
  const stored = await accountForSession(match.account);
  const liveStatus = stored?.status || match.account.status;
  if (liveStatus === "deactivated") return { error: "deactivated" };
  if (liveStatus !== "active") return { error: "blocked" };
  const kind = match.account.role !== "applicant" || match.via === "xpression" ? "role" : "record";
  const token = await setSessionToken(match.account.id, kind);
  await writeSessionCookie(token);
  if (match.via === "xpression" && match.account.application && passwordIsTemporary(match.account.application)) {
    redirect("/account/password");
  }
  redirect(requested || destination(match.account.role, match.via, match.account.application?.role || ""));
}

export async function signOut() {
  const token = await currentToken();
  if (token) await clearSession(token);
  await clearSessionCookie();
  redirect("/");
}

export async function changeTemporaryPassword(formData: FormData) {
  const account = await currentAccount();
  if (!account) redirect("/sign-in?returnTo=/account/password");
  const application = account.application;
  if (!application || !needsTempPasswordChange(account)) {
    redirect(application?.status === "approved" ? roleHome(application.role) : "/account");
  }
  const password = String(formData.get("password") || "");
  const confirm = String(formData.get("confirm") || "");
  if (passwordError(password)) redirect("/account/password?error=password");
  if (password !== confirm) redirect("/account/password?error=match");
  if (password === application.xpressionPassword) redirect("/account/password?error=same");
  const saved = await replaceRolePassword(account.id, password);
  if (!saved || !("ok" in saved)) redirect("/account/password?error=password");
  const role = saved.role === "Creative Mentor"
    ? "Mentor"
    : saved.role === "Talent Scout"
      ? "Talent Scout"
      : saved.role === "Creator"
        ? "Creator"
        : "";
  if (role) {
    await saveRoleAccount({
      name: saved.name || saved.email || "Account",
      email: saved.email || "",
      role,
      password,
    });
  }
  redirect(roleHome(saved.role || ""));
}

export async function beginApplication() {
  const account = await currentAccount();
  if (!account || account.role !== "applicant" || !account.application) redirect("/apply");
  if (account.application.status === "new") {
    const application = account.application;
    await saveDraft(account.id, {
      role: application.role,
      name: application.name,
      age: application.age,
      reason: application.reason,
      credentials: application.credentials,
      experience: application.experience,
      selectedMedia: application.selectedMedia,
      areas: application.areas,
      organization: application.organization,
      opportunities: application.opportunities,
      proof: application.proof,
    });
  }
  redirect("/application");
}

export async function createLogin(formData: FormData) {
  const email = String(formData.get("email") || "").trim();
  const password = String(formData.get("password") || "");
  const confirm = String(formData.get("confirm") || "");
  const problem = credentialError(email, password);
  if (problem) redirect(`/apply?error=${problem}`);
  if (password !== confirm) redirect("/apply?error=match");
  const result = await createApplicant(email, password);
  if ("error" in result) redirect("/apply?error=taken");
  await writeSessionCookie(result.account.sessionToken);
  redirect("/account");
}

async function requireRole(role: "moderator" | "administrator") {
  const account = await currentAccount();
  if (!account || account.role !== role || account.status !== "active") return null;
  return account;
}

async function requireStaff() {
  const account = await currentAccount();
  if (!account || account.status !== "active") return null;
  if (account.role !== "moderator" && account.role !== "administrator") return null;
  return account;
}

export async function decideApplication(accountId: string, decision: "approved" | "rejected") {
  const admin = await requireRole("administrator");
  if (!admin) redirect("/sign-in");
  await reviewApplication(accountId, decision);
  if (decision === "approved") {
    const approved = readDatabase().accounts.find((item) => item.id === accountId)?.application;
    const role = approved?.role === "Creative Mentor"
      ? "Mentor"
      : approved?.role === "Talent Scout"
        ? "Talent Scout"
        : approved?.role === "Creator"
          ? "Creator"
          : "";
    if (approved?.xpressionEmail && approved.xpressionPassword && role) {
      await saveRoleAccount({
        name: approved.name || approved.xpressionEmail,
        email: approved.xpressionEmail,
        role,
        password: approved.xpressionPassword,
      });
    }
  }
  revalidatePath("/administrator/desk");
  revalidatePath(`/administrator/applications/${accountId}`);
  revalidatePath("/account");
}

export async function undoApplication(accountId: string) {
  const admin = await requireRole("administrator");
  if (!admin) redirect("/sign-in");
  await reopenApplication(accountId);
  revalidatePath("/administrator/desk");
  revalidatePath(`/administrator/applications/${accountId}`);
  revalidatePath("/account");
}

export async function changeAccountStatus(accountId: string, status: AccountStatus) {
  const admin = await requireRole("administrator");
  if (!admin) redirect("/sign-in");
  await setAccountStatus(accountId, status, admin.id);
  revalidatePath("/administrator/desk");
}

export async function moderateReport(id: string, status: ReportStatus) {
  const moderator = await requireRole("moderator");
  if (!moderator) redirect("/sign-in");
  await setReportStatus(id, status, "");
  revalidatePath("/moderator/desk");
}

export async function reviewNomination(id: string, status: Nomination["status"]) {
  const moderator = await requireRole("moderator");
  if (!moderator) redirect("/sign-in");
  await setNominationStatus(id, status);
  revalidatePath("/moderator/desk");
}

export async function updateCase(formData: FormData) {
  const moderator = await requireRole("moderator");
  if (!moderator) redirect("/sign-in");
  const status = String(formData.get("status") || "open") as ModCase["status"];
  const allowed: ModCase["status"][] = ["open", "in review", "escalated", "closed"];
  await saveCase(
    String(formData.get("id") || ""),
    String(formData.get("findings") || ""),
    allowed.includes(status) ? status : "open",
    String(formData.get("action") || ""),
  );
  revalidatePath("/moderator/desk");
  revalidatePath("/administrator/desk");
}

export async function moderatePost(id: string, status: PlatformPost["status"]) {
  const admin = await requireRole("administrator");
  if (!admin) redirect("/sign-in");
  await setPostStatus(id, status);
  revalidatePath("/administrator/desk");
}

export async function createCategory(formData: FormData) {
  const admin = await requireRole("administrator");
  if (!admin) redirect("/sign-in");
  await addCategory(String(formData.get("name") || ""));
  revalidatePath("/administrator/desk");
}

export async function updateCategory(formData: FormData) {
  const admin = await requireRole("administrator");
  if (!admin) redirect("/sign-in");
  await setCategory(
    String(formData.get("id") || ""),
    String(formData.get("name") || ""),
    formData.get("active") === "yes",
  );
  revalidatePath("/administrator/desk");
}

export async function updateSettings(formData: FormData) {
  const admin = await requireRole("administrator");
  if (!admin) redirect("/sign-in");
  await saveSettings({
    commentsOpen: formData.get("commentsOpen") === "yes",
    gifsAllowed: formData.get("gifsAllowed") === "yes",
    uploadNote: String(formData.get("uploadNote") || ""),
    moderationRule: String(formData.get("moderationRule") || ""),
  });
  revalidatePath("/administrator/desk");
}

export async function runReport() {
  const admin = await requireRole("administrator");
  if (!admin) redirect("/sign-in");
  await generateReport();
  revalidatePath("/administrator/desk");
}

export async function publishWork(formData: FormData) {
  const account = await currentAccount();
  if (!canUseRole(account, "creator")) redirect("/sign-in?returnTo=/creator/desk/publish");
  const title = String(formData.get("title") || "").trim();
  const media = String(formData.get("media") || "").trim();
  const description = String(formData.get("description") || "").trim();
  const link = String(formData.get("link") || "").trim();
  const tone = String(formData.get("tone") || "").trim();
  const problem = publishProblem({ title, media, description, link, tone });
  if (problem) redirect(`/creator/desk/publish?error=${problem}`);
  const creator = await accountForSession(account, "Creator");
  if (!creator) redirect("/creator/desk/publish?error=account");
  const saved = await publishPiece({
    creatorId: creator.account_id,
    title,
    media: media as "Writing" | "Visual art" | "Music",
    description,
    link,
    tone,
  });
  if ("error" in saved) redirect(`/creator/desk/publish?error=${saved.error}`);
  redirect(`/creator/desk/publish/done?id=${saved.id}`);
}

const practiceChoices = ["Writing", "Visual art", "Music"];

export async function savePortfolio(formData: FormData) {
  const account = await currentAccount();
  if (!canUseRole(account, "creator")) redirect("/sign-in?returnTo=/profile/edit");
  const creator = await accountForSession(account, "Creator");
  if (!creator) redirect("/profile/edit?error=account");
  const intent = String(formData.get("intent") || "save");
  if (intent === "feature" || intent === "archive") redirect(`/profile/edit?notice=${intent}`);

  const current = await readCreatorProfile(creator.account_id);
  if (!current) redirect("/profile/edit?error=account");
  const name = String(formData.get("name") || "").trim();
  const bio = String(formData.get("bio") || "").trim();
  const interests = String(formData.get("interests") || "").trim();
  const website = String(formData.get("website") || "").trim();
  const music = String(formData.get("music") || "").trim();
  const discipline = String(formData.get("discipline") || "").trim();
  const practices = formData.getAll("practice").map((value) => String(value)).filter((value) => practiceChoices.includes(value));
  if (!name) redirect("/profile/edit?error=name");
  if (name.length > 120) redirect("/profile/edit?error=name");
  if (bio.length > 150) redirect("/profile/edit?error=bio");
  if (interests.length > 200) redirect("/profile/edit?error=interests");
  if (website && !/^https?:\/\/\S+$/i.test(website)) redirect("/profile/edit?error=website");
  if (music && !/^https?:\/\/\S+$/i.test(music)) redirect("/profile/edit?error=music");
  if (discipline.length > 80) redirect("/profile/edit?error=discipline");

  let photoUrl = current.avatar_url || null;
  if (String(formData.get("removePhoto") || "") === "yes") photoUrl = null;
  const file = formData.get("photo");
  if (file instanceof File && file.size > 0) {
    const saved = await saveUpload(file);
    if ("error" in saved) redirect("/profile/edit?error=photo");
    photoUrl = saved.url;
  }

  await saveCreatorProfile({
    accountId: creator.account_id,
    name,
    discipline,
    bio,
    interests,
    website,
    website,
    music,
    practices: practices.join(", "),
    openToCommissions: formData.get("commissions") === "yes",
    photoUrl,
  });
  revalidatePath(`/profile/${creator.account_id}`);
  redirect("/profile?saved=1");
}

export async function saveAnyProfile(formData: FormData) {
  const account = await currentAccount();
  if (!account || account.status !== "active") redirect("/sign-in?returnTo=/profile/edit");
  const record = await accountForSession(account);
  if (!record) redirect("/profile/edit?error=account");
  const current = await readAccountByEmail(record.email);
  if (!current) redirect("/profile/edit?error=account");
  const name = String(formData.get("name") || "").trim();
  const bio = String(formData.get("bio") || "").trim();
  const interests = String(formData.get("interests") || "").trim();
  const website = String(formData.get("website") || "").trim();
  if (!name || name.length > 120) redirect("/profile/edit?error=name");
  if (bio.length > 150) redirect("/profile/edit?error=bio");
  if (interests.length > 200) redirect("/profile/edit?error=interests");
  if (website && !/^https?:\/\/\S+$/i.test(website)) redirect("/profile/edit?error=website");
  if (website && !/^https?:\/\/\S+$/i.test(website)) redirect("/profile/edit?error=website");
  let photoUrl = current.avatar_url || null;
  if (String(formData.get("removePhoto") || "") === "yes") photoUrl = null;
  const file = formData.get("photo");
  if (file instanceof File && file.size > 0) {
    const saved = await saveUpload(file);
    if ("error" in saved) redirect("/profile/edit?error=photo");
    photoUrl = saved.url;
  }
  await saveAccountProfile({
    accountId: record.account_id,
    name,
    bio,
    interests,
    website,
    photoUrl,
  });
  redirect("/profile?saved=1");
}

export async function toggleSavedWork(formData: FormData) {
  const workId = Number(formData.get("workId"));
  const back = `/creator/desk/${Number.isInteger(workId) ? workId : ""}`;
  const account = await currentAccount();
  if (!account || account.status !== "active") redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  const record = await accountForSession(account);
  if (!record) redirect(`${back}?notice=account`);
  if (!Number.isInteger(workId)) redirect(back);
  await ensureBookmarkLabel();
  const [existing] = await db().query<import("mysql2").RowDataPacket[]>(
    `SELECT save_id, IFNULL(bookmark_label, '') AS bookmark_label, kept
     FROM saved_work WHERE account_id = ? AND work_id = ? LIMIT 1`,
    [record.account_id, workId],
  );
  if (existing[0] && Number(existing[0].kept) === 1) {
    if (String(existing[0].bookmark_label)) {
      await db().query(`UPDATE saved_work SET kept = 0 WHERE save_id = ?`, [existing[0].save_id]);
    } else {
      await db().query(`DELETE FROM saved_work WHERE save_id = ?`, [existing[0].save_id]);
    }
  } else if (existing[0]) {
    await db().query(`UPDATE saved_work SET kept = 1, saved_at = NOW() WHERE save_id = ?`, [existing[0].save_id]);
  } else {
    await db().query(
      `INSERT INTO saved_work (account_id, work_id, saved_at, kept) VALUES (?, ?, NOW(), 1)`,
      [record.account_id, workId],
    );
  }
  revalidatePath(back);
  revalidatePath("/saved");
  redirect(back);
}

export async function bookmarkWork(formData: FormData) {
  const workId = Number(formData.get("workId"));
  const back = `/creator/desk/${Number.isInteger(workId) ? workId : ""}`;
  const account = await currentAccount();
  if (!canUseRole(account, "scout")) redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  const record = await accountForSession(account, "Talent Scout");
  if (!record) redirect(`${back}?notice=account`);
  if (!Number.isInteger(workId)) redirect(back);
  await ensureBookmarkLabel();
  const [existing] = await db().query<import("mysql2").RowDataPacket[]>(
    `SELECT save_id, kept FROM saved_work WHERE account_id = ? AND work_id = ? LIMIT 1`,
    [record.account_id, workId],
  );
  if (String(formData.get("remove") || "") === "yes") {
    if (existing[0] && Number(existing[0].kept) === 1) {
      await db().query(`UPDATE saved_work SET bookmark_label = NULL WHERE save_id = ?`, [existing[0].save_id]);
    } else if (existing[0]) {
      await db().query(`DELETE FROM saved_work WHERE save_id = ?`, [existing[0].save_id]);
    }
    revalidatePath(back);
    revalidatePath("/saved");
    redirect(back);
  }
  const label = String(formData.get("label") || "").trim().slice(0, 80);
  if (!label) redirect(`${back}?notice=bookmark`);
  if (existing[0]) {
    await db().query(`UPDATE saved_work SET bookmark_label = ? WHERE save_id = ?`, [label, existing[0].save_id]);
  } else {
    await db().query(
      `INSERT INTO saved_work (account_id, work_id, saved_at, bookmark_label, kept) VALUES (?, ?, NOW(), ?, 0)`,
      [record.account_id, workId, label],
    );
  }
  revalidatePath(back);
  revalidatePath("/saved");
  redirect(back);
}

export async function toggleSavedCreator(formData: FormData) {
  const creatorId = Number(formData.get("creatorId"));
  const requested = String(formData.get("back") || "");
  const path = requested.split("?")[0];
  const back = path === "/saved" || path === "/scout/search" || /^\/profile\/\d+$/.test(path) ? requested : "/saved";
  const account = await currentAccount();
  if (!canUseRole(account, "scout")) redirect(`/sign-in?returnTo=${encodeURIComponent(back.split("?")[0])}`);
  const record = await accountForSession(account, "Talent Scout");
  if (!record) redirect(back);
  if (!Number.isInteger(creatorId) || creatorId < 1) redirect(back);
  await ensureCycleSix();
  const [people] = await db().query<import("mysql2").RowDataPacket[]>(
    `SELECT account_id FROM account WHERE account_id = ? AND role = 'Creator' AND status = 'active' LIMIT 1`,
    [creatorId],
  );
  if (!people[0]) redirect(back);
  const [existing] = await db().query<import("mysql2").RowDataPacket[]>(
    `SELECT save_id FROM saved_creator WHERE account_id = ? AND creator_id = ? LIMIT 1`,
    [record.account_id, creatorId],
  );
  if (existing[0]) {
    await db().query(`DELETE FROM saved_creator WHERE save_id = ?`, [existing[0].save_id]);
  } else {
    await db().query(
      `INSERT INTO saved_creator (account_id, creator_id, saved_at) VALUES (?, ?, NOW())`,
      [record.account_id, creatorId],
    );
  }
  revalidatePath("/saved");
  revalidatePath("/scout/search");
  revalidatePath(`/profile/${creatorId}`);
  redirect(back);
}

export async function moderateAccount(formData: FormData) {
  const requested = safeNext(String(formData.get("back") || ""));
  const profile = /^\/profile\/\d+$/.test(requested.split("?")[0]) ? requested.split("?")[0] : "";
  const content = requested.split("?")[0] === "/administrator/content" ? "/administrator/content" : "";
  const piece = /^\/creator\/desk\/\d+$/.test(requested.split("?")[0]) ? requested.split("?")[0] : "";
  const back = requested.startsWith("/moderator/users") || requested.startsWith("/moderator/reports") || requested.startsWith("/administrator/activity")
    ? requested
    : content || profile || piece || "/moderator/users";
  const join = back.includes("?") ? "&" : "?";
  const account = await currentAccount();
  const moderator = canUseRole(account, "moderator");
  const administrator = canUseRole(account, "administrator");
  if (back.startsWith("/administrator/") && !administrator) redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  if (back.startsWith("/moderator/") && !moderator) redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  if (back.startsWith("/profile/") && !moderator && !administrator) redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  if (back.startsWith("/creator/desk/") && !administrator && !moderator) redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  if (!moderator && !administrator) redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  const record = await accountForSession(account);
  if (!record) redirect(`${back}${join}done=account`);
  const accountId = Number(formData.get("accountId"));
  const task = String(formData.get("task") || "");
  if (!Number.isInteger(accountId) || (task !== "warn" && task !== "kick" && task !== "ban")) {
    redirect(`${back}${join}done=invalid`);
  }
  if (!moderator && !administrator) redirect(`${back}${join}done=role`);
  const place = String(formData.get("place") || "");
  const from = place === "content" || place === "piece"
    ? "platform content"
    : place === "comment"
      ? "a comment"
      : place === "profile"
        ? "their profile"
        : "a report";
  const note = String(formData.get("body") || "").replace(/\s+/g, " ").trim();
  if (task === "warn" && !note) redirect(`${back}${join}done=empty`);
  const saved = await applyAccountTask({
    actorId: record.account_id,
    actorRole: record.role,
    accountId,
    task,
    from,
    note,
  });
  if ("error" in saved) redirect(`${back}${join}done=${saved.error}`);
  revalidatePath("/moderator/users");
  revalidatePath("/moderator/reports");
  revalidatePath("/administrator/activity");
  revalidatePath("/administrator/accounts");
  revalidatePath("/administrator/content");
  revalidatePath("/notifications");
  revalidatePath(`/profile/${accountId}`);
  if (piece) revalidatePath(piece);
  if (saved.task === "warn") redirect(`${back}${join}done=sent`);
  const word = saved.task === "kick"
      ? saved.role === "Administrator"
        ? "suspended"
        : "restricted"
      : saved.role === "Administrator"
        ? "banned"
        : "referred for a ban";
  if (saved.task === "ban" && saved.role === "Administrator" && back.startsWith("/profile/")) {
    redirect(`/administrator/accounts?status=saved&who=${encodeURIComponent(saved.name)}&before=${encodeURIComponent(saved.before)}&next=banned`);
  }
  redirect(`${back}${join}done=saved&who=${encodeURIComponent(saved.name)}&word=${encodeURIComponent(word)}`);
}

export async function liftWarning(formData: FormData) {
  const requested = safeNext(String(formData.get("back") || ""));
  const path = requested.split("?")[0];
  const back = /^\/profile\/\d+$/.test(path) || path === "/notifications" || path === "/administrator/content" || path.startsWith("/moderator/")
    ? path
    : "/moderator/users";
  const join = back.includes("?") ? "&" : "?";
  const account = await currentAccount();
  const moderator = canUseRole(account, "moderator");
  const administrator = canUseRole(account, "administrator");
  if (!moderator && !administrator) redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  const restrictionId = Number(formData.get("restrictionId"));
  if (!Number.isInteger(restrictionId) || restrictionId < 1) redirect(`${back}${join}done=invalid`);
  const [rows] = await db().query<import("mysql2").ResultSetHeader>(
    `UPDATE account_restriction
     SET lifted_at = NOW()
     WHERE restriction_id = ? AND action_type = 'warn' AND lifted_at IS NULL`,
    [restrictionId],
  );
  if (!rows.affectedRows) redirect(`${back}${join}done=missing`);
  revalidatePath("/notifications");
  revalidatePath("/moderator/history");
  revalidatePath(back);
  redirect(`${back}${join}done=lifted`);
}

export async function activateOrDeactivate(formData: FormData) {
  const admin = await requireRole("administrator");
  if (!admin) redirect("/sign-in?returnTo=/administrator/accounts");
  const record = await accountForSession(admin, "Administrator");
  if (!record) redirect("/administrator/accounts?status=account");
  const accountId = Number(formData.get("accountId"));
  const status = String(formData.get("status") || "");
  if (!Number.isInteger(accountId) || !["active", "suspended", "banned", "deactivated"].includes(status)) {
    redirect("/administrator/accounts?status=invalid");
  }
  const saved = await recordAccountStatus(
    record.account_id,
    accountId,
    status as "active" | "suspended" | "banned" | "deactivated",
  );
  if ("error" in saved) redirect(`/administrator/accounts?status=${saved.error}`);
  revalidatePath("/administrator/accounts");
  redirect(`/administrator/accounts?status=saved&who=${encodeURIComponent(saved.name)}&before=${encodeURIComponent(saved.before)}&next=${status}`);
}

export async function saveMentorFeedback(formData: FormData) {
  const back = safeNext(String(formData.get("back") || ""));
  const onPiece = back.startsWith("/creator/desk/") ? `${back}?talk=feedbacks` : "";
  const account = await currentAccount();
  if (!canUseRole(account, "mentor")) redirect(onPiece ? `/sign-in?returnTo=${encodeURIComponent(onPiece)}` : "/sign-in?returnTo=/mentor/feedback");
  const mentor = await accountForSession(account, "Mentor");
  if (!mentor) redirect(onPiece ? `${onPiece}&notice=account` : "/mentor/feedback?feedback=account");
  const workId = Number(formData.get("workId"));
  const strengths = String(formData.get("strengths") || "").trim();
  const improvements = String(formData.get("improvements") || "").trim();
  const recommendation = String(formData.get("recommendation") || "").trim();
  if (!Number.isInteger(workId) || !strengths || !improvements || !recommendation) {
    redirect(onPiece ? `${onPiece}&notice=empty` : "/mentor/feedback?feedback=required");
  }
  const saved = await saveStructuredFeedback({
    mentorId: mentor.account_id,
    workId,
    strengths,
    improvements,
    recommendation,
  });
  if ("error" in saved) redirect(onPiece ? `${onPiece}&notice=${saved.error}` : `/mentor/feedback?feedback=${saved.error}`);
  const parts = feedbackParts(strengths, improvements, recommendation);
  const body = parts.map((part) => (part.label ? `${part.label}. ${part.text}` : part.text)).join("\n\n");
  await ensureCommentThreadColumns();
  const [updated] = await db().query<import("mysql2").ResultSetHeader>(
    `UPDATE comment SET body = ? WHERE feedback_id = ?`,
    [body.slice(0, 4000), saved.id],
  );
  if (!updated.affectedRows) {
    await db().query(
      `INSERT INTO comment
         (work_id, author_id, parent_comment_id, body, created_at, likes, dislikes, channel, feedback_id)
       VALUES (?, ?, NULL, ?, NOW(), 0, 0, 'feedbacks', ?)`,
      [workId, mentor.account_id, body.slice(0, 4000), saved.id],
    );
  }
  revalidatePath("/mentor/desk");
  revalidatePath("/mentor/feedback");
  revalidatePath(`/creator/desk/${workId}`);
  if (onPiece) redirect(`${onPiece}&review=saved`);
  redirect(`/mentor/feedback?feedback=saved&piece=${encodeURIComponent(saved.title)}`);
}

export async function commentAsMentorFeedback(formData: FormData) {
  const workId = Number(formData.get("workId"));
  const back = `/creator/desk/${Number.isInteger(workId) ? workId : ""}?talk=feedbacks`;
  const account = await currentAccount();
  if (!canUseRole(account, "mentor")) redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  const mentor = await accountForSession(account, "Mentor");
  if (!mentor) redirect(`${back}&notice=account`);
  const body = String(formData.get("body") || "").trim();
  if (!Number.isInteger(workId) || !body) redirect(`${back}&notice=empty`);
  const saved = await saveMentorComment({ mentorId: mentor.account_id, workId, body });
  if ("error" in saved) redirect(`${back}&notice=${saved.error}`);
  await ensureCommentThreadColumns();
  await db().query(
    `INSERT INTO comment
       (work_id, author_id, parent_comment_id, body, created_at, likes, dislikes, channel, feedback_id)
     VALUES (?, ?, NULL, ?, NOW(), 0, 0, 'feedbacks', ?)`,
    [workId, mentor.account_id, body.slice(0, 4000), saved.id],
  );
  revalidatePath(`/creator/desk/${workId}`);
  revalidatePath("/mentor/history");
  redirect(`${back}&review=saved`);
}

async function mentorFeedbackPost(commentId: number, workId: number, mentorId: number) {
  await ensureCommentThreadColumns();
  const [rows] = await db().query<import("mysql2").RowDataPacket[]>(
    `SELECT comment_id, author_id, channel, feedback_id, parent_comment_id
     FROM comment
     WHERE comment_id = ? AND work_id = ?
     LIMIT 1`,
    [commentId, workId],
  );
  const row = rows[0];
  if (!row || String(row.channel) !== "feedbacks" || row.parent_comment_id != null || Number(row.author_id) !== mentorId) {
    return null;
  }
  return row;
}

async function deleteCommentTree(commentId: number) {
  const [kids] = await db().query<import("mysql2").RowDataPacket[]>(
    `SELECT comment_id FROM comment WHERE parent_comment_id = ?`,
    [commentId],
  );
  for (const kid of kids) await deleteCommentTree(Number(kid.comment_id));
  await db().query(`DELETE FROM comment WHERE comment_id = ?`, [commentId]);
}

export async function editMentorFeedbackPost(formData: FormData) {
  const workId = Number(formData.get("workId"));
  const commentId = Number(formData.get("commentId"));
  const back = `/creator/desk/${Number.isInteger(workId) ? workId : ""}?talk=feedbacks`;
  const account = await currentAccount();
  if (!canUseRole(account, "mentor")) redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  const mentor = await accountForSession(account, "Mentor");
  if (!mentor) redirect(`${back}&notice=account`);
  const strengths = String(formData.get("strengths") || "").trim();
  const improvements = String(formData.get("improvements") || "").trim();
  const recommendation = String(formData.get("recommendation") || "").trim();
  if (!Number.isInteger(workId) || !Number.isInteger(commentId) || !strengths || !improvements || !recommendation) {
    redirect(`${back}&notice=empty`);
  }
  const row = await mentorFeedbackPost(commentId, workId, mentor.account_id);
  if (!row) redirect(`${back}&notice=owner`);
  const parts = feedbackParts(strengths, improvements, recommendation);
  const body = parts.map((part) => (part.label ? `${part.label}. ${part.text}` : part.text)).join("\n\n");
  await db().query(`UPDATE comment SET body = ? WHERE comment_id = ?`, [body.slice(0, 4000), commentId]);
  if (row.feedback_id != null) {
    await db().query(
      `UPDATE mentor_feedback
       SET strengths = ?, improvements = ?, recommendation = ?, written_at = NOW()
       WHERE feedback_id = ? AND mentor_id = ?`,
      [strengths, improvements, recommendation, row.feedback_id, mentor.account_id],
    );
  }
  revalidatePath(`/creator/desk/${workId}`);
  revalidatePath("/mentor/history");
  redirect(`${back}&review=edited`);
}

export async function unsendMentorFeedbackPost(formData: FormData) {
  const workId = Number(formData.get("workId"));
  const commentId = Number(formData.get("commentId"));
  const back = `/creator/desk/${Number.isInteger(workId) ? workId : ""}?talk=feedbacks`;
  const account = await currentAccount();
  if (!canUseRole(account, "mentor")) redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  const mentor = await accountForSession(account, "Mentor");
  if (!mentor) redirect(`${back}&notice=account`);
  if (!Number.isInteger(workId) || !Number.isInteger(commentId)) redirect(`${back}&notice=owner`);
  const row = await mentorFeedbackPost(commentId, workId, mentor.account_id);
  if (!row) redirect(`${back}&notice=owner`);
  if (row.feedback_id != null) {
    const [notes] = await db().query<import("mysql2").RowDataPacket[]>(
      `SELECT request_id FROM mentor_feedback WHERE feedback_id = ? AND mentor_id = ? LIMIT 1`,
      [row.feedback_id, mentor.account_id],
    );
    await db().query(`DELETE FROM feedback_reply WHERE feedback_id = ?`, [row.feedback_id]);
    await db().query(`DELETE FROM mentor_feedback WHERE feedback_id = ? AND mentor_id = ?`, [row.feedback_id, mentor.account_id]);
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
  await deleteCommentTree(commentId);
  revalidatePath(`/creator/desk/${workId}`);
  revalidatePath("/mentor/history");
  redirect(`${back}&review=unsent`);
}

export async function requestFeedback(formData: FormData) {
  const account = await currentAccount();
  const mentorId = Number(formData.get("mentorId"));
  const q = String(formData.get("q") || "").trim();
  const back = `/creator/request?mentor=${Number.isInteger(mentorId) ? mentorId : ""}&q=${encodeURIComponent(q)}`;
  if (!canUseRole(account, "creator")) redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  const creator = await accountForSession(account, "Creator");
  if (!creator) redirect(`${back}&request=account`);
  const workId = Number(formData.get("workId"));
  const note = String(formData.get("note") || "").trim();
  if (!Number.isInteger(mentorId) || !Number.isInteger(workId) || !note) redirect(`${back}&request=required`);
  const saved = await requestMentorReview({
    creatorId: creator.account_id,
    mentorId,
    workId,
    note,
  });
  if ("error" in saved) redirect(`${back}&request=${saved.error}`);
  revalidatePath("/creator/request");
  revalidatePath("/mentor/requests");
  redirect(`${back}&request=saved&piece=${encodeURIComponent(saved.title)}&who=${encodeURIComponent(saved.mentor)}`);
}

export async function nominateWork(formData: FormData) {
  const account = await currentAccount();
  if (!canUseRole(account, "mentor")) redirect("/sign-in?returnTo=/mentor/nominate");
  const mentor = await accountForSession(account, "Mentor");
  if (!mentor) redirect("/mentor/nominate?nominate=account");
  const workId = Number(formData.get("workId"));
  const reason = String(formData.get("reason") || "").trim();
  if (!Number.isInteger(workId) || !reason) redirect("/mentor/nominate?nominate=required");
  if (!(await hasPieceInteraction(mentor.account_id, workId))) redirect("/mentor/nominate?nominate=work");
  const saved = await nominatePiece({ mentorId: mentor.account_id, workId, reason });
  if ("error" in saved) redirect("/mentor/nominate?nominate=work");
  revalidatePath("/mentor/nominate");
  redirect(`/mentor/nominate?nominate=saved&piece=${encodeURIComponent(saved.title)}`);
}

export async function createScoutOpportunity(formData: FormData) {
  const account = await currentAccount();
  if (!canUseRole(account, "scout")) redirect("/sign-in?returnTo=/opportunities");
  const scout = await accountForSession(account, "Talent Scout");
  if (!scout) redirect("/opportunities?opportunity=account");
  const title = String(formData.get("title") || "").trim();
  const kind = String(formData.get("kind") || "").trim();
  const startsOn = String(formData.get("startsOn") || "").trim();
  const endsOn = String(formData.get("endsOn") || "").trim();
  const description = String(formData.get("description") || "").trim();
  if (!title || !startsOn) redirect("/opportunities?opportunity=required");
  const saved = await createOpportunity({
    scoutId: scout.account_id,
    title,
    kind,
    startsOn,
    endsOn,
    description,
  });
  if ("error" in saved) redirect(`/opportunities?opportunity=${saved.error}`);
  revalidatePath("/scout/desk");
  revalidatePath("/opportunities");
  redirect(`/opportunities?opportunity=saved&title=${encodeURIComponent(saved.title)}`);
}

export async function applyModerationAction(formData: FormData) {
  const workId = Number(formData.get("workId"));
  const action = String(formData.get("action") || "");
  const requested = safeNext(String(formData.get("back") || ""));
  const back = requested.startsWith("/moderator/") || requested.startsWith("/creator/desk/")
    ? requested
    : `/creator/desk/${Number.isInteger(workId) ? workId : ""}`;
  const moderator = await requireRole("moderator");
  if (!moderator) redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  const record = await accountForSession(moderator, "Moderator");
  if (!record) redirect(`${back}${back.includes("?") ? "&" : "?"}case=account`);
  if (!Number.isInteger(workId) || (action !== "kept available" && action !== "hidden" && action !== "removed")) {
    redirect(`${back}${back.includes("?") ? "&" : "?"}case=action`);
  }
  const findings = action === "removed"
    ? "Removed from the site."
    : action === "hidden"
      ? "Hidden from the feed. The creator can still open it."
      : "Kept on the feed.";
  const reports = await reportsForWork(String(workId));
  const open = reports.find((item) => item.caseId) || reports[0];
  const saved = open?.caseId
    ? await updateModerationCase({
        moderatorId: record.account_id,
        caseId: open.caseId,
        findings,
        action,
        status: "closed",
      })
    : await openModerationCase({
        moderatorId: record.account_id,
        moderatorName: record.name,
        reportId: open?.reportId || 0,
        workId,
        findings,
        action,
        status: "closed",
      });
  if ("error" in saved) redirect(`${back}${back.includes("?") ? "&" : "?"}case=${saved.error || "missing"}`);
  revalidatePath("/moderator/reports");
  revalidatePath("/moderator/cases");
  revalidatePath("/feed");
  revalidatePath(`/creator/desk/${workId}`);
  const join = back.includes("?") ? "&" : "?";
  redirect(`${back}${join}mod=${encodeURIComponent(action)}&piece=${encodeURIComponent(saved.title || "")}`);
}

export async function decideReport(formData: FormData) {
  const moderator = await requireRole("moderator");
  if (!moderator) redirect("/sign-in?returnTo=/moderator/reports");
  const record = await accountForSession(moderator, "Moderator");
  if (!record) redirect("/moderator/reports?case=account");
  const caseId = Number(formData.get("caseId"));
  const findings = String(formData.get("findings") || "").trim();
  const action = String(formData.get("action") || "");
  const status = String(formData.get("close") || "") === "yes" ? "closed" : String(formData.get("caseStatus") || "");
  const back = safeNext(String(formData.get("back") || ""));
  const fail = (code: string): never => {
    if (back.startsWith("/moderator/cases/")) redirect(`${back}?case=${code}`);
    redirect(`/moderator/reports?case=${code}`);
  };
  if (!Number.isInteger(caseId) || !findings) fail("required");
  const saved = await updateModerationCase({
    moderatorId: record.account_id,
    caseId,
    findings,
    action,
    status,
  });
  if ("error" in saved) fail(saved.error || "missing");
  revalidatePath("/moderator/reports");
  revalidatePath("/moderator/cases");
  revalidatePath("/feed");
  if (back.startsWith("/moderator/cases/")) {
    revalidatePath(back);
    redirect(`${back}?case=saved`);
  }
  redirect(`/moderator/reports?case=saved&piece=${encodeURIComponent(saved.title || "")}&before=${encodeURIComponent(saved.before || "")}&action=${encodeURIComponent(saved.action || "")}`);
}

export async function openReportCase(formData: FormData) {
  const moderator = await requireRole("moderator");
  const reportId = Number(formData.get("reportId")) || 0;
  const workId = Number(formData.get("workId")) || 0;
  const back = reportId
    ? `/moderator/cases/new?report=${reportId}`
    : `/moderator/cases/new?work=${Number.isInteger(workId) ? workId : ""}`;
  if (!moderator) redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  const record = await accountForSession(moderator, "Moderator");
  if (!record) redirect(`${back}&case=account`);
  const findings = String(formData.get("findings") || "").trim();
  const action = String(formData.get("action") || "");
  const status = String(formData.get("close") || "") === "yes" ? "closed" : String(formData.get("caseStatus") || "");
  if (!findings || (!reportId && !workId)) redirect(`${back}&case=required`);
  const saved = await openModerationCase({
    moderatorId: record.account_id,
    moderatorName: record.name,
    reportId,
    workId,
    findings,
    action,
    status,
  });
  if ("error" in saved) redirect(`${back}&case=${saved.error || "missing"}`);
  revalidatePath("/moderator/reports");
  revalidatePath("/moderator/cases");
  revalidatePath("/moderator/users");
  revalidatePath("/feed");
  if (workId) revalidatePath(`/creator/desk/${workId}`);
  redirect(`/moderator/cases/${saved.caseId}?case=saved`);
}

export async function saveUserCase(formData: FormData) {
  const source = String(formData.get("source") || "");
  const reportId = Number(formData.get("reportId"));
  const back = source === "account" || source === "comment" || source === "nomination" || source === "opportunity"
    ? `/moderator/users/case?source=${source}&report=${Number.isInteger(reportId) ? reportId : ""}`
    : "/moderator/users";
  const moderator = await requireRole("moderator");
  if (!moderator) redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  const record = await accountForSession(moderator, "Moderator");
  if (!record) redirect(`${back}&case=account`);
  const findings = String(formData.get("findings") || "").trim();
  const action = String(formData.get("action") || "");
  const status = String(formData.get("close") || "") === "yes" ? "closed" : String(formData.get("caseStatus") || "");
  if (source !== "account" && source !== "comment" && source !== "nomination" && source !== "opportunity") {
    redirect("/moderator/users?case=missing");
  }
  if (!findings || !Number.isInteger(reportId)) redirect(`${back}&case=required`);
  const saved = await saveAccountCase({
    moderatorId: record.account_id,
    source,
    reportId,
    findings,
    action,
    status,
  });
  if ("error" in saved) redirect(`${back}&case=${saved.error}`);
  revalidatePath("/moderator/users");
  revalidatePath("/moderator/history");
  revalidatePath("/notifications");
  revalidatePath(`/profile`);
  redirect(`${back}&case=saved`);
}

export async function decideReview(id: string, status: ReviewRequest["status"]) {
  await setReviewStatus(id, status);
  revalidatePath("/mentor/desk");
  revalidatePath(`/mentor/desk/${id}`);
}

export async function recordFeedback(formData: FormData) {
  const id = String(formData.get("id") || "");
  const strengths = String(formData.get("strengths") || "").trim();
  const improvements = String(formData.get("improvements") || "").trim();
  const recommendations = String(formData.get("recommendations") || "").trim();
  if (!strengths || !improvements || !recommendations) {
    redirect(`/mentor/desk/${id}/feedback?error=required`);
  }
  const result = await saveFeedback(id, { strengths, improvements, recommendations });
  if (result && "error" in result) redirect(`/mentor/desk/${id}`);
  redirect(`/mentor/desk/${id}/feedback/sent`);
}

export async function fileTicket(formData: FormData) {
  const name = String(formData.get("name") || "").trim();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const title = String(formData.get("title") || "").trim();
  const description = String(formData.get("description") || "").trim();
  if (emailError(email)) redirect("/help?error=email");
  if (!name || !title || !description) redirect("/help?error=required");
  await addTicket({ name, email, title, description });
  redirect(`/help?email=${encodeURIComponent(email)}&sent=1`);
}

export async function replyToTicket(formData: FormData) {
  const staff = await requireStaff();
  if (!staff) redirect("/sign-in");
  const id = String(formData.get("id") || "");
  const answer = String(formData.get("answer") || "").trim();
  const result = await answerTicketRecord(id, answer);
  if (result && "error" in result) redirect(`${staff.role === "administrator" ? "/administrator/tickets" : "/moderator/tickets"}?ticket=required`);
  revalidatePath("/moderator/desk");
  revalidatePath("/administrator/desk");
  revalidatePath("/help");
}

export async function resolveTicket(id: string) {
  const staff = await requireStaff();
  if (!staff) redirect("/sign-in");
  await setTicketStatus(id, "resolved");
  revalidatePath("/moderator/desk");
  revalidatePath("/administrator/desk");
  revalidatePath("/help");
}

export async function escalateTicket(id: string) {
  const moderator = await requireRole("moderator");
  if (!moderator) redirect("/sign-in");
  await setTicketStatus(id, "escalated");
  revalidatePath("/moderator/desk");
  revalidatePath("/administrator/desk");
  revalidatePath("/help");
}

const escalationKinds = ["user", "post", "policy", "technical"] as const;

export async function escalateIssue(formData: FormData) {
  const back = "/moderator/escalate";
  const moderator = await requireRole("moderator");
  if (!moderator) redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  const record = await accountForSession(moderator, "Moderator");
  if (!record) redirect(`${back}?issue=account`);
  const kind = String(formData.get("kind") || "");
  if (!escalationKinds.includes(kind as (typeof escalationKinds)[number])) redirect(`${back}?issue=kind`);
  const details = String(formData.get("details") || "").trim().slice(0, 2000);
  if (!details) redirect(`${back}?issue=details`);
  await ensureIssueEscalations();
  let title = "";
  let subjectId: number | null = null;
  if (kind === "user" || kind === "post") {
    const subjectIdValue = Number(formData.get("subjectId"));
    if (!Number.isInteger(subjectIdValue) || subjectIdValue < 1) redirect(`${back}?issue=choose`);
    const [rows] = kind === "user"
      ? await db().query<import("mysql2").RowDataPacket[]>(
        `SELECT name AS title FROM account WHERE account_id = ? LIMIT 1`,
        [subjectIdValue],
      )
      : await db().query<import("mysql2").RowDataPacket[]>(
        `SELECT title FROM creative_work WHERE work_id = ? LIMIT 1`,
        [subjectIdValue],
      );
    if (!rows[0]) redirect(`${back}?issue=choose`);
    title = String(rows[0].title);
    subjectId = subjectIdValue;
  } else {
    title = String(formData.get("title") || "").replace(/\s+/g, " ").trim().slice(0, 160);
    if (!title) redirect(`${back}?issue=title`);
  }
  await db().query(
    `INSERT INTO issue_escalation (moderator_id, kind, subject_id, title, details, recorded_at)
     VALUES (?, ?, ?, ?, ?, NOW())`,
    [record.account_id, kind, subjectId, title, details],
  );
  revalidatePath("/moderator/escalate");
  revalidatePath("/administrator/activity");
  redirect(`${back}?issue=sent`);
}

export async function ignoreTicket(formData: FormData) {
  const staff = await requireStaff();
  if (!staff) redirect("/sign-in");
  const id = String(formData.get("id") || "");
  const choice = String(formData.get("ignoreReason") || "");
  const other = String(formData.get("otherReason") || "").trim();
  const reason = choice === "other" ? other : choice;
  const back = staff.role === "administrator" ? "/administrator/tickets" : "/moderator/tickets";
  if (!reason) redirect(`${back}?ticket=reason`);
  await setTicketStatus(id, "ignored", reason);
  revalidatePath("/moderator/desk");
  revalidatePath("/administrator/desk");
  revalidatePath("/help");
}

export async function decideMentorRequest(formData: FormData) {
  const account = await currentAccount();
  if (!canUseRole(account, "mentor")) redirect("/sign-in?returnTo=/mentor/requests");
  const mentor = await accountForSession(account, "Mentor");
  if (!mentor) redirect("/mentor/requests?request=account");
  const requestId = Number(formData.get("requestId"));
  const status = String(formData.get("status") || "");
  if (!Number.isInteger(requestId) || (status !== "accepted" && status !== "declined")) {
    redirect("/mentor/requests?request=invalid");
  }
  const saved = await decideReviewRequest(mentor.account_id, requestId, status);
  if ("error" in saved) redirect(`/mentor/requests?request=${saved.error}`);
  revalidatePath("/mentor/requests");
  redirect(`/mentor/requests?request=${status}`);
}

export async function decideFeaturedNomination(formData: FormData) {
  const account = await currentAccount();
  if (!canUseRole(account, "moderator")) redirect("/sign-in?returnTo=/moderator/nominations");
  const moderator = await accountForSession(account, "Moderator");
  if (!moderator) redirect("/moderator/nominations?nomination=account");
  const nominationId = Number(formData.get("nominationId"));
  const status = String(formData.get("status") || "");
  if (!Number.isInteger(nominationId) || (status !== "approved" && status !== "declined")) {
    redirect("/moderator/nominations?nomination=invalid");
  }
  const saved = await decideNomination(moderator.account_id, nominationId, status);
  if ("error" in saved) redirect(`/moderator/nominations?nomination=${saved.error}`);
  revalidatePath("/moderator/nominations");
  revalidatePath("/feed");
  redirect(`/moderator/nominations?nomination=${status}`);
}

export async function sendPrivateMessage(formData: FormData) {
  const account = await currentAccount();
  if (!account || account.status !== "active") redirect("/sign-in?returnTo=/messages");
  const sender = await accountForSession(account);
  if (!sender) redirect("/messages?message=account");
  const recipientId = Number(formData.get("recipientId"));
  const back = String(formData.get("back") || "/messages");
  const next = back.startsWith("/") ? back : "/messages";
  const fail = (code: string) => redirect(`${next}${next.includes("?") ? "&" : "?"}message=${code}`);
  const typed = String(formData.get("body") || "").trim();
  const workId = Number(formData.get("workId") || 0);
  let body = typed;
  if (workId) {
    if (!Number.isInteger(workId) || workId < 1) fail("piece");
    const [rows] = await db().query<import("mysql2").RowDataPacket[]>(
      `SELECT work_id FROM creative_work
       WHERE work_id = ? AND creator_id = ? AND archived = 0 AND removed = 0
       LIMIT 1`,
      [workId, sender.account_id],
    );
    if (!rows[0]) fail("piece");
    body = `${typed}\n\n[[piece:${workId}]]`;
  }
  const saved = await sendDirectMessage(sender.account_id, recipientId, body);
  if ("error" in saved) fail(saved.error);
  revalidatePath("/messages");
  revalidatePath("/notifications");
  redirect(`${next}${next.includes("?") ? "&" : "?"}message=sent`);
}

function ownPieceReturn(value: string) {
  if (!value.startsWith("/profile") && !value.startsWith("/creator/desk/")) return "/profile?piece=saved";
  let url: URL;
  try {
    url = new URL(value, "http://xpression.local");
  } catch {
    return "/profile?piece=saved";
  }
  const path = url.pathname;
  if (path !== "/profile" && !/^\/profile\/\d+$/.test(path) && !/^\/creator\/desk\/\d+$/.test(path)) {
    return "/profile?piece=saved";
  }
  const next = new URL(path, "http://xpression.local");
  if (url.searchParams.get("shelf") === "archive") next.searchParams.set("shelf", "archive");
  const media = url.searchParams.get("media");
  if (media === "Writing" || media === "Visual art" || media === "Music") next.searchParams.set("media", media);
  next.searchParams.set("piece", "saved");
  return `${next.pathname}${next.search}`;
}

export async function saveOwnPiece(formData: FormData) {
  const account = await currentAccount();
  if (!canUseRole(account, "creator")) redirect("/sign-in?returnTo=/profile");
  const creator = await accountForSession(account, "Creator");
  if (!creator) redirect("/profile?piece=account");
  const workId = Number(formData.get("workId"));
  const intent = String(formData.get("intent") || "");
  if (!Number.isInteger(workId)) redirect("/profile?piece=missing");
  const title = String(formData.get("title") || "");
  const description = String(formData.get("description") || "").trim();
  const link = String(formData.get("link") || "").trim();
  const piecePath = `/creator/desk/${workId}`;
  if (intent === "edit") {
    const [works] = await db().query<import("mysql2").RowDataPacket[]>(
      `SELECT media_type FROM creative_work WHERE work_id = ? AND creator_id = ? LIMIT 1`,
      [workId, creator.account_id],
    );
    const media = String(works[0]?.media_type || "");
    const problem = editProblem({ media, description, link });
    if (!title.trim() || title.trim().length > 160) redirect(`${piecePath}?piece=title`);
    if (problem) redirect(`${piecePath}?piece=${problem}`);
    const tone = String(formData.get("tone") || "").trim();
    const allowed = (await activePostCategories()).some((name) => name.toLowerCase() === tone.toLowerCase());
    if (!allowed) redirect(`${piecePath}?piece=category`);
  }
  const mediaChoice = String(formData.get("media") || "");
  const media = mediaChoice === "Writing" || mediaChoice === "Visual art" || mediaChoice === "Music" ? mediaChoice : "";
  const saved = intent === "earlier" || intent === "later"
    ? await moveOwnPiece(creator.account_id, workId, intent, media)
    : await setOwnPiece({
      creatorId: creator.account_id,
      workId,
      featured: intent === "feature" ? true : intent === "unfeature" ? false : undefined,
      archived: intent === "archive" || intent === "remove" ? true : intent === "restore" ? false : undefined,
      ownerRemoved: intent === "remove" ? true : undefined,
      title: intent === "edit" ? title : undefined,
      description: intent === "edit" ? description : undefined,
      link: intent === "edit" ? link : undefined,
      tone: intent === "edit" ? String(formData.get("tone") || "").trim() : undefined,
    });
  if ("error" in saved) redirect(`${intent === "edit" ? piecePath : "/profile"}?piece=${saved.error}`);
  revalidatePath("/profile");
  revalidatePath(`/profile/${creator.account_id}`);
  revalidatePath("/feed");
  revalidatePath(piecePath);
  redirect(intent === "edit" ? `${piecePath}?piece=saved` : ownPieceReturn(String(formData.get("back") || "")));
}

export async function setContentVisibility(formData: FormData) {
  const account = await currentAccount();
  const workId = Number(formData.get("workId"));
  const action = String(formData.get("action") || "");
  const requested = String(formData.get("back") || "").split("?")[0];
  const piece = /^\/creator\/desk\/\d+$/.test(requested) ? requested : "";
  if (!canUseRole(account, "administrator")) {
    redirect(piece ? `/sign-in?returnTo=${encodeURIComponent(piece)}` : "/sign-in?returnTo=/administrator/content");
  }
  if (!Number.isInteger(workId) || (action !== "show" && action !== "hide" && action !== "remove")) {
    redirect(piece ? `${piece}?mod=invalid` : "/administrator/content?content=invalid");
  }
  const saved = await setPostVisibility(workId, action);
  if ("error" in saved) redirect(piece ? `${piece}?mod=missing` : "/administrator/content?content=missing");
  const admin = await accountForSession(account, "Administrator");
  if (admin) await recordStaffAction(admin.account_id, "content", `${action} ${saved.title}`, `/creator/desk/${workId}`);
  revalidatePath("/administrator/content");
  revalidatePath("/feed");
  revalidatePath(`/creator/desk/${workId}`);
  if (piece) redirect(`${piece}?mod=${action}`);
  redirect(`/administrator/content?content=${action}&title=${encodeURIComponent(saved.title)}`);
}

export async function toggleFollow(formData: FormData) {
  const account = await currentAccount();
  if (!account || account.status !== "active") redirect("/sign-in?returnTo=/feed");
  const person = await accountForSession(account);
  if (!person) redirect("/profile?follow=account");
  const creatorId = Number(formData.get("creatorId"));
  const follow = String(formData.get("follow") || "") === "yes";
  const requested = String(formData.get("back") || "");
  const back = requested.startsWith("/profile") ? requested : `/profile/${creatorId}`;
  const saved = await followCreator(person.account_id, creatorId, follow);
  if ("error" in saved) redirect(`${back}${back.includes("?") ? "&" : "?"}follow=${saved.error}`);
  revalidatePath(back);
  revalidatePath("/saved");
  redirect(back);
}

export async function saveFeedbackReply(formData: FormData) {
  const account = await currentAccount();
  if (!canUseRole(account, "creator")) redirect("/sign-in?returnTo=/creator/feedback");
  const creator = await accountForSession(account, "Creator");
  if (!creator) redirect("/creator/feedback?reply=account");
  const feedbackId = Number(formData.get("feedbackId"));
  const saved = await replyToFeedback(creator.account_id, feedbackId, String(formData.get("reply") || ""));
  if ("error" in saved) redirect(`/creator/feedback?reply=${saved.error}`);
  revalidatePath("/creator/feedback");
  redirect("/creator/feedback?reply=saved");
}

export async function sendOpportunityInvite(formData: FormData) {
  const account = await currentAccount();
  if (!canUseRole(account, "scout")) redirect("/sign-in?returnTo=/opportunities");
  const scout = await accountForSession(account, "Talent Scout");
  if (!scout) redirect("/opportunities?invite=account");
  const opportunityId = Number(formData.get("opportunityId"));
  const creatorId = Number(formData.get("creatorId"));
  const saved = await inviteToOpportunity(scout.account_id, opportunityId, creatorId);
  const back = `/opportunities/${opportunityId}`;
  if ("error" in saved) redirect(`${back}?invite=${saved.error}`);
  revalidatePath(back);
  revalidatePath("/scout/responses");
  redirect(`${back}?invite=sent`);
}

export async function setOpportunityAccess(formData: FormData) {
  const opportunityId = Number(formData.get("opportunityId"));
  const status = String(formData.get("status") || "");
  const back = `/opportunities/${opportunityId}`;
  const account = await currentAccount();
  if (!canUseRole(account, "administrator")) redirect(`/sign-in?returnTo=${encodeURIComponent(back)}`);
  if (status !== "open" && status !== "closed") redirect(`${back}?opportunity=invalid`);
  const saved = await setOpportunityStanding(opportunityId, status);
  if ("error" in saved) redirect(`${back}?opportunity=gone`);
  const admin = await accountForSession(account, "Administrator");
  if (admin) await recordStaffAction(admin.account_id, "content", `${status} opportunity ${opportunityId}`, back);
  revalidatePath(back);
  revalidatePath("/opportunities");
  revalidatePath("/administrator/content");
  redirect(`${back}?opportunity=${status}`);
}

export async function answerInvitation(formData: FormData) {
  const account = await currentAccount();
  const back = String(formData.get("back") || "");
  const next = /^\/opportunities\/\d+$/.test(back) ? back : "/notifications?tab=invitations";
  const withNote = (code: string) => `${next}${next.includes("?") ? "&" : "?"}invite=${code}`;
  if (!canUseRole(account, "creator")) redirect(`/sign-in?returnTo=${encodeURIComponent(next)}`);
  const creator = await accountForSession(account, "Creator");
  if (!creator) redirect(withNote("account"));
  const invitationId = Number(formData.get("invitationId"));
  const status = String(formData.get("status") || "");
  if (status !== "accepted" && status !== "declined") redirect(withNote("invalid"));
  const saved = await respondToInvitation(creator.account_id, invitationId, status);
  if ("error" in saved) redirect(withNote(saved.error));
  revalidatePath("/notifications");
  revalidatePath(next.split("?")[0]);
  redirect(withNote(status));
}

export async function saveOpportunityChanges(formData: FormData) {
  const account = await currentAccount();
  if (!canUseRole(account, "scout")) redirect("/sign-in?returnTo=/opportunities");
  const scout = await accountForSession(account, "Talent Scout");
  if (!scout) redirect("/opportunities?opportunity=account");
  const opportunityId = Number(formData.get("opportunityId"));
  const saved = await updateOpportunity({
    scoutId: scout.account_id,
    opportunityId,
    title: String(formData.get("title") || ""),
    startsOn: String(formData.get("startsOn") || ""),
    endsOn: String(formData.get("endsOn") || ""),
    description: String(formData.get("description") || ""),
    status: String(formData.get("close") || "") === "yes"
      ? "closed"
      : String(formData.get("close") || "") === "reopen"
        ? "open"
        : "keep",
  });
  if ("error" in saved) redirect(`/opportunities/${opportunityId}?opportunity=${saved.error}`);
  revalidatePath("/opportunities");
  redirect(`/opportunities/${opportunityId}?opportunity=saved`);
}

export async function saveSystemSettings(formData: FormData) {
  const account = await currentAccount();
  if (!canUseRole(account, "administrator")) redirect("/sign-in?returnTo=/administrator/settings");
  await savePlatformSettings({
    commentsOpen: String(formData.get("commentsOpen") || "") !== "no",
    gifsAllowed: String(formData.get("gifsAllowed") || "") !== "no",
    uploadNote: String(formData.get("uploadNote") || "").trim(),
    moderationRule: String(formData.get("moderationRule") || "").trim(),
  });
  const admin = await accountForSession(account, "Administrator");
  if (admin) await recordStaffAction(admin.account_id, "settings", "Updated platform settings", "/administrator/settings");
  revalidatePath("/administrator/settings");
  redirect("/administrator/settings?settings=saved");
}

export async function saveCategoryChange(formData: FormData) {
  const account = await currentAccount();
  if (!canUseRole(account, "administrator")) redirect("/sign-in?returnTo=/administrator/categories");
  const intent = String(formData.get("intent") || "");
  if (intent === "add") {
    const saved = await addCreativeCategory(String(formData.get("name") || ""), "genre");
    if ("error" in saved) redirect(`/administrator/categories?category=${saved.error}`);
  } else if (intent === "merge") {
    const saved = await mergeCategories(
      Number(formData.get("firstId")),
      Number(formData.get("secondId")),
      String(formData.get("name") || ""),
    );
    if ("error" in saved) redirect(`/administrator/categories?category=${saved.error}`);
  } else if (intent === "remove") {
    const saved = await removeCategory(Number(formData.get("categoryId")));
    if ("error" in saved) redirect(`/administrator/categories?category=${saved.error}`);
  } else {
    const saved = await updateCategory(
      Number(formData.get("categoryId")),
      String(formData.get("name") || ""),
      String(formData.get("active") || "") === "yes",
    );
    if ("error" in saved) redirect(`/administrator/categories?category=${saved.error}`);
  }
  const admin = await accountForSession(account, "Administrator");
  if (admin) {
    const summary = intent === "remove" ? "Removed a category" : `Updated categories (${intent || "save"})`;
    await recordStaffAction(admin.account_id, "categories", summary, "/administrator/categories");
  }
  revalidatePath("/administrator/categories");
  redirect(`/administrator/categories?category=${intent === "remove" ? "removed" : "saved"}`);
}

export async function assignAccountRole(formData: FormData) {
  const account = await currentAccount();
  if (!canUseRole(account, "administrator")) redirect("/sign-in?returnTo=/administrator/roles");
  const admin = await accountForSession(account, "Administrator");
  if (!admin) redirect("/administrator/roles?role=account");
  const accountId = Number(formData.get("accountId"));
  const role = String(formData.get("role") || "");
  const roles = ["Creator", "Mentor", "Talent Scout", "Moderator", "Administrator"] as const;
  if (!Number.isInteger(accountId) || !roles.includes(role as (typeof roles)[number])) {
    redirect("/administrator/roles?role=invalid");
  }
  if (accountId === admin.account_id) redirect("/administrator/roles?role=self");
  const [rows] = await db().query<import("mysql2").RowDataPacket[]>(
    `SELECT email, role,
            (SELECT COUNT(*) FROM creative_work WHERE creator_id = account.account_id) AS works,
            (SELECT COUNT(*) FROM opportunity WHERE scout_id = account.account_id) AS calls
     FROM account WHERE account_id = ? LIMIT 1`,
    [accountId],
  );
  const target = rows[0];
  if (!target) redirect("/administrator/roles?role=missing");
  if (Number(target.works) > 0 && role !== "Creator") redirect("/administrator/roles?role=works");
  if (Number(target.calls) > 0 && role !== "Talent Scout") redirect("/administrator/roles?role=calls");
  if (String(target.role) === "Administrator" && role !== "Administrator") {
    const [admins] = await db().query<import("mysql2").RowDataPacket[]>(
      `SELECT COUNT(*) AS n FROM account WHERE role = 'Administrator' AND status = 'active' AND account_id <> ?`,
      [accountId],
    );
    if (!Number(admins[0]?.n)) redirect("/administrator/roles?role=last");
  }
  await db().query(`UPDATE account SET role = ? WHERE account_id = ?`, [role, accountId]);
  setAccountRoleByEmail(String(target.email), role as (typeof roles)[number]);
  await recordStaffAction(admin.account_id, "roles", `Set ${target.email} to ${role}`, "/administrator/roles");
  revalidatePath("/administrator/roles");
  redirect("/administrator/roles?role=saved");
}

export async function createAnalyticsReport(formData: FormData) {
  const account = await currentAccount();
  if (!canUseRole(account, "administrator")) redirect("/sign-in?returnTo=/administrator/analytics");
  const admin = await accountForSession(account, "Administrator");
  if (!admin) redirect("/administrator/analytics?report=account");
  const reportType = String(formData.get("reportType") || "");
  if (reportType !== "accounts" && reportType !== "creative posts") {
    redirect("/administrator/analytics?report=type");
  }
  const saved = await generateAnalytics({
    administratorId: admin.account_id,
    reportType,
    subjectId: Number(formData.get("subjectId")),
    dateFrom: String(formData.get("dateFrom") || ""),
    dateTo: String(formData.get("dateTo") || ""),
  });
  if ("error" in saved) redirect(`/administrator/analytics?report=${saved.error}`);
  revalidatePath("/administrator/analytics");
  redirect(`/administrator/analytics?report=saved&id=${saved.id}`);
}

export async function sendScoutNote(formData: FormData) {
  const creator = String(formData.get("creator") || "").trim();
  const slug = String(formData.get("slug") || "").trim();
  const kind = String(formData.get("kind") || "message") === "invite" ? "invite" : "message";
  const body = String(formData.get("body") || "").trim();
  const path = kind === "invite" ? "invite" : "message";
  if (!creator || !body) redirect(`/scout/desk/${slug}/${path}?error=required`);
  await addScoutNote({ creator, kind: kind as ScoutNote["kind"], body });
  redirect(`/scout/desk/${slug}/${path}/sent`);
}
