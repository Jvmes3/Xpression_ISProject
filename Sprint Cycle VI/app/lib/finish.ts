import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { db } from "./db";
import { postFilters } from "./post-filters";

let ready: Promise<void> | null = null;

export function ensureCycleSix() {
  ready ??= prepareCycleSix().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}

async function hasColumn(table: string, column: string) {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT COUNT(*) AS n
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column],
  );
  return Number(rows[0]?.n) > 0;
}

async function prepareCycleSix() {
  if (!(await hasColumn("creative_work", "removed"))) {
    await db().query(`ALTER TABLE creative_work ADD COLUMN removed TINYINT NOT NULL DEFAULT 0`);
  }
  if (!(await hasColumn("opportunity", "status"))) {
    await db().query(`ALTER TABLE opportunity ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'open'`);
  }
  if (!(await hasColumn("category", "active"))) {
    await db().query(`ALTER TABLE category ADD COLUMN active TINYINT NOT NULL DEFAULT 1`);
  }
  if (!(await hasColumn("account_restriction", "note"))) {
    await db().query(`ALTER TABLE account_restriction ADD COLUMN note VARCHAR(1000) NULL`);
  }
  if (!(await hasColumn("account_restriction", "lifted_at"))) {
    await db().query(`ALTER TABLE account_restriction ADD COLUMN lifted_at DATETIME NULL`);
  }
  if (!(await hasColumn("account", "interests"))) {
    await db().query(`ALTER TABLE account ADD COLUMN interests VARCHAR(200) NULL`);
  }
  await ensureShowcaseColumns();
  await db().query(
    `CREATE TABLE IF NOT EXISTS saved_creator (
       save_id INT NOT NULL AUTO_INCREMENT,
       account_id INT NOT NULL,
       creator_id INT NOT NULL,
       saved_at DATETIME NOT NULL,
       PRIMARY KEY (save_id),
       UNIQUE KEY uq_saved_creator (account_id, creator_id)
     )`,
  );
  await db().query(
    `CREATE TABLE IF NOT EXISTS staff_action (
       action_id INT NOT NULL AUTO_INCREMENT,
       account_id INT NOT NULL,
       kind VARCHAR(40) NOT NULL,
       summary VARCHAR(255) NOT NULL,
       href VARCHAR(255) NULL,
       acted_at DATETIME NOT NULL,
       PRIMARY KEY (action_id)
     )`,
  );
  await db().query(
    `CREATE TABLE IF NOT EXISTS mentor_review (
       review_id INT NOT NULL AUTO_INCREMENT,
       mentor_id INT NOT NULL,
       creator_id INT NOT NULL,
       stars TINYINT NOT NULL,
       body VARCHAR(500) NOT NULL,
       written_at DATETIME NOT NULL,
       PRIMARY KEY (review_id),
       UNIQUE KEY uq_mentor_review (mentor_id, creator_id)
     )`,
  );
  await db().query(
    `CREATE TABLE IF NOT EXISTS direct_message (
       message_id INT NOT NULL AUTO_INCREMENT,
       sender_id INT NOT NULL,
       recipient_id INT NOT NULL,
       body TEXT NOT NULL,
       sent_at DATETIME NOT NULL,
       PRIMARY KEY (message_id)
     )`,
  );
  const settings: [string, string][] = [
    ["comments_open", "yes"],
    ["gifs_allowed", "yes"],
    ["upload_note", "Use a picture for visual art, a document for writing, and a link for music."],
    ["moderation_rule", "Reported work stays visible until a moderator keeps, hides, or removes it."],
  ];
  for (const [name, value] of settings) {
    await db().query(
      `INSERT INTO platform_setting (name, value)
       SELECT ?, ? FROM DUAL
       WHERE NOT EXISTS (SELECT 1 FROM platform_setting WHERE name = ?)`,
      [name, value, name],
    );
  }
  const media: [string, string][] = [
    ["Writing", "media"],
    ["Visual art", "media"],
    ["Music", "media"],
  ];
  for (const [name, kind] of media) {
    await db().query(
      `INSERT INTO category (name, kind, active)
       SELECT ?, ?, 1 FROM DUAL
       WHERE NOT EXISTS (SELECT 1 FROM category WHERE name = ? AND kind = ?)`,
      [name, kind, name, kind],
    );
  }
  await db().query(
    `UPDATE category
     SET kind = 'genre'
     WHERE kind = 'tag'
        OR (kind = 'media' AND name NOT IN ('Writing', 'Visual art', 'Music'))`,
  );
  const [seeded] = await db().query<RowDataPacket[]>(
    `SELECT value FROM platform_setting WHERE name = 'categories_seeded' LIMIT 1`,
  );
  if (String(seeded[0]?.value || "") !== "yes") {
    const genres = ["Entertaining", "Educational", "Personal", "Experimental"];
    for (const name of genres) {
      await db().query(
        `INSERT INTO category (name, kind, active)
         SELECT ?, 'genre', 1 FROM DUAL
         WHERE NOT EXISTS (SELECT 1 FROM category WHERE name = ? AND kind = 'genre')`,
        [name, name],
      );
    }
    await db().query(
      `INSERT INTO platform_setting (name, value)
       SELECT 'categories_seeded', 'yes' FROM DUAL
       WHERE NOT EXISTS (SELECT 1 FROM platform_setting WHERE name = 'categories_seeded')`,
    );
  }
  const [reportType] = await db().query<RowDataPacket[]>(
    `SELECT COLUMN_TYPE AS kind
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'analytics_report' AND COLUMN_NAME = 'report_type'`,
  );
  if (!String(reportType[0]?.kind || "").includes("nominations")) {
    await db().query(
      `ALTER TABLE analytics_report
       MODIFY report_type ENUM('platform usage', 'accounts', 'creative posts', 'nominations') NOT NULL`,
    );
  }
}

export async function recordStaffAction(accountId: number, kind: string, summary: string, href = "") {
  await ensureCycleSix();
  await db().query(
    `INSERT INTO staff_action (account_id, kind, summary, href, acted_at) VALUES (?, ?, ?, ?, NOW())`,
    [accountId, kind.slice(0, 40), summary.slice(0, 255), href.slice(0, 255) || null],
  );
}

export async function platformSettings() {
  await ensureCycleSix();
  const [rows] = await db().query<RowDataPacket[]>(`SELECT name, value FROM platform_setting`);
  const settings: Record<string, string> = {};
  for (const row of rows) settings[String(row.name)] = String(row.value ?? "");
  return {
    commentsOpen: settings.comments_open !== "no",
    gifsAllowed: settings.gifs_allowed !== "no",
    uploadNote: settings.upload_note || "",
    moderationRule: settings.moderation_rule || "",
  };
}

export async function savePlatformSettings(input: {
  commentsOpen: boolean;
  gifsAllowed: boolean;
  uploadNote: string;
  moderationRule: string;
}) {
  await ensureCycleSix();
  const pairs: [string, string][] = [
    ["comments_open", input.commentsOpen ? "yes" : "no"],
    ["gifs_allowed", input.gifsAllowed ? "yes" : "no"],
    ["upload_note", input.uploadNote.slice(0, 255)],
    ["moderation_rule", input.moderationRule.slice(0, 255)],
  ];
  for (const [name, value] of pairs) {
    await db().query(`UPDATE platform_setting SET value = ? WHERE name = ?`, [value, name]);
  }
}

export async function listCategories() {
  await ensureCycleSix();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT category_id, name, kind, active FROM category ORDER BY kind, name`,
  );
  return rows;
}

export async function activePostCategories() {
  const rows = await listCategories();
  const names = rows
    .filter((row) => Number(row.active) && (row.kind === "genre" || row.kind === "tag"))
    .map((row) => String(row.name));
  return names.length ? names : postFilters.map((item) => item.label);
}

export async function feedFilterChoices() {
  const names = await activePostCategories();
  return [{ value: "recent", label: "Recent" }, ...names.map((name) => ({ value: name, label: name }))];
}

export function chosenFeedFilter(choices: { value: string }[], filter: string) {
  const found = choices.find((item) => item.value.toLowerCase() === filter.trim().toLowerCase());
  return found?.value || "recent";
}

const lockedMedia = new Set(["Writing", "Visual art", "Music"]);

export async function addCategory(name: string, kind: string) {
  await ensureCycleSix();
  const clean = name.trim();
  if (!clean || clean.length > 40) return { error: "name" as const };
  if (kind !== "genre") return { error: "kind" as const };
  if (lockedMedia.has(clean)) return { error: "locked" as const };
  const [existing] = await db().query<RowDataPacket[]>(
    `SELECT category_id FROM category WHERE name = ? AND kind = ? LIMIT 1`,
    [clean, kind],
  );
  if (existing[0]) return { error: "same" as const };
  await db().query(`INSERT INTO category (name, kind, active) VALUES (?, ?, 1)`, [clean, kind]);
  return { ok: true as const };
}

export async function updateCategory(id: number, name: string, active: boolean) {
  await ensureCycleSix();
  const clean = name.trim();
  if (!Number.isInteger(id) || !clean || clean.length > 80) return { error: "name" as const };
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT name, kind FROM category WHERE category_id = ? LIMIT 1`,
    [id],
  );
  const row = rows[0];
  if (!row) return { error: "missing" as const };
  if (lockedMedia.has(String(row.name)) && String(row.kind) === "media") {
    if (clean !== String(row.name) || !active) return { error: "locked" as const };
  }
  await db().query(`UPDATE category SET name = ?, active = ? WHERE category_id = ?`, [clean, active ? 1 : 0, id]);
  if (String(row.kind) === "genre" && clean !== String(row.name)) {
    await db().query(`UPDATE creative_work SET tone = ? WHERE tone = ?`, [clean, row.name]);
  }
  return { ok: true as const };
}

export async function removeCategory(id: number) {
  await ensureCycleSix();
  if (!Number.isInteger(id)) return { error: "missing" as const };
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT name, kind FROM category WHERE category_id = ? LIMIT 1`,
    [id],
  );
  const row = rows[0];
  if (!row) return { error: "missing" as const };
  if (lockedMedia.has(String(row.name)) && String(row.kind) === "media") return { error: "locked" as const };
  await db().query(`DELETE FROM category WHERE category_id = ?`, [id]);
  return { ok: true as const, name: String(row.name) };
}

export async function mergeCategories(firstId: number, secondId: number, name: string) {
  await ensureCycleSix();
  const clean = name.trim();
  if (!clean || clean.length > 40) return { error: "name" as const };
  if (lockedMedia.has(clean)) return { error: "locked" as const };
  if (!Number.isInteger(firstId) || !Number.isInteger(secondId) || firstId === secondId) return { error: "pair" as const };
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT category_id, name, kind, active FROM category WHERE category_id IN (?, ?)`,
    [firstId, secondId],
  );
  const first = rows.find((row) => Number(row.category_id) === firstId);
  const second = rows.find((row) => Number(row.category_id) === secondId);
  if (!first || !second || String(first.kind) !== String(second.kind)) return { error: "kind" as const };
  if (String(first.kind) === "media") return { error: "locked" as const };
  const [taken] = await db().query<RowDataPacket[]>(
    `SELECT category_id FROM category
     WHERE name = ? AND kind = ? AND category_id NOT IN (?, ?)
     LIMIT 1`,
    [clean, first.kind, firstId, secondId],
  );
  if (taken[0]) return { error: "same" as const };
  if (String(first.kind) === "genre") {
    await db().query(`UPDATE creative_work SET tone = ? WHERE tone IN (?, ?)`, [clean, first.name, second.name]);
  }
  await db().query(
    `UPDATE category SET name = ?, active = ? WHERE category_id = ?`,
    [clean, Number(first.active) || Number(second.active) ? 1 : 0, firstId],
  );
  await db().query(`DELETE FROM category WHERE category_id = ?`, [secondId]);
  return { ok: true as const, name: clean };
}

export async function decideReviewRequest(mentorId: number, requestId: number, status: "accepted" | "declined") {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT request_id, status FROM review_request WHERE request_id = ? AND mentor_id = ? LIMIT 1`,
    [requestId, mentorId],
  );
  const row = rows[0];
  if (!row) return { error: "missing" as const };
  if (String(row.status) !== "waiting") return { error: "same" as const };
  if (status === "declined") {
    const [notes] = await db().query<RowDataPacket[]>(
      `SELECT feedback_id FROM mentor_feedback WHERE request_id = ? LIMIT 1`,
      [requestId],
    );
    if (notes[0]) return { error: "used" as const };
  }
  await db().query(`UPDATE review_request SET status = ? WHERE request_id = ?`, [status, requestId]);
  return { ok: true as const };
}

export async function decideNomination(moderatorId: number, nominationId: number, status: "approved" | "declined") {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT nomination_id, work_id, status FROM nomination WHERE nomination_id = ? LIMIT 1`,
    [nominationId],
  );
  const row = rows[0];
  if (!row) return { error: "missing" as const };
  if (String(row.status) !== "pending") return { error: "same" as const };
  await db().query(
    `UPDATE nomination SET status = ?, moderator_id = ?, decided_at = NOW() WHERE nomination_id = ?`,
    [status, moderatorId, nominationId],
  );
  if (status === "approved") {
    await db().query(`UPDATE creative_work SET featured = 1 WHERE work_id = ?`, [row.work_id]);
  } else {
    const [approved] = await db().query<RowDataPacket[]>(
      `SELECT nomination_id FROM nomination WHERE work_id = ? AND status = 'approved' LIMIT 1`,
      [row.work_id],
    );
    if (!approved[0]) await db().query(`UPDATE creative_work SET featured = 0 WHERE work_id = ?`, [row.work_id]);
  }
  return { ok: true as const };
}

export async function ensureIssueEscalations() {
  await ensureCycleSix();
  await db().query(
    `CREATE TABLE IF NOT EXISTS issue_escalation (
       escalation_id INT NOT NULL AUTO_INCREMENT,
       moderator_id INT NOT NULL,
       kind ENUM('user', 'post', 'policy', 'technical') NOT NULL,
       subject_id INT NULL,
       title VARCHAR(160) NOT NULL,
       details TEXT NOT NULL,
       recorded_at DATETIME NOT NULL,
       PRIMARY KEY (escalation_id)
     )`,
  );
}

export async function ensureAccountCases() {
  await ensureCycleSix();
  await db().query(
    `CREATE TABLE IF NOT EXISTS account_case (
       case_id INT NOT NULL AUTO_INCREMENT,
       source ENUM('account', 'comment') NOT NULL,
       report_id INT NOT NULL,
       moderator_id INT NOT NULL,
       findings TEXT NOT NULL,
       action_taken VARCHAR(40) NOT NULL,
       status ENUM('open', 'in review', 'escalated', 'closed') NOT NULL,
       recorded_at DATETIME NOT NULL,
       PRIMARY KEY (case_id),
       UNIQUE KEY uq_account_case_report (source, report_id)
     )`,
  );
  const [source] = await db().query<RowDataPacket[]>(
    `SELECT COLUMN_TYPE AS kind
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'account_case' AND COLUMN_NAME = 'source'`,
  );
  if (!String(source[0]?.kind || "").includes("nomination")) {
    await db().query(
      `ALTER TABLE account_case
       MODIFY source ENUM('account', 'comment', 'nomination', 'opportunity') NOT NULL`,
    );
  }
}

export async function ensureExtraReports() {
  await ensureCycleSix();
  await db().query(
    `CREATE TABLE IF NOT EXISTS nomination_report (
       nomination_report_id INT NOT NULL AUTO_INCREMENT,
       nomination_id INT NOT NULL,
       reporter_id INT NOT NULL,
       reason VARCHAR(500) NOT NULL,
       reported_at DATETIME NOT NULL,
       PRIMARY KEY (nomination_report_id)
     )`,
  );
  await db().query(
    `CREATE TABLE IF NOT EXISTS opportunity_report (
       opportunity_report_id INT NOT NULL AUTO_INCREMENT,
       opportunity_id INT NOT NULL,
       reporter_id INT NOT NULL,
       reason VARCHAR(500) NOT NULL,
       reported_at DATETIME NOT NULL,
       PRIMARY KEY (opportunity_report_id)
     )`,
  );
}

export async function ensureBookmarkLabel() {
  await ensureCycleSix();
  if (!(await hasColumn("saved_work", "bookmark_label"))) {
    await db().query(`ALTER TABLE saved_work ADD COLUMN bookmark_label VARCHAR(80) NULL`);
  }
  if (!(await hasColumn("saved_work", "kept"))) {
    await db().query(`ALTER TABLE saved_work ADD COLUMN kept TINYINT NOT NULL DEFAULT 1`);
  }
}

export async function ensureShowcaseColumns() {
  if (!(await hasColumn("creative_work", "showcase_rank"))) {
    await db().query(`ALTER TABLE creative_work ADD COLUMN showcase_rank INT NOT NULL DEFAULT 0`);
  }
  if (!(await hasColumn("creative_work", "owner_removed"))) {
    await db().query(`ALTER TABLE creative_work ADD COLUMN owner_removed TINYINT NOT NULL DEFAULT 0`);
  }
}

async function showcaseOrder(creatorId: number) {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT work_id, media_type
     FROM creative_work
     WHERE creator_id = ? AND removed = 0 AND archived = 0 AND owner_removed = 0
     ORDER BY showcase_rank ASC, published_at DESC, work_id DESC`,
    [creatorId],
  );
  return rows.map((row) => ({ id: Number(row.work_id), media: String(row.media_type) }));
}

async function writeShowcaseOrder(ids: number[]) {
  for (let index = 0; index < ids.length; index += 1) {
    await db().query(`UPDATE creative_work SET showcase_rank = ? WHERE work_id = ?`, [index + 1, ids[index]]);
  }
}

export async function moveOwnPiece(creatorId: number, workId: number, direction: "earlier" | "later", media = "") {
  await ensureShowcaseColumns();
  const rows = await showcaseOrder(creatorId);
  const index = rows.findIndex((row) => row.id === workId);
  if (index < 0) return { error: "missing" as const };
  let next = direction === "earlier" ? index - 1 : index + 1;
  if (media) {
    next = -1;
    const step = direction === "earlier" ? -1 : 1;
    for (let rowIndex = index + step; rowIndex >= 0 && rowIndex < rows.length; rowIndex += step) {
      if (rows[rowIndex].media === media) {
        next = rowIndex;
        break;
      }
    }
  }
  if (next < 0 || next >= rows.length) return { ok: true as const };
  const ordered = rows.map((row) => row.id);
  const [picked] = ordered.splice(index, 1);
  ordered.splice(next, 0, picked);
  await writeShowcaseOrder(ordered);
  return { ok: true as const };
}

export async function setOwnPiece(input: {
  creatorId: number;
  workId: number;
  featured?: boolean;
  archived?: boolean;
  ownerRemoved?: boolean;
  title?: string;
  description?: string;
  link?: string;
  tone?: string;
}) {
  await ensureCycleSix();
  await ensureShowcaseColumns();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT work_id, removed FROM creative_work WHERE work_id = ? AND creator_id = ? LIMIT 1`,
    [input.workId, input.creatorId],
  );
  const row = rows[0];
  if (!row) return { error: "missing" as const };
  if (Number(row.removed) && (input.archived === false || input.ownerRemoved === false)) return { error: "removed" as const };
  if (input.title !== undefined) {
    const title = input.title.trim();
    if (!title || title.length > 160) return { error: "title" as const };
    const tone = input.tone === undefined ? null : input.tone;
    await db().query(
      `UPDATE creative_work SET title = ?, description = ?, soundcloud_url = ?, tone = IF(? IS NULL, tone, ?) WHERE work_id = ?`,
      [title, (input.description || "").slice(0, 8000), input.link?.trim() || null, tone, tone, input.workId],
    );
  }
  if (input.featured === true) {
    const [mins] = await db().query<RowDataPacket[]>(
      `SELECT COALESCE(MIN(showcase_rank), 1) AS n FROM creative_work WHERE creator_id = ?`,
      [input.creatorId],
    );
    await db().query(
      `UPDATE creative_work SET featured = 1, showcase_rank = ? WHERE work_id = ?`,
      [Number(mins[0]?.n) - 1, input.workId],
    );
  } else if (input.featured === false) {
    await db().query(`UPDATE creative_work SET featured = 0 WHERE work_id = ?`, [input.workId]);
  }
  if (input.ownerRemoved === true) {
    await db().query(`UPDATE creative_work SET owner_removed = 1, archived = 1 WHERE work_id = ?`, [input.workId]);
  } else if (input.archived === true) {
    await db().query(`UPDATE creative_work SET archived = 1, owner_removed = 0 WHERE work_id = ?`, [input.workId]);
  } else if (input.archived === false) {
    await db().query(`UPDATE creative_work SET archived = 0, owner_removed = 0 WHERE work_id = ?`, [input.workId]);
  }
  return { ok: true as const };
}

export async function setPostVisibility(workId: number, action: "show" | "hide" | "remove") {
  await ensureCycleSix();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT work_id, title FROM creative_work WHERE work_id = ? LIMIT 1`,
    [workId],
  );
  if (!rows[0]) return { error: "missing" as const };
  if (action === "show") {
    await db().query(`UPDATE creative_work SET archived = 0, removed = 0 WHERE work_id = ?`, [workId]);
  } else if (action === "hide") {
    await db().query(`UPDATE creative_work SET archived = 1, removed = 0 WHERE work_id = ?`, [workId]);
  } else {
    await db().query(`UPDATE creative_work SET archived = 1, removed = 1 WHERE work_id = ?`, [workId]);
  }
  return { ok: true as const, title: String(rows[0].title) };
}

export async function listManagedWorks() {
  await ensureCycleSix();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT w.work_id, w.creator_id, w.title, w.media_type, w.featured, w.archived, w.removed,
            a.name AS creator_name, IFNULL(a.avatar_url, '') AS avatar_url
     FROM creative_work AS w
     JOIN account AS a ON a.account_id = w.creator_id
     ORDER BY w.published_at DESC`,
  );
  return rows;
}

export async function searchPlatformContent(query: string) {
  const term = query.trim().slice(0, 80);
  const like = `%${term.replace(/[%_\\]/g, "")}%`;
  await ensureCycleSix();
  const [comments] = await db().query<RowDataPacket[]>(
    `SELECT c.comment_id, c.work_id, c.body, a.name AS author_name, w.title
     FROM comment AS c
     JOIN account AS a ON a.account_id = c.author_id
     JOIN creative_work AS w ON w.work_id = c.work_id
     WHERE c.body LIKE ? OR a.name LIKE ? OR w.title LIKE ?
     ORDER BY c.comment_id DESC
     LIMIT 12`,
    [like, like, like],
  );
  const [gifs] = await db().query<RowDataPacket[]>(
    `SELECT c.comment_id, c.work_id, c.body, a.name AS author_name, w.title
     FROM comment AS c
     JOIN account AS a ON a.account_id = c.author_id
     JOIN creative_work AS w ON w.work_id = c.work_id
     WHERE c.gif_url IS NOT NULL AND c.gif_url <> ''
       AND (c.body LIKE ? OR a.name LIKE ? OR w.title LIKE ? OR c.gif_url LIKE ?)
     ORDER BY c.comment_id DESC
     LIMIT 12`,
    [like, like, like, like],
  );
  const [profiles] = await db().query<RowDataPacket[]>(
    `SELECT account_id, name, role, status
     FROM account
     WHERE name LIKE ? OR email LIKE ?
     ORDER BY name
     LIMIT 12`,
    [like, like],
  );
  const [opportunities] = await db().query<RowDataPacket[]>(
    `SELECT o.opportunity_id, o.title, o.status, a.name AS scout_name
     FROM opportunity AS o
     JOIN account AS a ON a.account_id = o.scout_id
     WHERE o.title LIKE ? OR a.name LIKE ? OR IFNULL(o.description, '') LIKE ?
     ORDER BY o.opportunity_id DESC
     LIMIT 12`,
    [like, like, like],
  );
  return { comments, gifs, profiles, opportunities };
}

export async function contentSearchSuggestions() {
  await ensureCycleSix();
  const [posts] = await db().query<RowDataPacket[]>(
    `SELECT title FROM creative_work ORDER BY published_at DESC LIMIT 40`,
  );
  const [people] = await db().query<RowDataPacket[]>(
    `SELECT name FROM account ORDER BY name LIMIT 40`,
  );
  const [opportunities] = await db().query<RowDataPacket[]>(
    `SELECT title FROM opportunity ORDER BY opportunity_id DESC LIMIT 20`,
  );
  const [comments] = await db().query<RowDataPacket[]>(
    `SELECT LEFT(body, 80) AS body FROM comment WHERE body <> '' ORDER BY comment_id DESC LIMIT 30`,
  );
  return [
    ...posts.map((row) => ({ value: String(row.title), label: String(row.title), hint: "Post" })),
    ...people.map((row) => ({ value: String(row.name), label: String(row.name), hint: "Profile" })),
    ...opportunities.map((row) => ({ value: String(row.title), label: String(row.title), hint: "Opportunity" })),
    ...comments.map((row) => ({ value: String(row.body), label: String(row.body), hint: "Comment" })),
  ];
}

export async function followCreator(followerId: number, creatorId: number, follow: boolean) {
  if (followerId === creatorId) return { error: "self" as const };
  const [people] = await db().query<RowDataPacket[]>(
    `SELECT account_id, role FROM account WHERE account_id = ? AND status = 'active' LIMIT 1`,
    [creatorId],
  );
  if (!people[0]) return { error: "missing" as const };
  if (follow) {
    await db().query(
      `INSERT IGNORE INTO follow (follower_id, creator_id) VALUES (?, ?)`,
      [followerId, creatorId],
    );
  } else {
    await db().query(`DELETE FROM follow WHERE follower_id = ? AND creator_id = ?`, [followerId, creatorId]);
  }
  return { ok: true as const };
}

export async function followState(accountId: number, creatorId: number) {
  const [counts] = await db().query<RowDataPacket[]>(
    `SELECT
       (SELECT COUNT(*) FROM follow WHERE creator_id = ?) AS followers,
       (SELECT COUNT(*) FROM follow WHERE follower_id = ?) AS following,
       (SELECT COUNT(*) FROM follow WHERE follower_id = ? AND creator_id = ?) AS mine`,
    [creatorId, creatorId, accountId, creatorId],
  );
  const row = counts[0] || {};
  return {
    followers: Number(row.followers || 0),
    following: Number(row.following || 0),
    followingThis: Number(row.mine || 0) > 0,
  };
}

export async function listFollowPeople(creatorId: number, side: "followers" | "following") {
  const [rows] = await db().query<RowDataPacket[]>(
    side === "followers"
      ? `SELECT a.account_id, a.name, a.role FROM follow AS f JOIN account AS a ON a.account_id = f.follower_id WHERE f.creator_id = ? ORDER BY a.name`
      : `SELECT a.account_id, a.name, a.role FROM follow AS f JOIN account AS a ON a.account_id = f.creator_id WHERE f.follower_id = ? ORDER BY a.name`,
    [creatorId],
  );
  return rows.map((row) => ({ id: Number(row.account_id), name: String(row.name), role: String(row.role) }));
}

export async function creatorIsSaved(accountId: number, creatorId: number) {
  await ensureCycleSix();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT save_id FROM saved_creator WHERE account_id = ? AND creator_id = ? LIMIT 1`,
    [accountId, creatorId],
  );
  return Boolean(rows[0]);
}

export async function listSavedCreators(accountId: number) {
  await ensureCycleSix();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT a.account_id, a.name, IFNULL(a.discipline, '') AS discipline, IFNULL(a.interests, '') AS interests
     FROM saved_creator AS s
     JOIN account AS a ON a.account_id = s.creator_id
     WHERE s.account_id = ? AND a.role = 'Creator' AND a.status = 'active'
     ORDER BY s.saved_at DESC`,
    [accountId],
  );
  return rows.map((row) => ({
    id: Number(row.account_id),
    name: String(row.name),
    discipline: String(row.discipline || ""),
    interests: String(row.interests || ""),
  }));
}

export async function replyToFeedback(creatorId: number, feedbackId: number, text: string) {
  const reply = text.trim();
  if (!reply) return { error: "empty" as const };
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT f.feedback_id
     FROM mentor_feedback AS f
     JOIN creative_work AS w ON w.work_id = f.work_id
     WHERE f.feedback_id = ? AND w.creator_id = ?
     LIMIT 1`,
    [feedbackId, creatorId],
  );
  if (!rows[0]) return { error: "missing" as const };
  const [existing] = await db().query<RowDataPacket[]>(
    `SELECT reply_id FROM feedback_reply WHERE feedback_id = ? LIMIT 1`,
    [feedbackId],
  );
  if (existing[0]) return { error: "same" as const };
  await db().query(
    `INSERT INTO feedback_reply (feedback_id, reply_text, replied_at) VALUES (?, ?, NOW())`,
    [feedbackId, reply.slice(0, 4000)],
  );
  return { ok: true as const };
}

export async function inviteToOpportunity(scoutId: number, opportunityId: number, creatorId: number) {
  await ensureCycleSix();
  const [opportunities] = await db().query<RowDataPacket[]>(
    `SELECT opportunity_id, status FROM opportunity WHERE opportunity_id = ? AND scout_id = ? LIMIT 1`,
    [opportunityId, scoutId],
  );
  if (!opportunities[0]) return { error: "missing" as const };
  if (String(opportunities[0].status) === "closed") return { error: "closed" as const };
  const [creators] = await db().query<RowDataPacket[]>(
    `SELECT account_id FROM account WHERE account_id = ? AND role = 'Creator' AND status = 'active' LIMIT 1`,
    [creatorId],
  );
  if (!creators[0]) return { error: "creator" as const };
  try {
    await db().query(
      `INSERT INTO invitation (opportunity_id, creator_id, status, invited_at) VALUES (?, ?, 'sent', NOW())`,
      [opportunityId, creatorId],
    );
  } catch {
    return { error: "same" as const };
  }
  return { ok: true as const };
}

export async function respondToInvitation(creatorId: number, invitationId: number, status: "accepted" | "declined") {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT invitation_id, status FROM invitation WHERE invitation_id = ? AND creator_id = ? LIMIT 1`,
    [invitationId, creatorId],
  );
  if (!rows[0]) return { error: "missing" as const };
  if (String(rows[0].status) !== "sent") return { error: "same" as const };
  await db().query(`UPDATE invitation SET status = ? WHERE invitation_id = ?`, [status, invitationId]);
  return { ok: true as const };
}

export async function updateOpportunity(input: {
  scoutId: number;
  opportunityId: number;
  title: string;
  startsOn: string;
  endsOn: string;
  description: string;
  status: "open" | "closed" | "keep";
}) {
  await ensureCycleSix();
  const title = input.title.trim();
  if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(input.startsOn)) return { error: "required" as const };
  if (input.endsOn && input.endsOn < input.startsOn) return { error: "range" as const };
  const [rows] = await db().query<ResultSetHeader>(
    `UPDATE opportunity
     SET title = ?, starts_on = ?, ends_on = ?, description = ?, status = COALESCE(?, status)
     WHERE opportunity_id = ? AND scout_id = ?`,
    [
      title.slice(0, 160),
      input.startsOn,
      input.endsOn || null,
      input.description.trim().slice(0, 4000) || null,
      input.status === "keep" ? null : input.status,
      input.opportunityId,
      input.scoutId,
    ],
  );
  if (!rows.affectedRows) return { error: "missing" as const };
  return { ok: true as const };
}

export async function setOpportunityStanding(opportunityId: number, status: "open" | "closed") {
  await ensureCycleSix();
  if (!Number.isInteger(opportunityId)) return { error: "missing" as const };
  const [rows] = await db().query<ResultSetHeader>(
    `UPDATE opportunity SET status = ? WHERE opportunity_id = ?`,
    [status, opportunityId],
  );
  if (!rows.affectedRows) return { error: "missing" as const };
  return { ok: true as const };
}

const staffRoles = new Set(["Administrator", "Moderator"]);
const communityRoles = new Set(["Creator", "Mentor", "Talent Scout"]);

export async function messageLimit(senderId: number, recipientId: number) {
  if (senderId === recipientId) return "self" as const;
  await ensureCycleSix();
  const [people] = await db().query<RowDataPacket[]>(
    `SELECT account_id, role, status FROM account WHERE account_id IN (?, ?)`,
    [senderId, recipientId],
  );
  const sender = people.find((row) => Number(row.account_id) === senderId);
  const recipient = people.find((row) => Number(row.account_id) === recipientId);
  if (!sender || !recipient || String(sender.status) !== "active" || String(recipient.status) !== "active") return "closed" as const;
  const from = String(sender.role);
  const to = String(recipient.role);
  if (communityRoles.has(from) && communityRoles.has(to)) return "ok" as const;
  if (staffRoles.has(from) && staffRoles.has(to)) return "ok" as const;
  if (staffRoles.has(from) && communityRoles.has(to)) return "ok" as const;
  if (communityRoles.has(from) && staffRoles.has(to)) {
    const [earlier] = await db().query<RowDataPacket[]>(
      `SELECT message_id FROM direct_message WHERE sender_id = ? AND recipient_id = ? LIMIT 1`,
      [recipientId, senderId],
    );
    return earlier[0] ? "ok" as const : "first" as const;
  }
  return "pair" as const;
}

export async function canMessage(senderId: number, recipientId: number) {
  return (await messageLimit(senderId, recipientId)) === "ok";
}

export async function sendDirectMessage(senderId: number, recipientId: number, body: string) {
  await ensureCycleSix();
  const text = body.trim();
  if (!text) return { error: "empty" as const };
  const limit = await messageLimit(senderId, recipientId);
  if (limit !== "ok") return { error: limit };
  await db().query(
    `INSERT INTO direct_message (sender_id, recipient_id, body, sent_at) VALUES (?, ?, ?, NOW())`,
    [senderId, recipientId, text.slice(0, 4000)],
  );
  const [roles] = await db().query<RowDataPacket[]>(
    `SELECT account_id, role FROM account WHERE account_id IN (?, ?)`,
    [senderId, recipientId],
  );
  const sender = roles.find((row) => Number(row.account_id) === senderId);
  const recipient = roles.find((row) => Number(row.account_id) === recipientId);
  if (sender && recipient && String(sender.role) === "Talent Scout" && String(recipient.role) === "Creator") {
    await db().query(
      `INSERT INTO scout_message (scout_id, creator_id, body, sent_at) VALUES (?, ?, ?, NOW())`,
      [senderId, recipientId, text.slice(0, 4000)],
    );
  }
  return { ok: true as const };
}

export async function listThreads(accountId: number, q = "") {
  await ensureCycleSix();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT other.account_id, other.name, other.role,
            DATE_FORMAT(MAX(m.sent_at), '%Y-%m-%d %H:%i') AS sent_at
     FROM direct_message AS m
     JOIN account AS other ON other.account_id = IF(m.sender_id = ?, m.recipient_id, m.sender_id)
     WHERE m.sender_id = ? OR m.recipient_id = ?
     GROUP BY other.account_id, other.name, other.role
     HAVING (? = '' OR other.name LIKE ?)
     ORDER BY MAX(m.sent_at) DESC`,
    [accountId, accountId, accountId, q, `%${q.replace(/[%_]/g, "")}%`],
  );
  return rows;
}

export async function listThread(accountId: number, otherId: number) {
  await ensureCycleSix();
  const [people] = await db().query<RowDataPacket[]>(
    `SELECT account_id, name, role FROM account WHERE account_id = ? LIMIT 1`,
    [otherId],
  );
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT message_id, sender_id, body, DATE_FORMAT(sent_at, '%Y-%m-%d %H:%i') AS sent_at
     FROM direct_message
     WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)
     ORDER BY message_id`,
    [accountId, otherId, otherId, accountId],
  );
  return { person: people[0] || null, messages: rows, limit: await messageLimit(accountId, otherId) };
}

export type NoticeItem = {
  id: string;
  tab: string;
  kind: string;
  title: string;
  detail: string;
  href: string;
  meta: string;
  when: string;
};

export function noticeTabs(role: string) {
  const warnings = { id: "warnings", label: "Warnings" };
  if (role === "Creator") {
    return [
      { id: "comments", label: "Comments" },
      { id: "feedback", label: "Feedback" },
      { id: "invitations", label: "Invitations" },
      { id: "posts", label: "Posts" },
      { id: "messages", label: "Messages" },
      warnings,
    ];
  }
  if (role === "Mentor") {
    return [
      { id: "requests", label: "Requests" },
      { id: "replies", label: "Replies" },
      { id: "nominations", label: "Nominations" },
      { id: "messages", label: "Messages" },
      warnings,
    ];
  }
  if (role === "Talent Scout") {
    return [
      { id: "invitations", label: "Invitations" },
      { id: "messages", label: "Messages" },
      warnings,
    ];
  }
  if (role === "Moderator") {
    return [
      { id: "posts", label: "Posts" },
      { id: "comments", label: "Comments" },
      { id: "accounts", label: "Accounts" },
      { id: "nominations", label: "Nominations" },
      warnings,
    ];
  }
  if (role === "Administrator") {
    return [
      { id: "posts", label: "Posts" },
      { id: "comments", label: "Comments" },
      { id: "accounts", label: "Accounts" },
      warnings,
    ];
  }
  return [{ id: "messages", label: "Messages" }, warnings];
}

function pieceHref(workId: number, channel = "") {
  return `/creator/desk/${workId}${channel === "feedbacks" ? "?talk=feedbacks" : ""}`;
}

export async function listNotices(accountId: number, role: string) {
  await ensureCycleSix();
  const notices: NoticeItem[] = [];
  const tabs = new Set(noticeTabs(role).map((item) => item.id));

  if (tabs.has("messages")) {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT a.account_id, a.name, DATE_FORMAT(MAX(m.sent_at), '%Y-%m-%d %H:%i') AS sent_at
       FROM direct_message AS m
       JOIN account AS a ON a.account_id = m.sender_id
       WHERE m.recipient_id = ?
       GROUP BY a.account_id, a.name
       ORDER BY MAX(m.sent_at) DESC
       LIMIT 20`,
      [accountId],
    );
    for (const row of rows) {
      notices.push({
        id: `message-${row.account_id}`,
        tab: "messages",
        kind: "Message",
        title: String(row.name),
        detail: "You have a private message.",
        href: `/messages?with=${row.account_id}`,
        meta: "Open the conversation",
        when: String(row.sent_at),
      });
    }
  }

  if (role === "Creator") {
    const [comments] = await db().query<RowDataPacket[]>(
      `SELECT c.comment_id, w.work_id, w.title, a.name AS author_name,
              DATE_FORMAT(c.created_at, '%Y-%m-%d %H:%i') AS created_at
       FROM comment AS c
       JOIN creative_work AS w ON w.work_id = c.work_id
       JOIN account AS a ON a.account_id = c.author_id
       WHERE w.creator_id = ? AND c.author_id <> ?
         AND (c.channel IS NULL OR c.channel = 'comments')
       ORDER BY c.created_at DESC LIMIT 20`,
      [accountId, accountId],
    );
    for (const row of comments) {
      notices.push({
        id: `comment-${row.comment_id}`,
        tab: "comments",
        kind: "Comment",
        title: String(row.title),
        detail: `${row.author_name} commented on your piece.`,
        href: pieceHref(Number(row.work_id)),
        meta: "Open the piece",
        when: String(row.created_at),
      });
    }
    const [feedback] = await db().query<RowDataPacket[]>(
      `SELECT f.feedback_id, w.work_id, w.title, a.name AS mentor_name,
              DATE_FORMAT(f.written_at, '%Y-%m-%d %H:%i') AS written_at
       FROM mentor_feedback AS f
       JOIN creative_work AS w ON w.work_id = f.work_id
       JOIN account AS a ON a.account_id = f.mentor_id
       WHERE w.creator_id = ?
       ORDER BY f.written_at DESC LIMIT 20`,
      [accountId],
    );
    for (const row of feedback) {
      notices.push({
        id: `feedback-${row.feedback_id}`,
        tab: "feedback",
        kind: "Feedback",
        title: String(row.title),
        detail: `${row.mentor_name} left feedback.`,
        href: pieceHref(Number(row.work_id), "feedbacks"),
        meta: "Open the feedback",
        when: String(row.written_at),
      });
    }
    const [invites] = await db().query<RowDataPacket[]>(
      `SELECT i.invitation_id, i.status, o.opportunity_id, o.title, a.name AS scout_name,
              DATE_FORMAT(i.invited_at, '%Y-%m-%d %H:%i') AS invited_at
       FROM invitation AS i
       JOIN opportunity AS o ON o.opportunity_id = i.opportunity_id
       JOIN account AS a ON a.account_id = o.scout_id
       WHERE i.creator_id = ?
       ORDER BY i.invited_at DESC LIMIT 20`,
      [accountId],
    );
    for (const row of invites) {
      notices.push({
        id: `invite-${row.invitation_id}`,
        tab: "invitations",
        kind: String(row.status),
        title: String(row.title),
        detail: `${row.scout_name} invited you.`,
        href: `/opportunities/${row.opportunity_id}`,
        meta: "Open the opportunity",
        when: String(row.invited_at),
      });
    }
    const [posts] = await db().query<RowDataPacket[]>(
      `SELECT mc.case_id, w.work_id, w.title, mc.action_taken,
              DATE_FORMAT(mc.recorded_at, '%Y-%m-%d %H:%i') AS recorded_at
       FROM moderation_case AS mc
       JOIN work_report AS wr ON wr.report_id = mc.report_id
       JOIN creative_work AS w ON w.work_id = wr.work_id
       WHERE w.creator_id = ?
       ORDER BY mc.recorded_at DESC LIMIT 20`,
      [accountId],
    );
    for (const row of posts) {
      notices.push({
        id: `case-${row.case_id}`,
        tab: "posts",
        kind: String(row.action_taken),
        title: String(row.title),
        detail: "A moderator decided a report on this piece.",
        href: pieceHref(Number(row.work_id)),
        meta: "Open the piece",
        when: String(row.recorded_at),
      });
    }
  }

  if (role === "Mentor") {
    const [requests] = await db().query<RowDataPacket[]>(
      `SELECT r.request_id, r.status, r.work_id, w.title, a.name AS creator_name,
              DATE_FORMAT(r.requested_at, '%Y-%m-%d %H:%i') AS requested_at
       FROM review_request AS r
       JOIN creative_work AS w ON w.work_id = r.work_id
       JOIN account AS a ON a.account_id = r.creator_id
       WHERE r.mentor_id = ?
       ORDER BY r.requested_at DESC LIMIT 20`,
      [accountId],
    );
    for (const row of requests) {
      const waiting = String(row.status) === "waiting";
      notices.push({
        id: `request-${row.request_id}`,
        tab: "requests",
        kind: String(row.status),
        title: String(row.title),
        detail: waiting
          ? `${row.creator_name} asked you to review this piece.`
          : `${row.creator_name} · you ${row.status} this request.`,
        href: waiting ? "/mentor/requests" : pieceHref(Number(row.work_id), "feedbacks"),
        meta: waiting ? "Open review requests" : "Open the piece",
        when: String(row.requested_at),
      });
    }
    const [replies] = await db().query<RowDataPacket[]>(
      `SELECT r.reply_id, w.work_id, w.title, a.name AS creator_name,
              DATE_FORMAT(r.replied_at, '%Y-%m-%d %H:%i') AS replied_at
       FROM feedback_reply AS r
       JOIN mentor_feedback AS f ON f.feedback_id = r.feedback_id
       JOIN creative_work AS w ON w.work_id = f.work_id
       JOIN account AS a ON a.account_id = w.creator_id
       WHERE f.mentor_id = ?
       ORDER BY r.replied_at DESC LIMIT 20`,
      [accountId],
    );
    for (const row of replies) {
      notices.push({
        id: `reply-${row.reply_id}`,
        tab: "replies",
        kind: "Reply",
        title: String(row.title),
        detail: `${row.creator_name} replied to your feedback.`,
        href: pieceHref(Number(row.work_id), "feedbacks"),
        meta: "Open the feedback",
        when: String(row.replied_at),
      });
    }
    const [nominations] = await db().query<RowDataPacket[]>(
      `SELECT n.nomination_id, n.status, w.work_id, w.title,
              DATE_FORMAT(IFNULL(n.decided_at, n.nominated_at), '%Y-%m-%d %H:%i') AS decided_at
       FROM nomination AS n
       JOIN creative_work AS w ON w.work_id = n.work_id
       WHERE n.mentor_id = ? AND n.status IN ('approved', 'declined')
       ORDER BY IFNULL(n.decided_at, n.nominated_at) DESC LIMIT 20`,
      [accountId],
    );
    for (const row of nominations) {
      notices.push({
        id: `nomination-${row.nomination_id}`,
        tab: "nominations",
        kind: String(row.status),
        title: String(row.title),
        detail: `Your nomination was ${row.status}.`,
        href: pieceHref(Number(row.work_id)),
        meta: "Open the piece",
        when: String(row.decided_at),
      });
    }
  }

  if (role === "Talent Scout") {
    const [invites] = await db().query<RowDataPacket[]>(
      `SELECT i.invitation_id, i.status, o.opportunity_id, o.title, a.name AS creator_name,
              DATE_FORMAT(i.invited_at, '%Y-%m-%d %H:%i') AS invited_at
       FROM invitation AS i
       JOIN opportunity AS o ON o.opportunity_id = i.opportunity_id
       JOIN account AS a ON a.account_id = i.creator_id
       WHERE o.scout_id = ?
       ORDER BY i.invited_at DESC LIMIT 20`,
      [accountId],
    );
    for (const row of invites) {
      const status = String(row.status);
      notices.push({
        id: `invite-${row.invitation_id}`,
        tab: "invitations",
        kind: status,
        title: String(row.title),
        detail: status === "sent" ? `Waiting on ${row.creator_name}.` : `${row.creator_name} ${status} the invitation.`,
        href: `/opportunities/${row.opportunity_id}`,
        meta: "Open the opportunity",
        when: String(row.invited_at),
      });
    }
  }

  if (role === "Moderator" || role === "Administrator") {
    await db().query(
      `CREATE TABLE IF NOT EXISTS comment_report (
         comment_report_id INT NOT NULL AUTO_INCREMENT,
         comment_id INT NOT NULL,
         reporter_id INT NOT NULL,
         reason VARCHAR(500) NOT NULL,
         reported_at DATETIME NOT NULL,
         PRIMARY KEY (comment_report_id)
       )`,
    );
    const staff = role === "Administrator";
    const [posts] = await db().query<RowDataPacket[]>(
      `SELECT wr.report_id, w.work_id, w.title, wr.reporter_name,
              DATE_FORMAT(wr.reported_at, '%Y-%m-%d %H:%i') AS reported_at
       FROM work_report AS wr
       JOIN creative_work AS w ON w.work_id = wr.work_id
       ORDER BY wr.reported_at DESC LIMIT 20`,
    );
    for (const row of posts) {
      notices.push({
        id: `report-${row.report_id}`,
        tab: "posts",
        kind: "Post",
        title: String(row.title),
        detail: `${row.reporter_name} reported this piece.`,
        href: staff ? `/administrator/activity?work=${row.work_id}` : pieceHref(Number(row.work_id)),
        meta: staff ? "Open the report" : "Open the piece",
        when: String(row.reported_at),
      });
    }
    const [comments] = await db().query<RowDataPacket[]>(
      `SELECT r.comment_report_id, r.comment_id, c.work_id, c.channel, w.title, a.name AS reporter_name,
              DATE_FORMAT(r.reported_at, '%Y-%m-%d %H:%i') AS reported_at
       FROM comment_report AS r
       JOIN comment AS c ON c.comment_id = r.comment_id
       JOIN creative_work AS w ON w.work_id = c.work_id
       JOIN account AS a ON a.account_id = r.reporter_id
       ORDER BY r.reported_at DESC LIMIT 20`,
    );
    for (const row of comments) {
      notices.push({
        id: `comment-report-${row.comment_report_id}`,
        tab: "comments",
        kind: "Comment",
        title: String(row.title),
        detail: `${row.reporter_name} reported a comment.`,
        href: staff
          ? `/administrator/activity?comment=${row.comment_id}`
          : pieceHref(Number(row.work_id), String(row.channel || "")),
        meta: staff ? "Open the report" : "Open the piece",
        when: String(row.reported_at),
      });
    }
    const [accounts] = await db().query<RowDataPacket[]>(
      `SELECT u.user_report_id, u.account_id, a.name,
              DATE_FORMAT(u.reported_at, '%Y-%m-%d %H:%i') AS reported_at
       FROM user_report AS u
       JOIN account AS a ON a.account_id = u.account_id
       ORDER BY u.reported_at DESC LIMIT 20`,
    );
    for (const row of accounts) {
      notices.push({
        id: `account-report-${row.user_report_id}`,
        tab: "accounts",
        kind: "Account",
        title: String(row.name),
        detail: "This profile was reported.",
        href: staff
          ? `/administrator/accounts?q=${encodeURIComponent(String(row.name))}`
          : `/moderator/users?account=${row.account_id}`,
        meta: staff ? "Open accounts" : "Open the report",
        when: String(row.reported_at),
      });
    }
  }

  if (role === "Moderator") {
    const [nominations] = await db().query<RowDataPacket[]>(
      `SELECT n.nomination_id, w.title, a.name AS mentor_name,
              DATE_FORMAT(n.nominated_at, '%Y-%m-%d %H:%i') AS nominated_at
       FROM nomination AS n
       JOIN creative_work AS w ON w.work_id = n.work_id
       JOIN account AS a ON a.account_id = n.mentor_id
       WHERE n.status = 'pending'
       ORDER BY n.nominated_at DESC LIMIT 20`,
    );
    for (const row of nominations) {
      notices.push({
        id: `nomination-${row.nomination_id}`,
        tab: "nominations",
        kind: "Pending",
        title: String(row.title),
        detail: `${row.mentor_name} nominated this piece.`,
        href: "/moderator/nominations",
        meta: "Open nominations",
        when: String(row.nominated_at),
      });
    }
  }

  if (tabs.has("warnings")) {
    for (const row of await listOpenWarnings(accountId)) {
      notices.push({
        id: `warning-${row.id}`,
        tab: "warnings",
        kind: "Warning",
        title: `From ${row.staff}`,
        detail: row.note || "You have a warning on your account.",
        href: `/profile/${row.staffId}`,
        meta: "Open their profile",
        when: row.when,
      });
    }
  }

  return notices.sort((a, b) => (a.when < b.when ? 1 : a.when > b.when ? -1 : 0));
}

export async function listOpenWarnings(accountId: number) {
  await ensureCycleSix();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT ar.restriction_id,
            COALESCE(NULLIF(TRIM(ar.note), ''), ur.reason) AS note,
            s.account_id AS staff_id, s.name AS staff_name,
            DATE_FORMAT(ar.recorded_at, '%Y-%m-%d %H:%i') AS recorded_at
     FROM account_restriction AS ar
     JOIN user_report AS ur ON ur.user_report_id = ar.user_report_id
     JOIN account AS s ON s.account_id = ar.moderator_id
     WHERE ur.account_id = ? AND ar.action_type = 'warn' AND ar.lifted_at IS NULL
     ORDER BY ar.recorded_at DESC`,
    [accountId],
  );
  return rows.map((row) => ({
    id: Number(row.restriction_id),
    note: String(row.note || "").trim(),
    staff: String(row.staff_name),
    staffId: Number(row.staff_id),
    when: String(row.recorded_at),
  }));
}

export async function listOpenInvitations(creatorId: number) {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT i.invitation_id, i.status, o.title, a.name AS scout_name,
            DATE_FORMAT(i.invited_at, '%Y-%m-%d') AS invited_at
     FROM invitation AS i
     JOIN opportunity AS o ON o.opportunity_id = i.opportunity_id
     JOIN account AS a ON a.account_id = o.scout_id
     WHERE i.creator_id = ?
     ORDER BY i.invited_at DESC`,
    [creatorId],
  );
  return rows;
}

export type ReportChoice = {
  id: string;
  label: string;
  hint: string;
  match: string;
};

export async function reportedChoices() {
  await ensureCycleSix();
  await ensureExtraReports();
  const [accounts] = await db().query<RowDataPacket[]>(
    `SELECT a.account_id, a.name, a.email, a.role, COUNT(*) AS n
     FROM user_report AS u
     JOIN account AS a ON a.account_id = u.account_id
     GROUP BY a.account_id, a.name, a.email, a.role
     ORDER BY a.name`,
  );
  const [posts] = await db().query<RowDataPacket[]>(
    `SELECT w.work_id, w.title, a.name AS creator_name, COUNT(*) AS n
     FROM work_report AS wr
     JOIN creative_work AS w ON w.work_id = wr.work_id
     JOIN account AS a ON a.account_id = w.creator_id
     GROUP BY w.work_id, w.title, a.name
     ORDER BY w.title`,
  );
  return {
    accounts: accounts.map((row) => ({
      id: String(row.account_id),
      label: String(row.name),
      hint: `${row.n} report${Number(row.n) === 1 ? "" : "s"}`,
      match: String(row.email || ""),
    })),
    posts: posts.map((row) => ({
      id: String(row.work_id),
      label: String(row.title),
      hint: String(row.creator_name),
      match: String(row.creator_name),
    })),
  };
}

export async function generateAnalytics(input: {
  administratorId: number;
  reportType: "accounts" | "creative posts";
  subjectId: number;
  dateFrom: string;
  dateTo: string;
}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dateFrom) || !/^\d{4}-\d{2}-\d{2}$/.test(input.dateTo)) {
    return { error: "date" as const };
  }
  if (input.dateTo < input.dateFrom) return { error: "range" as const };
  if (!Number.isInteger(input.subjectId)) return { error: "subject" as const };
  await ensureCycleSix();
  const lines = [`Xpression ${input.reportType}`, `From ${input.dateFrom} to ${input.dateTo}`, ""];
  if (input.reportType === "accounts") {
    const [people] = await db().query<RowDataPacket[]>(
      `SELECT name, email, role FROM account WHERE account_id = ? LIMIT 1`,
      [input.subjectId],
    );
    if (!people[0]) return { error: "subject" as const };
    const [reports] = await db().query<RowDataPacket[]>(
      `SELECT reason, DATE_FORMAT(reported_at, '%Y-%m-%d') AS reported_at
       FROM user_report
       WHERE account_id = ?
         AND reported_at >= ? AND reported_at < DATE_ADD(?, INTERVAL 1 DAY)
       ORDER BY reported_at`,
      [input.subjectId, input.dateFrom, input.dateTo],
    );
    lines.push(
      `${people[0].name} · ${people[0].role}`,
      String(people[0].email),
      "",
      "Reports",
      ...(reports.length ? reports.map((row) => `${row.reported_at}: ${row.reason}`) : ["None in this range."]),
    );
  } else if (input.reportType === "creative posts") {
    const [works] = await db().query<RowDataPacket[]>(
      `SELECT w.title, a.name AS creator_name
       FROM creative_work AS w
       JOIN account AS a ON a.account_id = w.creator_id
       WHERE w.work_id = ?
       LIMIT 1`,
      [input.subjectId],
    );
    if (!works[0]) return { error: "subject" as const };
    const [reports] = await db().query<RowDataPacket[]>(
      `SELECT reason, reporter_name, DATE_FORMAT(reported_at, '%Y-%m-%d') AS reported_at
       FROM work_report
       WHERE work_id = ?
         AND reported_at >= ? AND reported_at < DATE_ADD(?, INTERVAL 1 DAY)
       ORDER BY reported_at`,
      [input.subjectId, input.dateFrom, input.dateTo],
    );
    lines.push(
      `${works[0].title}`,
      `By ${works[0].creator_name}`,
      "",
      "Reports",
      ...(reports.length ? reports.map((row) => `${row.reported_at}: ${row.reporter_name}: ${row.reason}`) : ["None in this range."]),
    );
  }
  const summary = lines.join("\n");
  const [inserted] = await db().query<ResultSetHeader>(
    `INSERT INTO analytics_report
       (administrator_id, report_type, date_from, date_to, generated_at, result_summary)
     VALUES (?, ?, ?, ?, NOW(), ?)`,
    [input.administratorId, input.reportType, input.dateFrom, input.dateTo, summary],
  );
  return { ok: true as const, id: inserted.insertId };
}

export async function readAnalytics(id: number) {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT report_id, report_type, result_summary,
            DATE_FORMAT(date_from, '%Y-%m-%d') AS date_from,
            DATE_FORMAT(date_to, '%Y-%m-%d') AS date_to
     FROM analytics_report WHERE report_id = ? LIMIT 1`,
    [id],
  );
  return rows[0] || null;
}

const reportTypeLabels: Record<string, string> = {
  accounts: "Accounts",
  "creative posts": "Creative posts",
  nominations: "Nominations",
};

export function presentSavedReport(row: { report_type?: string; result_summary?: string }) {
  const type = reportTypeLabels[String(row.report_type || "")] || String(row.report_type || "Report");
  const summary = String(row.result_summary || "").replace(/\r/g, "");
  const lines = summary.split("\n");
  if (!lines[0]?.startsWith("Xpression ")) {
    return {
      type,
      title: type,
      detail: lines.map((line) => line.trim()).filter(Boolean),
    };
  }
  const fromAt = lines.findIndex((line) => line.startsWith("From "));
  const rest = lines.slice(fromAt >= 0 ? fromAt + 1 : 1);
  const subjectAt = rest.findIndex((line) => line.trim());
  if (subjectAt < 0) return { type, title: type, detail: [] as string[] };
  return {
    type,
    title: rest[subjectAt].trim(),
    detail: rest.slice(subjectAt + 1).map((line) => line.trim()).filter(Boolean),
  };
}

export async function listAnalytics() {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT report_id, report_type, result_summary,
            DATE_FORMAT(date_from, '%Y-%m-%d') AS date_from,
            DATE_FORMAT(date_to, '%Y-%m-%d') AS date_to,
            DATE_FORMAT(generated_at, '%Y-%m-%d %H:%i') AS generated_at
     FROM analytics_report
     WHERE report_type NOT IN ('platform usage', 'nominations')
     ORDER BY generated_at DESC LIMIT 12`,
  );
  return rows;
}
