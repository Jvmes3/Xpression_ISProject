import bcrypt from "bcryptjs";
import type { RowDataPacket } from "mysql2";
import { db, likeTerm } from "./db";
import { feedbackParts } from "./feedback-copy";
import { ensureAccountCases, ensureBookmarkLabel, ensureCycleSix, ensureExtraReports, ensureIssueEscalations, ensureShowcaseColumns } from "./finish";
import { ensureSampleAccounts } from "./sample-accounts";

export type WorkCard = {
  id: string;
  creatorId: string;
  title: string;
  media: string;
  creator: string;
  description: string;
  link: string;
  featured: boolean;
  publishedAt: string;
  tone: string;
  archived: boolean;
  removed: boolean;
  ownerRemoved: boolean;
  avatar: string;
};

type WorkRow = RowDataPacket & {
  work_id: number;
  creator_id?: number;
  title: string;
  media_type: string;
  description: string;
  soundcloud_url: string | null;
  featured: number;
  creator_name: string;
  avatar_url?: string | null;
  published_at: string;
  tone?: string | null;
  archived?: number;
  removed?: number;
  owner_removed?: number;
};

const knownTones: Record<string, string> = {
  "night bus": "Personal",
  "last light on the platform": "Personal",
  "studio wall study": "Educational",
  "harbor demo": "Entertaining",
  "unsent letter": "Personal",
  "sprint cycle demonstration": "Educational",
  "video demonstration": "Experimental",
  "testing1": "Experimental",
};

let tonesReady: Promise<void> | null = null;

export function ensureWorkTones() {
  tonesReady ??= prepareWorkTones().catch((error) => {
    tonesReady = null;
    throw error;
  });
  return tonesReady;
}

async function prepareWorkTones() {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT COUNT(*) AS n
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'creative_work' AND COLUMN_NAME = 'tone'`,
  );
  if (!Number(rows[0]?.n)) {
    await db().query(`ALTER TABLE creative_work ADD COLUMN tone VARCHAR(40) NULL`);
  }
  for (const [title, tone] of Object.entries(knownTones)) {
    await db().query(
      `UPDATE creative_work SET tone = ? WHERE LOWER(title) = ? AND (tone IS NULL OR tone = '')`,
      [tone, title],
    );
  }
  await db().query(
    `UPDATE creative_work SET tone = 'Personal' WHERE tone IS NULL OR tone = ''`,
  );
}

export async function listWorks(media = "", q = "", tone = "", featured = false) {
  await ensureWorkTones();
  await ensureCycleSix();
  const term = likeTerm(q);
  const filter = tone.trim().toLowerCase();
  const [rows] = await db().query<WorkRow[]>(
    `SELECT w.work_id, w.creator_id, w.title, w.media_type, w.description, w.soundcloud_url, w.featured, w.tone,
            DATE_FORMAT(w.published_at, '%Y-%m-%d %H:%i:%s') AS published_at,
            a.name AS creator_name, IFNULL(a.avatar_url, '') AS avatar_url
     FROM creative_work AS w
     JOIN account AS a ON a.account_id = w.creator_id
     WHERE w.archived = 0 AND w.removed = 0
       AND (? = '' OR w.media_type = ?)
       AND (? = '' OR LOWER(w.tone) = ?)
       AND (? = 0 OR w.featured = 1)
       AND (? = '' OR w.title LIKE ? OR a.name LIKE ? OR w.description LIKE ?)
     ORDER BY w.published_at DESC`,
    [media, media, filter, filter, featured ? 1 : 0, q, term, term, term],
  );
  return rows.map(toCard);
}

export type CommentCard = {
  id: number;
  parentId: number | null;
  author: string;
  body: string;
  gif: string;
  when: string;
  likes: number;
  dislikes: number;
  mentorPost: boolean;
  strengths: string;
  improvements: string;
  recommendation: string;
  authorId: number;
  authorPhoto: string;
  reportReasons: string[];
  myVote: "" | "like" | "dislike";
};

const commentColumns = [
  ["parent_comment_id", "INT NULL"],
  ["likes", "INT NOT NULL DEFAULT 0"],
  ["dislikes", "INT NOT NULL DEFAULT 0"],
  ["channel", "VARCHAR(20) NOT NULL DEFAULT 'comments'"],
  ["feedback_id", "INT NULL"],
] as const;

export async function ensureCommentThreadColumns() {
  for (const [name, definition] of commentColumns) {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT COUNT(*) AS n
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'comment' AND COLUMN_NAME = ?`,
      [name],
    );
    if (!Number(rows[0]?.n)) {
      await db().query(`ALTER TABLE comment ADD COLUMN ${name} ${definition}`);
    }
  }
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
}

export async function ensureCommentVotes() {
  await db().query(
    `CREATE TABLE IF NOT EXISTS comment_vote (
       account_id INT NOT NULL,
       comment_id INT NOT NULL,
       vote VARCHAR(8) NOT NULL,
       PRIMARY KEY (account_id, comment_id)
     )`,
  );
}

async function syncFeedbackComments(workId: number) {
  const [notes] = await db().query<RowDataPacket[]>(
    `SELECT f.feedback_id, f.mentor_id, f.strengths, f.improvements, f.recommendation, f.written_at
     FROM mentor_feedback AS f
     WHERE f.work_id = ?
       AND NOT EXISTS (SELECT 1 FROM comment AS c WHERE c.feedback_id = f.feedback_id)`,
    [workId],
  );
  for (const note of notes) {
    const parts = feedbackParts(String(note.strengths), String(note.improvements), String(note.recommendation));
    const body = parts.map((part) => (part.label ? `${part.label}. ${part.text}` : part.text)).join("\n\n");
    await db().query(
      `INSERT INTO comment
         (work_id, author_id, parent_comment_id, body, created_at, likes, dislikes, channel, feedback_id)
       VALUES (?, ?, NULL, ?, ?, 0, 0, 'feedbacks', ?)`,
      [workId, note.mentor_id, body, note.written_at, note.feedback_id],
    );
  }
}

export async function listComments(workId: string, channel: "comments" | "feedbacks" = "comments", viewerId = 0) {
  const id = Number(workId);
  if (!Number.isInteger(id)) return [];
  await ensureCommentThreadColumns();
  await ensureCommentVotes();
  if (channel === "feedbacks") await syncFeedbackComments(id);
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT c.comment_id, c.parent_comment_id, c.author_id, c.body, c.gif_url, c.channel,
            DATE_FORMAT(c.created_at, '%Y-%m-%d %H:%i:%s') AS created_at,
            c.likes, c.dislikes, a.name AS author_name, IFNULL(a.avatar_url, '') AS avatar_url,
            IFNULL(f.strengths, '') AS strengths,
            IFNULL(f.improvements, '') AS improvements,
            IFNULL(f.recommendation, '') AS recommendation,
            IFNULL((
              SELECT GROUP_CONCAT(r.reason ORDER BY r.reported_at SEPARATOR '\u001f')
              FROM comment_report AS r
              WHERE r.comment_id = c.comment_id
            ), '') AS report_reason,
            IFNULL((
              SELECT v.vote FROM comment_vote AS v
              WHERE v.comment_id = c.comment_id AND v.account_id = ?
              LIMIT 1
            ), '') AS my_vote
     FROM comment AS c
     JOIN account AS a ON a.account_id = c.author_id
     LEFT JOIN mentor_feedback AS f ON f.feedback_id = c.feedback_id
     WHERE c.work_id = ?
       AND (
         (? = 'feedbacks' AND c.channel = 'feedbacks')
         OR (? = 'comments' AND (c.channel IS NULL OR c.channel = 'comments'))
       )
     ORDER BY c.created_at`,
    [viewerId, id, channel, channel],
  );
  return rows.map((row) => ({
    id: Number(row.comment_id),
    parentId: row.parent_comment_id == null ? null : Number(row.parent_comment_id),
    author: String(row.author_name),
    body: String(row.body),
    gif: row.gif_url ? String(row.gif_url) : "",
    when: String(row.created_at),
    likes: Number(row.likes || 0),
    dislikes: Number(row.dislikes || 0),
    mentorPost: String(row.channel) === "feedbacks" && row.parent_comment_id == null,
    strengths: row.strengths ? String(row.strengths) : "",
    improvements: row.improvements ? String(row.improvements) : "",
    recommendation: row.recommendation ? String(row.recommendation) : "",
    authorId: Number(row.author_id),
    authorPhoto: row.avatar_url ? String(row.avatar_url) : "",
    reportReasons: String(row.report_reason || "").split("\u001f").map((item) => item.trim()).filter(Boolean),
    myVote: row.my_vote === "like" || row.my_vote === "dislike" ? row.my_vote : "",
  }));
}

export async function listCommentReports() {
  await ensureCommentThreadColumns();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT r.comment_report_id, r.reason,
            DATE_FORMAT(r.reported_at, '%Y-%m-%d %H:%i:%s') AS reported_at,
            c.comment_id, c.body, c.work_id, c.author_id, c.channel, w.title, a.name AS author_name,
            m.account_id AS reporter_id, m.name AS reporter_name
     FROM comment_report AS r
     JOIN comment AS c ON c.comment_id = r.comment_id
     JOIN creative_work AS w ON w.work_id = c.work_id
     JOIN account AS a ON a.account_id = c.author_id
     JOIN account AS m ON m.account_id = r.reporter_id
     ORDER BY r.reported_at DESC`,
  );
  return rows;
}

export async function findWork(id: string, options?: { includeArchived?: boolean }) {
  const workId = Number(id);
  if (!Number.isInteger(workId)) return null;
  await ensureWorkTones();
  await ensureCycleSix();
  await ensureShowcaseColumns();
  const [rows] = await db().query<WorkRow[]>(
    `SELECT w.work_id, w.creator_id, w.title, w.media_type, w.description, w.soundcloud_url, w.featured, w.archived, w.removed, w.owner_removed, w.tone,
            DATE_FORMAT(w.published_at, '%Y-%m-%d %H:%i:%s') AS published_at,
            a.name AS creator_name, IFNULL(a.avatar_url, '') AS avatar_url
     FROM creative_work AS w
     JOIN account AS a ON a.account_id = w.creator_id
     WHERE w.work_id = ? AND (? = 1 OR (w.archived = 0 AND w.owner_removed = 0))
     LIMIT 1`,
    [workId, options?.includeArchived ? 1 : 0],
  );
  return rows[0] ? toCard(rows[0]) : null;
}

function toCard(row: WorkRow): WorkCard {
  return {
    id: String(row.work_id),
    creatorId: row.creator_id ? String(row.creator_id) : "",
    title: row.title,
    media: row.media_type,
    creator: row.creator_name,
    description: row.description,
    link: row.soundcloud_url || "",
    featured: Boolean(row.featured),
    publishedAt: row.published_at ? String(row.published_at) : "",
    tone: row.tone ? String(row.tone) : "",
    archived: Boolean(row.archived),
    removed: Boolean(row.removed),
    ownerRemoved: Boolean(row.owner_removed),
    avatar: row.avatar_url ? String(row.avatar_url) : "",
  };
}

export type AccountCard = RowDataPacket & {
  account_id: number;
  name: string;
  email: string;
  role: string;
  status: string;
  discipline: string | null;
  open_to_commissions: number;
};

export async function listAccounts(q = "") {
  await ensureSampleAccounts();
  const term = likeTerm(q);
  const [rows] = await db().query<AccountCard[]>(
    `SELECT account_id, name, email, role, status, discipline, open_to_commissions
     FROM account
     WHERE ? = '' OR name LIKE ? OR email LIKE ? OR role LIKE ?
     ORDER BY account_id`,
    [q, term, term, term],
  );
  return rows;
}

export type MentorCard = {
  account_id: number;
  name: string;
  discipline: string;
  bio: string;
  avatar: string;
  likes: number;
  feedbacks: number;
  quote: string;
  quoteLikes: number;
  quotePiece: string;
};

export async function listMentorDirectory(q = "", sort = "") {
  await ensureCycleSix();
  await ensureCommentThreadColumns();
  const term = likeTerm(q);
  const order = sort === "feedbacks"
    ? "feedbacks DESC, likes DESC, a.name"
    : sort === "rating"
      ? "likes DESC, feedbacks DESC, a.name"
      : "a.name";
  const [countRows] = await db().query<RowDataPacket[]>(
    `SELECT COUNT(*) AS n
     FROM account AS a
     WHERE a.role = 'Mentor' AND a.status = 'active'
       AND (? = '' OR a.name LIKE ?)`,
    [q, term],
  );
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT a.account_id, a.name, IFNULL(a.discipline, '') AS discipline,
            IFNULL(a.bio, '') AS bio, IFNULL(a.avatar_url, '') AS avatar_url,
            (
              SELECT COUNT(*) FROM mentor_feedback AS f WHERE f.mentor_id = a.account_id
            ) AS feedbacks,
            (
              SELECT IFNULL(SUM(c.likes), 0)
              FROM comment AS c
              WHERE c.author_id = a.account_id
                AND c.channel = 'feedbacks'
                AND c.parent_comment_id IS NULL
            ) AS likes,
            (
              SELECT CONCAT(IFNULL(c.likes, 0), '\u001f', w.title, '\u001f', LEFT(f.strengths, 160))
              FROM mentor_feedback AS f
              JOIN creative_work AS w ON w.work_id = f.work_id
              LEFT JOIN comment AS c ON c.feedback_id = f.feedback_id AND c.parent_comment_id IS NULL
              WHERE f.mentor_id = a.account_id
              ORDER BY IFNULL(c.likes, 0) DESC, f.written_at DESC
              LIMIT 1
            ) AS top_note
     FROM account AS a
     WHERE a.role = 'Mentor' AND a.status = 'active'
       AND (? = '' OR a.name LIKE ?)
     ORDER BY ${order}
     LIMIT 40`,
    [q, term],
  );
  const mentors: MentorCard[] = rows.map((row) => {
    const parts = String(row.top_note || "").split("\u001f");
    return {
      account_id: Number(row.account_id),
      name: String(row.name),
      discipline: String(row.discipline || ""),
      bio: String(row.bio || ""),
      avatar: String(row.avatar_url || ""),
      likes: Number(row.likes || 0),
      feedbacks: Number(row.feedbacks || 0),
      quoteLikes: Number(parts[0] || 0),
      quotePiece: parts[1] || "",
      quote: parts[2] || "",
    };
  });
  return { total: Number(countRows[0]?.n || 0), mentors };
}

export async function mentorCounts(accountId: number) {
  await ensureCommentThreadColumns();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT
       (SELECT COUNT(*) FROM mentor_feedback AS f WHERE f.mentor_id = ?) AS feedbacks,
       (
         SELECT IFNULL(SUM(c.likes), 0)
         FROM comment AS c
         WHERE c.author_id = ?
           AND c.channel = 'feedbacks'
           AND c.parent_comment_id IS NULL
       ) AS likes`,
    [accountId, accountId],
  );
  return {
    likes: Number(rows[0]?.likes || 0),
    feedbacks: Number(rows[0]?.feedbacks || 0),
  };
}

export async function listMentorFeedbackNotes(mentorId: number) {
  await ensureCommentThreadColumns();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT f.feedback_id, w.work_id, w.title, f.strengths,
            IFNULL(c.likes, 0) AS likes,
            DATE_FORMAT(f.written_at, '%Y-%m-%d') AS written_at
     FROM mentor_feedback AS f
     JOIN creative_work AS w ON w.work_id = f.work_id
     LEFT JOIN comment AS c ON c.feedback_id = f.feedback_id AND c.parent_comment_id IS NULL
     WHERE f.mentor_id = ?
     ORDER BY likes DESC, f.written_at DESC
     LIMIT 12`,
    [mentorId],
  );
  return rows;
}

export async function listMentors(q = "") {
  const term = likeTerm(q);
  const [rows] = await db().query<AccountCard[]>(
    `SELECT account_id, name, email, role, status, discipline, open_to_commissions
     FROM account
     WHERE role = 'Mentor' AND status = 'active'
       AND (? = '' OR name LIKE ? OR IFNULL(discipline, '') LIKE ?)
     ORDER BY name`,
    [q, term, term],
  );
  return rows;
}

export async function findActiveMentor(id: number) {
  if (!Number.isInteger(id)) return null;
  const [rows] = await db().query<AccountCard[]>(
    `SELECT account_id, name, email, role, status, discipline, open_to_commissions
     FROM account
     WHERE account_id = ? AND role = 'Mentor' AND status = 'active'
     LIMIT 1`,
    [id],
  );
  return rows[0] || null;
}

const attachedPiece = /\n\n\[\[piece:(\d+)\]\]$/;

export function readAttachedPiece(body: string) {
  const text = String(body || "");
  const match = text.match(attachedPiece);
  if (!match || match.index === undefined) return { text, workId: 0 };
  return { text: text.slice(0, match.index).trimEnd(), workId: Number(match[1]) };
}

export async function listCreatorPieces(creatorId: number) {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT work_id, title, media_type
     FROM creative_work
     WHERE creator_id = ? AND archived = 0 AND removed = 0
     ORDER BY published_at DESC`,
    [creatorId],
  );
  return rows.map((row) => ({
    id: Number(row.work_id),
    title: String(row.title),
    media: String(row.media_type || ""),
  }));
}

export async function listPieceTitles(workIds: number[]) {
  const ids = [...new Set(workIds.filter((id) => Number.isInteger(id) && id > 0))];
  if (ids.length === 0) return [] as { id: number; title: string; open: boolean }[];
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT work_id, title, archived, removed
     FROM creative_work
     WHERE work_id IN (${ids.map(() => "?").join(",")})`,
    ids,
  );
  return rows.map((row) => ({
    id: Number(row.work_id),
    title: String(row.title),
    open: Number(row.archived) === 0 && Number(row.removed) === 0,
  }));
}

export async function listCreatorRequests(creatorId: number) {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT r.request_id, r.work_id, r.status, IFNULL(r.note, '') AS note, w.title,
            m.account_id AS mentor_id, m.name AS mentor_name,
            DATE_FORMAT(r.requested_at, '%Y-%m-%d') AS requested_at
     FROM review_request AS r
     JOIN creative_work AS w ON w.work_id = r.work_id
     JOIN account AS m ON m.account_id = r.mentor_id
     WHERE r.creator_id = ?
     ORDER BY r.requested_at DESC, r.request_id DESC`,
    [creatorId],
  );
  return rows;
}

export async function listMentorRequests(mentorId: number) {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT r.request_id, r.work_id, r.status, IFNULL(r.note, '') AS note, w.title,
            a.account_id AS creator_id, a.name AS creator_name,
            DATE_FORMAT(r.requested_at, '%Y-%m-%d') AS requested_at
     FROM review_request AS r
     JOIN creative_work AS w ON w.work_id = r.work_id
     JOIN account AS a ON a.account_id = r.creator_id
     WHERE r.mentor_id = ?
     ORDER BY r.requested_at DESC`,
    [mentorId],
  );
  return rows;
}

export async function listScoutInvitations(scoutId: number) {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT i.invitation_id, i.status, o.opportunity_id, o.title,
            a.account_id AS creator_id, a.name AS creator_name,
            DATE_FORMAT(i.invited_at, '%Y-%m-%d') AS invited_at
     FROM invitation AS i
     JOIN opportunity AS o ON o.opportunity_id = i.opportunity_id
     JOIN account AS a ON a.account_id = i.creator_id
     WHERE o.scout_id = ?
     ORDER BY i.invited_at DESC`,
    [scoutId],
  );
  return rows;
}

export async function listNominations() {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT n.nomination_id, n.reason, n.status, w.work_id, w.title,
            a.account_id AS mentor_id, a.name AS mentor_name,
            DATE_FORMAT(n.nominated_at, '%Y-%m-%d') AS nominated_at
     FROM nomination AS n
     JOIN creative_work AS w ON w.work_id = n.work_id
     JOIN account AS a ON a.account_id = n.mentor_id
     ORDER BY n.nominated_at DESC`,
  );
  return rows;
}

const directoryMedia = ["Writing", "Visual art", "Music"];

export async function listCreatorDirectory(q = "", media = "", category = "") {
  await ensureCycleSix();
  await ensureShowcaseColumns();
  const term = likeTerm(q);
  const selectedMedia = directoryMedia.includes(media) ? media : "";
  const skill = category.trim();
  const skillTerm = likeTerm(skill);
  const filteredPiece = `w.creator_id = a.account_id
                AND w.archived = 0 AND w.removed = 0 AND w.owner_removed = 0
                AND ? <> ''
                AND (w.title LIKE ? OR IFNULL(w.description, '') LIKE ? OR IFNULL(w.tone, '') LIKE ?)`;
  const filteredParams = [skill, skillTerm, skillTerm, skillTerm];
  const match = `a.role = 'Creator' AND a.status = 'active'
       AND (? = '' OR a.name LIKE ? OR IFNULL(a.discipline, '') LIKE ? OR IFNULL(a.bio, '') LIKE ? OR IFNULL(a.interests, '') LIKE ? OR IFNULL(a.practices, '') LIKE ?)
       AND (? = '' OR EXISTS (
         SELECT 1 FROM creative_work AS w
         WHERE w.creator_id = a.account_id AND w.archived = 0 AND w.removed = 0 AND w.media_type = ?
       ))
       AND (? = '' OR IFNULL(a.discipline, '') LIKE ? OR IFNULL(a.practices, '') LIKE ? OR IFNULL(a.interests, '') LIKE ?
            OR EXISTS (
              SELECT 1 FROM creative_work AS w
              WHERE w.creator_id = a.account_id AND w.archived = 0 AND w.removed = 0
                AND (w.title LIKE ? OR IFNULL(w.description, '') LIKE ? OR IFNULL(w.tone, '') LIKE ?)
            ))`;
  const params = [q, term, term, term, term, term, selectedMedia, selectedMedia, skill, skillTerm, skillTerm, skillTerm, skillTerm, skillTerm, skillTerm];
  const [countRows] = await db().query<RowDataPacket[]>(
    `SELECT COUNT(*) AS n FROM account AS a WHERE ${match}`,
    params,
  );
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT a.account_id, a.name, IFNULL(a.discipline, '') AS discipline,
            IFNULL(a.bio, '') AS bio, IFNULL(a.interests, '') AS interests, a.open_to_commissions,
            (
              SELECT COUNT(*) FROM creative_work AS w
              WHERE w.creator_id = a.account_id AND w.archived = 0 AND w.removed = 0
            ) AS posts,
            (
              SELECT w.work_id FROM creative_work AS w
              WHERE ${filteredPiece}
              ORDER BY w.published_at DESC LIMIT 1
            ) AS filtered_id,
            (
              SELECT w.title FROM creative_work AS w
              WHERE ${filteredPiece}
              ORDER BY w.published_at DESC LIMIT 1
            ) AS filtered_title
     FROM account AS a
     WHERE ${match}
     ORDER BY a.name
     LIMIT 40`,
    [...filteredParams, ...filteredParams, ...params],
  );
  return {
    total: Number(countRows[0]?.n || 0),
    creators: rows.map((row) => ({
      account_id: Number(row.account_id),
      name: String(row.name),
      discipline: String(row.discipline || ""),
      bio: String(row.bio || ""),
      interests: String(row.interests || ""),
      open: Boolean(row.open_to_commissions),
      posts: Number(row.posts || 0),
      filteredId: Number(row.filtered_id) || 0,
      filtered: row.filtered_title ? String(row.filtered_title) : "",
    })),
  };
}

export async function siteSuggestions() {
  await ensureCycleSix();
  await ensureShowcaseColumns();
  const [works] = await db().query<RowDataPacket[]>(
    `SELECT w.title, IFNULL(w.description, '') AS description, a.name AS creator_name
     FROM creative_work AS w
     JOIN account AS a ON a.account_id = w.creator_id
     WHERE w.archived = 0 AND w.removed = 0 AND w.owner_removed = 0
     ORDER BY w.published_at DESC`,
  );
  const [people] = await db().query<RowDataPacket[]>(
    `SELECT name, email, role,
            IFNULL(discipline, '') AS discipline,
            IFNULL(interests, '') AS interests,
            IFNULL(practices, '') AS practices,
            IFNULL(bio, '') AS bio
     FROM account
     ORDER BY name`,
  );
  return {
    works: works.map((row) => ({
      title: String(row.title),
      creator: String(row.creator_name),
      description: String(row.description || ""),
    })),
    people: people.map((row) => ({
      name: String(row.name),
      email: String(row.email),
      role: String(row.role),
      discipline: String(row.discipline || ""),
      interests: String(row.interests || ""),
      practices: String(row.practices || ""),
      bio: String(row.bio || ""),
    })),
  };
}

export async function listCreators(q = "") {
  const term = likeTerm(q);
  const [rows] = await db().query<AccountCard[]>(
    `SELECT account_id, name, email, role, status, discipline, open_to_commissions
     FROM account
     WHERE role = 'Creator'
       AND (? = '' OR name LIKE ? OR IFNULL(discipline, '') LIKE ?)
     ORDER BY name`,
    [q, term, term],
  );
  return rows;
}

export async function creatorPortfolio(id: string, includeArchived = false) {
  await ensureCycleSix();
  await ensureShowcaseColumns();
  const accountId = Number(id);
  if (!Number.isInteger(accountId)) return null;
  const [people] = await db().query<AccountCard[]>(
    `SELECT account_id, name, email, role, status, discipline, open_to_commissions
     FROM account
     WHERE account_id = ? AND role = 'Creator'
     LIMIT 1`,
    [accountId],
  );
  const person = people[0];
  if (!person) return null;
  const [works] = await db().query<WorkRow[]>(
    `SELECT w.work_id, w.creator_id, w.title, w.media_type, w.description, w.soundcloud_url, w.featured, w.archived, w.removed, w.owner_removed,
            DATE_FORMAT(w.published_at, '%Y-%m-%d %H:%i:%s') AS published_at,
            a.name AS creator_name
     FROM creative_work AS w
     JOIN account AS a ON a.account_id = w.creator_id
     WHERE w.creator_id = ? AND w.removed = 0 AND (? = 1 OR (w.archived = 0 AND w.owner_removed = 0))
     ORDER BY w.showcase_rank ASC, w.published_at DESC, w.work_id DESC`,
    [accountId, includeArchived ? 1 : 0],
  );
  return { person, works: works.map(toCard) };
}

export type ReportCard = RowDataPacket & {
  report_id: number;
  case_id: number | null;
  work_id: number;
  title: string;
  creator_id?: number;
  creator_name: string;
  reason: string;
  reporter_name: string;
  findings: string | null;
  action_taken: string | null;
  case_status: string | null;
  moderator_name: string | null;
};

const unsentReports = [
  ["Amara Cole", "He was told in the chat to drop this and then posted it on the feed.", "2026-10-08 11:50:00"],
  ["Luis Ortega", "This is the same argument from the group chat. He was asked to stop and left the post up.", "2026-10-08 12:20:00"],
  ["Nia Brooks", "A private argument is on the feed after people asked him to stop posting about it.", "2026-10-08 15:10:00"],
  ["Marcus Hale", "He posted the receipt after everybody told him to stop. The messages should not be a post.", "2026-10-08 21:25:00"],
] as const;

async function ensurePieceReports() {
  await db().query(
    `DELETE wr FROM work_report AS wr
     WHERE wr.work_id = 5
       AND wr.reason = 'Several creators reported repeated messages after they asked the conversation to stop.'
       AND NOT EXISTS (SELECT 1 FROM moderation_case AS mc WHERE mc.report_id = wr.report_id)`,
  );
  for (const [name, reason, reportedAt] of unsentReports) {
    await db().query(
      `INSERT INTO work_report (work_id, reason, reporter_name, reported_at)
       SELECT 5, ?, ?, ?
       FROM creative_work AS w
       WHERE w.work_id = 5 AND w.title = 'Unsent letter'
         AND NOT EXISTS (
           SELECT 1 FROM work_report AS wr
           WHERE wr.work_id = 5 AND wr.reporter_name = ? AND wr.reason = ?
         )`,
      [reason, name, reportedAt, name, reason],
    );
  }
}

export async function reportReasonByWork() {
  await ensurePieceReports();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT work_id, reason FROM work_report ORDER BY reported_at`,
  );
  const marks: Record<string, string[]> = {};
  for (const row of rows) {
    const id = String(row.work_id);
    const reason = String(row.reason || "").trim();
    if (!reason) continue;
    if (!marks[id]) marks[id] = [];
    marks[id].push(reason);
  }
  return marks;
}

export async function listIssueEscalations() {
  await ensureIssueEscalations();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT e.escalation_id, e.kind, e.subject_id, e.title, e.details,
            DATE_FORMAT(e.recorded_at, '%Y-%m-%d %H:%i') AS recorded_at,
            m.account_id AS moderator_id, m.name AS moderator_name
     FROM issue_escalation AS e
     JOIN account AS m ON m.account_id = e.moderator_id
     ORDER BY e.recorded_at DESC`,
  );
  return rows;
}

export async function listReports(q = "") {
  await ensurePieceReports();
  const term = likeTerm(q);
  const [rows] = await db().query<ReportCard[]>(
    `SELECT wr.report_id, mc.case_id, wr.work_id, w.title, c.account_id AS creator_id, c.name AS creator_name,
            wr.reason, wr.reporter_name,
            (SELECT account_id FROM account WHERE name = wr.reporter_name ORDER BY account_id LIMIT 1) AS reporter_id,
            mc.findings, mc.action_taken,
            mc.status AS case_status, mc.moderator_id, m.name AS moderator_name
     FROM work_report AS wr
     JOIN creative_work AS w ON w.work_id = wr.work_id
     JOIN account AS c ON c.account_id = w.creator_id
     LEFT JOIN moderation_case AS mc ON mc.report_id = wr.report_id
     LEFT JOIN account AS m ON m.account_id = mc.moderator_id
     WHERE ? = '' OR w.title LIKE ? OR c.name LIKE ? OR wr.reason LIKE ?
     ORDER BY wr.reported_at DESC`,
    [q, term, term, term],
  );
  return rows;
}

export async function findCase(caseId: string) {
  const id = Number(caseId);
  if (!Number.isInteger(id)) return null;
  const [rows] = await db().query<ReportCard[]>(
    `SELECT wr.report_id, mc.case_id, wr.work_id, w.title,
            c.account_id AS creator_id, c.name AS creator_name,
            wr.reason, wr.reporter_name,
            (SELECT account_id FROM account WHERE name = wr.reporter_name ORDER BY account_id LIMIT 1) AS reporter_id,
            mc.findings, mc.action_taken, mc.status AS case_status,
            m.account_id AS moderator_id, m.name AS moderator_name
     FROM work_report AS wr
     JOIN creative_work AS w ON w.work_id = wr.work_id
     JOIN account AS c ON c.account_id = w.creator_id
     JOIN moderation_case AS mc ON mc.report_id = wr.report_id
     JOIN account AS m ON m.account_id = mc.moderator_id
     WHERE mc.case_id = ?
     LIMIT 1`,
    [id],
  );
  return rows[0] || null;
}

export async function listWorkNominations(workId: string) {
  const id = Number(workId);
  if (!Number.isInteger(id)) return [];
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT n.nomination_id, n.reason, n.status,
            DATE_FORMAT(n.nominated_at, '%Y-%m-%d %H:%i:%s') AS nominated_at,
            a.account_id AS mentor_id, a.name AS mentor_name, a.role AS mentor_role
     FROM nomination AS n
     JOIN account AS a ON a.account_id = n.mentor_id
     WHERE n.work_id = ?
     ORDER BY n.nominated_at DESC`,
    [id],
  );
  return rows;
}

export async function listUserReports() {
  await ensureCommentThreadColumns();
  await ensurePieceReports();
  await ensureAccountCases();
  await ensureExtraReports();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT source, report_id, account_id, name, email, reason, reporter_name, reporter_id,
            DATE_FORMAT(reported_at, '%Y-%m-%d %H:%i') AS reported_at,
            work_id, title, channel, comment_id, body, case_id, case_status, findings
     FROM (
       SELECT 'account' AS source, u.user_report_id AS report_id, a.account_id, a.name, a.email,
              u.reason, NULL AS reporter_name, NULL AS reporter_id, u.reported_at, NULL AS work_id, NULL AS title,
              NULL AS channel, NULL AS comment_id, NULL AS body,
              ac.case_id, ac.status AS case_status, ac.findings
       FROM user_report AS u
       JOIN account AS a ON a.account_id = u.account_id
       LEFT JOIN account_case AS ac ON ac.source = 'account' AND ac.report_id = u.user_report_id
       WHERE u.reason <> 'Several creators reported repeated messages after they asked the conversation to stop.'
         AND (
           ac.case_id IS NOT NULL
           OR NOT EXISTS (
             SELECT 1 FROM account_restriction AS ar
             WHERE ar.user_report_id = u.user_report_id AND ar.action_type = 'warn' AND ar.lifted_at IS NULL
           )
         )
         AND NOT EXISTS (
           SELECT 1
           FROM work_report AS wr
           JOIN creative_work AS w ON w.work_id = wr.work_id
           WHERE w.creator_id = u.account_id AND wr.reason = u.reason
         )
       UNION ALL
       SELECT 'post', wr.report_id, c.account_id, c.name, c.email,
              wr.reason, wr.reporter_name,
              (SELECT account_id FROM account WHERE name = wr.reporter_name ORDER BY account_id LIMIT 1),
              wr.reported_at, w.work_id, w.title, 'comments', NULL, NULL,
              mc.case_id, mc.status AS case_status, mc.findings
       FROM work_report AS wr
       JOIN creative_work AS w ON w.work_id = wr.work_id
       JOIN account AS c ON c.account_id = w.creator_id
       LEFT JOIN moderation_case AS mc ON mc.report_id = wr.report_id
       UNION ALL
       SELECT 'comment', r.comment_report_id, a.account_id, a.name, a.email,
              r.reason, rep.name, rep.account_id, r.reported_at, c.work_id, w.title, c.channel, c.comment_id, c.body,
              cc.case_id, cc.status AS case_status, cc.findings
       FROM comment_report AS r
       JOIN comment AS c ON c.comment_id = r.comment_id
       JOIN account AS a ON a.account_id = c.author_id
       JOIN account AS rep ON rep.account_id = r.reporter_id
       JOIN creative_work AS w ON w.work_id = c.work_id
       LEFT JOIN account_case AS cc ON cc.source = 'comment' AND cc.report_id = r.comment_report_id
       UNION ALL
       SELECT 'nomination', r.nomination_report_id, a.account_id, a.name, a.email,
              r.reason, rep.name, rep.account_id, r.reported_at, w.work_id, w.title, NULL, NULL, n.reason,
              nc.case_id, nc.status, nc.findings
       FROM nomination_report AS r
       JOIN nomination AS n ON n.nomination_id = r.nomination_id
       JOIN account AS a ON a.account_id = n.mentor_id
       JOIN account AS rep ON rep.account_id = r.reporter_id
       JOIN creative_work AS w ON w.work_id = n.work_id
       LEFT JOIN account_case AS nc ON nc.source = 'nomination' AND nc.report_id = r.nomination_report_id
       UNION ALL
       SELECT 'opportunity', r.opportunity_report_id, a.account_id, a.name, a.email,
              r.reason, rep.name, rep.account_id, r.reported_at, o.opportunity_id, o.title, NULL, NULL, IFNULL(o.description, ''),
              oc.case_id, oc.status, oc.findings
       FROM opportunity_report AS r
       JOIN opportunity AS o ON o.opportunity_id = r.opportunity_id
       JOIN account AS a ON a.account_id = o.scout_id
       JOIN account AS rep ON rep.account_id = r.reporter_id
       LEFT JOIN account_case AS oc ON oc.source = 'opportunity' AND oc.report_id = r.opportunity_report_id
     ) AS reports
     ORDER BY reported_at DESC`,
  );
  return rows;
}

export async function findUserCase(source: string, reportId: string) {
  const id = Number(reportId);
  const sources = ["account", "comment", "nomination", "opportunity"];
  if (!sources.includes(source) || !Number.isInteger(id)) return null;
  await ensureAccountCases();
  await ensureExtraReports();
  if (source === "account") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT 'account' AS source, u.user_report_id AS report_id, a.account_id, a.name, u.reason,
              ac.case_id, ac.findings, ac.action_taken, ac.status AS case_status
       FROM user_report AS u
       JOIN account AS a ON a.account_id = u.account_id
       LEFT JOIN account_case AS ac ON ac.source = 'account' AND ac.report_id = u.user_report_id
       WHERE u.user_report_id = ?
       LIMIT 1`,
      [id],
    );
    return rows[0] || null;
  }
  if (source === "nomination") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT 'nomination' AS source, r.nomination_report_id AS report_id, a.account_id, a.name, r.reason,
              w.title, n.reason AS body, ac.case_id, ac.findings, ac.action_taken, ac.status AS case_status
       FROM nomination_report AS r
       JOIN nomination AS n ON n.nomination_id = r.nomination_id
       JOIN account AS a ON a.account_id = n.mentor_id
       JOIN creative_work AS w ON w.work_id = n.work_id
       LEFT JOIN account_case AS ac ON ac.source = 'nomination' AND ac.report_id = r.nomination_report_id
       WHERE r.nomination_report_id = ?
       LIMIT 1`,
      [id],
    );
    return rows[0] || null;
  }
  if (source === "opportunity") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT 'opportunity' AS source, r.opportunity_report_id AS report_id, a.account_id, a.name, r.reason,
              o.title, IFNULL(o.description, '') AS body, ac.case_id, ac.findings, ac.action_taken, ac.status AS case_status
       FROM opportunity_report AS r
       JOIN opportunity AS o ON o.opportunity_id = r.opportunity_id
       JOIN account AS a ON a.account_id = o.scout_id
       LEFT JOIN account_case AS ac ON ac.source = 'opportunity' AND ac.report_id = r.opportunity_report_id
       WHERE r.opportunity_report_id = ?
       LIMIT 1`,
      [id],
    );
    return rows[0] || null;
  }
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT 'comment' AS source, r.comment_report_id AS report_id, a.account_id, a.name, r.reason,
            w.title, c.body, ac.case_id, ac.findings, ac.action_taken, ac.status AS case_status
     FROM comment_report AS r
     JOIN comment AS c ON c.comment_id = r.comment_id
     JOIN account AS a ON a.account_id = c.author_id
     JOIN creative_work AS w ON w.work_id = c.work_id
     LEFT JOIN account_case AS ac ON ac.source = 'comment' AND ac.report_id = r.comment_report_id
     WHERE r.comment_report_id = ?
     LIMIT 1`,
    [id],
  );
  return rows[0] || null;
}

export async function findAccountName(id: string) {
  const accountId = Number(id);
  if (!Number.isInteger(accountId)) return null;
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT account_id, name, email FROM account WHERE account_id = ? LIMIT 1`,
    [accountId],
  );
  return rows[0] || null;
}

export type WorkReportMark = {
  reportId: number;
  caseId: number | null;
  reason: string;
  status: string;
};

export async function reportsForWork(workId: string) {
  const id = Number(workId);
  if (!Number.isInteger(id)) return [];
  await ensurePieceReports();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT wr.report_id, wr.reason, mc.case_id, mc.status AS case_status
     FROM work_report AS wr
     LEFT JOIN moderation_case AS mc ON mc.report_id = wr.report_id
     WHERE wr.work_id = ?
     ORDER BY wr.reported_at DESC`,
    [id],
  );
  return rows.map((row) => ({
    reportId: Number(row.report_id),
    caseId: row.case_id == null ? null : Number(row.case_id),
    reason: String(row.reason || ""),
    status: row.case_status ? String(row.case_status) : "",
  }));
}

export async function findWorkReport(reportId: string) {
  const id = Number(reportId);
  if (!Number.isInteger(id)) return null;
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT wr.report_id, wr.work_id, wr.reason, wr.reporter_name, w.title,
            a.account_id AS creator_id, a.name AS creator_name, mc.case_id,
            (SELECT account_id FROM account WHERE name = wr.reporter_name ORDER BY account_id LIMIT 1) AS reporter_id
     FROM work_report AS wr
     JOIN creative_work AS w ON w.work_id = wr.work_id
     JOIN account AS a ON a.account_id = w.creator_id
     LEFT JOIN moderation_case AS mc ON mc.report_id = wr.report_id
     WHERE wr.report_id = ?
     LIMIT 1`,
    [id],
  );
  return rows[0] || null;
}

export async function caseForWork(workId: string) {
  const id = Number(workId);
  if (!Number.isInteger(id)) return null;
  const [rows] = await db().query<ReportCard[]>(
    `SELECT report_id, case_id, work_id, title, creator_name, reason, reporter_name,
            findings, action_taken, case_status, moderator_name
     FROM reported_work
     WHERE work_id = ?
     LIMIT 1`,
    [id],
  );
  return rows[0] || null;
}

export async function listInteractedPieces(accountId: number) {
  await ensureCommentVotes();
  const [rows] = await db().query<WorkRow[]>(
    `SELECT w.work_id, w.creator_id, w.title, w.media_type, w.description, w.soundcloud_url, w.featured,
            DATE_FORMAT(w.published_at, '%Y-%m-%d %H:%i:%s') AS published_at,
            a.name AS creator_name
     FROM creative_work AS w
     JOIN account AS a ON a.account_id = w.creator_id
     WHERE w.archived = 0
       AND (
         EXISTS (SELECT 1 FROM comment AS c WHERE c.work_id = w.work_id AND c.author_id = ?)
         OR EXISTS (SELECT 1 FROM saved_work AS s WHERE s.work_id = w.work_id AND s.account_id = ?)
         OR EXISTS (
           SELECT 1
           FROM comment_vote AS v
           JOIN comment AS liked ON liked.comment_id = v.comment_id
           WHERE liked.work_id = w.work_id AND v.account_id = ? AND v.vote = 'like'
         )
       )
     ORDER BY w.title`,
    [accountId, accountId, accountId],
  );
  return rows.map(toCard);
}

export async function hasPieceInteraction(accountId: number, workId: number) {
  await ensureCommentVotes();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT w.work_id
     FROM creative_work AS w
     WHERE w.work_id = ? AND w.archived = 0
       AND (
         EXISTS (SELECT 1 FROM comment AS c WHERE c.work_id = w.work_id AND c.author_id = ?)
         OR EXISTS (SELECT 1 FROM saved_work AS s WHERE s.work_id = w.work_id AND s.account_id = ?)
         OR EXISTS (
           SELECT 1
           FROM comment_vote AS v
           JOIN comment AS liked ON liked.comment_id = v.comment_id
           WHERE liked.work_id = w.work_id AND v.account_id = ? AND v.vote = 'like'
         )
       )
     LIMIT 1`,
    [workId, accountId, accountId, accountId],
  );
  return Boolean(rows[0]);
}

export async function listMentorPieces(mentorId: number) {
  const [rows] = await db().query<WorkRow[]>(
    `SELECT w.work_id, w.creator_id, w.title, w.media_type, w.description, w.soundcloud_url, w.featured,
            DATE_FORMAT(w.published_at, '%Y-%m-%d %H:%i:%s') AS published_at,
            a.name AS creator_name
     FROM creative_work AS w
     JOIN account AS a ON a.account_id = w.creator_id
     WHERE w.archived = 0
       AND w.work_id IN (
         SELECT work_id FROM mentor_feedback WHERE mentor_id = ?
         UNION
         SELECT work_id FROM comment WHERE author_id = ?
         UNION
         SELECT work_id FROM saved_work WHERE account_id = ?
         UNION
         SELECT work_id FROM review_request WHERE mentor_id = ?
       )
     ORDER BY w.title`,
    [mentorId, mentorId, mentorId, mentorId],
  );
  return rows.map(toCard);
}

export async function isWorkSaved(accountId: number, workId: string) {
  await ensureBookmarkLabel();
  const id = Number(workId);
  if (!Number.isInteger(id)) return false;
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT save_id FROM saved_work WHERE account_id = ? AND work_id = ? AND kept = 1 LIMIT 1`,
    [accountId, id],
  );
  return Boolean(rows[0]);
}

export async function bookmarkLabelFor(accountId: number, workId: string) {
  await ensureBookmarkLabel();
  const id = Number(workId);
  if (!Number.isInteger(id)) return "";
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT IFNULL(bookmark_label, '') AS bookmark_label
     FROM saved_work WHERE account_id = ? AND work_id = ? LIMIT 1`,
    [accountId, id],
  );
  return rows[0] ? String(rows[0].bookmark_label) : "";
}

export async function listSavedWorks(accountId: number) {
  await ensureBookmarkLabel();
  const [rows] = await db().query<WorkRow[]>(
    `SELECT w.work_id, w.creator_id, w.title, w.media_type, w.description, w.soundcloud_url, w.featured,
            DATE_FORMAT(w.published_at, '%Y-%m-%d %H:%i:%s') AS published_at,
            a.name AS creator_name, IFNULL(s.bookmark_label, '') AS bookmark_label, s.kept
     FROM saved_work AS s
     JOIN creative_work AS w ON w.work_id = s.work_id
     JOIN account AS a ON a.account_id = w.creator_id
     WHERE s.account_id = ?
     ORDER BY s.saved_at DESC`,
    [accountId],
  );
  return rows.map((row) => ({
    ...toCard(row),
    bookmark: String(row.bookmark_label || ""),
    kept: Number(row.kept) === 1,
  }));
}

export async function listAccountActivity(accountId: number) {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT 'comment' AS kind, w.title, w.work_id, c.body AS detail,
            DATE_FORMAT(c.created_at, '%Y-%m-%d %H:%i:%s') AS happened_at
     FROM comment AS c
     JOIN creative_work AS w ON w.work_id = c.work_id
     WHERE c.author_id = ?
     UNION ALL
     SELECT 'feedback', w.title, w.work_id, f.recommendation,
            DATE_FORMAT(f.written_at, '%Y-%m-%d %H:%i:%s')
     FROM mentor_feedback AS f
     JOIN creative_work AS w ON w.work_id = f.work_id
     WHERE f.mentor_id = ?
     UNION ALL
     SELECT 'opportunity', o.title, o.opportunity_id, IFNULL(o.description, ''),
            DATE_FORMAT(o.starts_on, '%Y-%m-%d %H:%i:%s')
     FROM opportunity AS o
     WHERE o.scout_id = ?
     ORDER BY happened_at DESC
     LIMIT 40`,
    [accountId, accountId, accountId],
  );
  return rows;
}

export async function findOpportunity(id: string) {
  const opportunityId = Number(id);
  if (!Number.isInteger(opportunityId)) return null;
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT o.opportunity_id, o.scout_id, o.title,
            DATE_FORMAT(o.starts_on, '%Y-%m-%d') AS starts_on,
            DATE_FORMAT(o.ends_on, '%Y-%m-%d') AS ends_on,
            o.description, o.status, a.name AS scout_name
     FROM opportunity AS o
     JOIN account AS a ON a.account_id = o.scout_id
     WHERE o.opportunity_id = ?
     LIMIT 1`,
    [opportunityId],
  );
  if (!rows[0]) return null;
  const [invites] = await db().query<RowDataPacket[]>(
    `SELECT i.invitation_id, i.status, i.creator_id, a.name AS creator_name,
            DATE_FORMAT(i.invited_at, '%Y-%m-%d') AS invited_at
     FROM invitation AS i
     JOIN account AS a ON a.account_id = i.creator_id
     WHERE i.opportunity_id = ?
     ORDER BY i.invited_at DESC`,
    [opportunityId],
  );
  return { opportunity: rows[0], invites };
}

export async function listOpportunities() {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT o.opportunity_id, o.scout_id, o.title,
            DATE_FORMAT(o.starts_on, '%Y-%m-%d') AS starts_on,
            DATE_FORMAT(o.ends_on, '%Y-%m-%d') AS ends_on,
            o.description, o.status, a.name AS scout_name
     FROM opportunity AS o
     JOIN account AS a ON a.account_id = o.scout_id
     ORDER BY o.opportunity_id DESC`,
  );
  return rows;
}

export async function listFeedbackForWork(workId: string) {
  const id = Number(workId);
  if (!Number.isInteger(id)) return [];
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT f.feedback_id, f.strengths, f.improvements, f.recommendation, m.name AS mentor_name,
            DATE_FORMAT(f.written_at, '%Y-%m-%d %H:%i:%s') AS written_at
     FROM mentor_feedback AS f
     JOIN account AS m ON m.account_id = f.mentor_id
     WHERE f.work_id = ?
     ORDER BY f.written_at`,
    [id],
  );
  return rows;
}

export async function listFeedbackForCreator(creatorId: number) {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT f.feedback_id, f.mentor_id, w.work_id, w.title, m.name AS mentor_name,
            f.strengths, f.improvements, f.recommendation,
            IFNULL(fr.reply_text, '') AS reply_text,
            DATE_FORMAT(f.written_at, '%Y-%m-%d %H:%i:%s') AS written_at
     FROM mentor_feedback AS f
     JOIN creative_work AS w ON w.work_id = f.work_id
     JOIN account AS m ON m.account_id = f.mentor_id
     LEFT JOIN feedback_reply AS fr ON fr.feedback_id = f.feedback_id
     WHERE w.creator_id = ?
     ORDER BY f.written_at DESC`,
    [creatorId],
  );
  return rows;
}

export async function listMentorComments(mentorId: number) {
  await ensureCommentThreadColumns();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT c.comment_id, c.body, c.gif_url, w.work_id, w.title,
            DATE_FORMAT(c.created_at, '%Y-%m-%d %H:%i') AS created_at
     FROM comment AS c
     JOIN creative_work AS w ON w.work_id = c.work_id
     WHERE c.author_id = ? AND (c.channel IS NULL OR c.channel = 'comments')
     ORDER BY c.created_at DESC`,
    [mentorId],
  );
  return rows;
}

export async function listMentorNominations(mentorId: number) {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT n.nomination_id, n.status, n.reason, w.work_id, w.title,
            DATE_FORMAT(n.nominated_at, '%Y-%m-%d') AS nominated_at
     FROM nomination AS n
     JOIN creative_work AS w ON w.work_id = n.work_id
     WHERE n.mentor_id = ?
     ORDER BY n.nominated_at DESC`,
    [mentorId],
  );
  return rows;
}

export async function listMentorMessages(mentorId: number) {
  await ensureCycleSix();
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT m.message_id, m.body, a.account_id, a.name,
            DATE_FORMAT(m.sent_at, '%Y-%m-%d %H:%i') AS sent_at
     FROM direct_message AS m
     JOIN account AS a ON a.account_id = m.recipient_id
     WHERE m.sender_id = ?
     ORDER BY m.sent_at DESC`,
    [mentorId],
  );
  return rows;
}

export async function listMentorFeedback(mentorId: number) {
  const [rows] = await db().query<RowDataPacket[]>(
    `SELECT f.feedback_id, f.work_id, w.title, f.strengths, f.improvements, f.recommendation,
            DATE_FORMAT(f.written_at, '%Y-%m-%d %H:%i:%s') AS written_at
     FROM mentor_feedback AS f
     JOIN creative_work AS w ON w.work_id = f.work_id
     WHERE f.mentor_id = ?
     ORDER BY f.written_at DESC`,
    [mentorId],
  );
  return rows;
}

export type ProfileCard = {
  key: string;
  flag: string;
  title: string;
  href: string;
};

export function profileTabs(role: string) {
  if (role === "Mentor") {
    return [
      { id: "feedback", label: "Feedback" },
      { id: "nominations", label: "Nominations" },
      { id: "comments", label: "Comments" },
    ];
  }
  if (role === "Talent Scout") {
    return [
      { id: "opportunities", label: "Opportunities" },
      { id: "invitations", label: "Invitations" },
    ];
  }
  if (role === "Moderator") {
    return [
      { id: "cases", label: "Cases" },
      { id: "nominations", label: "Nominations" },
    ];
  }
  if (role === "Administrator") {
    return [
      { id: "actions", label: "Actions" },
      { id: "content", label: "Content" },
    ];
  }
  return [];
}

export async function profileStat(accountId: number, role: string) {
  if (role === "Mentor") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT COUNT(*) AS n FROM mentor_feedback WHERE mentor_id = ?`,
      [accountId],
    );
    return { label: rows[0]?.n === 1 ? "feedback" : "feedbacks", count: Number(rows[0]?.n || 0) };
  }
  if (role === "Talent Scout") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT COUNT(*) AS n FROM opportunity WHERE scout_id = ?`,
      [accountId],
    );
    return { label: rows[0]?.n === 1 ? "opportunity" : "opportunities", count: Number(rows[0]?.n || 0) };
  }
  if (role === "Moderator") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT COUNT(*) AS n FROM moderation_case WHERE moderator_id = ?`,
      [accountId],
    );
    return { label: rows[0]?.n === 1 ? "case" : "cases", count: Number(rows[0]?.n || 0) };
  }
  if (role === "Administrator") {
    await ensureCycleSix();
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT COUNT(*) AS n FROM staff_action WHERE account_id = ?`,
      [accountId],
    );
    return { label: rows[0]?.n === 1 ? "action" : "actions", count: Number(rows[0]?.n || 0) };
  }
  return { label: "posts", count: 0 };
}

export async function listProfileCards(accountId: number, role: string, tab: string): Promise<ProfileCard[]> {
  await ensureCommentThreadColumns();
  if (role === "Mentor" && tab === "nominations") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT n.nomination_id, n.status, w.work_id, w.title
       FROM nomination AS n
       JOIN creative_work AS w ON w.work_id = n.work_id
       WHERE n.mentor_id = ?
       ORDER BY n.nominated_at DESC`,
      [accountId],
    );
    return rows.map((row) => ({
      key: `nomination-${row.nomination_id}`,
      flag: String(row.status),
      title: String(row.title),
      href: `/creator/desk/${row.work_id}`,
    }));
  }
  if (role === "Mentor" && tab === "comments") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT c.comment_id, w.work_id, w.title
       FROM comment AS c
       JOIN creative_work AS w ON w.work_id = c.work_id
       WHERE c.author_id = ? AND (c.channel IS NULL OR c.channel = 'comments')
       ORDER BY c.created_at DESC
       LIMIT 30`,
      [accountId],
    );
    return rows.map((row) => ({
      key: `comment-${row.comment_id}`,
      flag: "Comment",
      title: String(row.title),
      href: `/creator/desk/${row.work_id}`,
    }));
  }
  if (role === "Mentor") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT f.feedback_id, w.work_id, w.title, IFNULL(c.likes, 0) AS likes
       FROM mentor_feedback AS f
       JOIN creative_work AS w ON w.work_id = f.work_id
       LEFT JOIN comment AS c ON c.feedback_id = f.feedback_id AND c.parent_comment_id IS NULL
       WHERE f.mentor_id = ?
       ORDER BY f.written_at DESC
       LIMIT 30`,
      [accountId],
    );
    return rows.map((row) => ({
      key: `feedback-${row.feedback_id}`,
      flag: Number(row.likes) === 1 ? "1 like" : `${row.likes} likes`,
      title: String(row.title),
      href: `/creator/desk/${row.work_id}?talk=feedbacks`,
    }));
  }
  if (role === "Talent Scout" && tab === "invitations") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT i.invitation_id, i.status, a.account_id, a.name, o.title
       FROM invitation AS i
       JOIN opportunity AS o ON o.opportunity_id = i.opportunity_id
       JOIN account AS a ON a.account_id = i.creator_id
       WHERE o.scout_id = ?
       ORDER BY i.invited_at DESC`,
      [accountId],
    );
    return rows.map((row) => ({
      key: `invite-${row.invitation_id}`,
      flag: `${row.status} · ${row.title}`,
      title: String(row.name),
      href: `/profile/${row.account_id}`,
    }));
  }
  if (role === "Talent Scout") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT opportunity_id, title, IFNULL(status, 'open') AS status
       FROM opportunity
       WHERE scout_id = ?
       ORDER BY starts_on DESC`,
      [accountId],
    );
    return rows.map((row) => ({
      key: `opportunity-${row.opportunity_id}`,
      flag: String(row.status),
      title: String(row.title),
      href: `/opportunities/${row.opportunity_id}`,
    }));
  }
  if (role === "Moderator" && tab === "nominations") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT n.nomination_id, n.status, w.work_id, w.title
       FROM nomination AS n
       JOIN creative_work AS w ON w.work_id = n.work_id
       WHERE n.moderator_id = ?
       ORDER BY IFNULL(n.decided_at, n.nominated_at) DESC`,
      [accountId],
    );
    return rows.map((row) => ({
      key: `nomination-${row.nomination_id}`,
      flag: String(row.status),
      title: String(row.title),
      href: `/creator/desk/${row.work_id}`,
    }));
  }
  if (role === "Moderator") {
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT mc.case_id, mc.action_taken, w.work_id, w.title
       FROM moderation_case AS mc
       JOIN work_report AS wr ON wr.report_id = mc.report_id
       JOIN creative_work AS w ON w.work_id = wr.work_id
       WHERE mc.moderator_id = ?
       ORDER BY mc.recorded_at DESC`,
      [accountId],
    );
    return rows.map((row) => ({
      key: `case-${row.case_id}`,
      flag: String(row.action_taken),
      title: String(row.title),
      href: `/creator/desk/${row.work_id}`,
    }));
  }
  if (role === "Administrator") {
    await ensureCycleSix();
    const [rows] = await db().query<RowDataPacket[]>(
      `SELECT action_id, kind, summary, IFNULL(href, '/administrator/desk') AS href
       FROM staff_action
       WHERE account_id = ? AND (? = 'actions' OR kind = 'content')
       ORDER BY acted_at DESC
       LIMIT 30`,
      [accountId, tab === "content" ? "content" : "actions"],
    );
    return rows.map((row) => ({
      key: `action-${row.action_id}`,
      flag: String(row.kind),
      title: String(row.summary),
      href: String(row.href || "/administrator/desk"),
    }));
  }
  return [];
}

const dbRoles = ["Creator", "Mentor", "Talent Scout", "Moderator", "Administrator"] as const;

export async function saveRoleAccount(input: {
  name: string;
  email: string;
  role: (typeof dbRoles)[number];
  password: string;
}) {
  const hash = await bcrypt.hash(input.password, 10);
  await db().query(
    `INSERT INTO account (name, email, role, status, password_hash)
     VALUES (?, ?, ?, 'active', ?)
     ON DUPLICATE KEY UPDATE
       name = VALUES(name),
       role = VALUES(role),
       status = 'active',
       password_hash = VALUES(password_hash)`,
    [input.name, input.email.trim().toLowerCase(), input.role, hash],
  );
}
