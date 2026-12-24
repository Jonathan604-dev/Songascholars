// AI practice and the lesson helper (tables from sql/009_ai_practice.sql).
import type { QueryExecutor } from "../config/database.js";
import type { AuthenticatedRequestUser } from "../types/index.js";
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  TooManyRequestsError,
  ValidationError,
} from "../utils/errors.js";
import { installed, orIfNotInstalled } from "../utils/missing-table.js";
import { askAi, isAiConfigured, type AiRequest } from "./ai-client.js";
import {
  chatTurnSchema,
  feedbackPrompt,
  feedbackSchema,
  helperPrompt,
  hidePersonalDetails,
  practicePrompt,
  type PracticeFeedback,
  type ScenarioText,
} from "./ai-prompts.js";
import { writeCourseAudit } from "./course-review.service.js";
import { assertManages, managedPrograms } from "./guidance.service.js";
import { getDeps, listMaterials } from "./learning.service.js";
import { notifyUsers } from "./notifications.service.js";
import { broadcastInvalidation } from "./realtime.service.js";
import type { z } from "zod/v4";

type Query = QueryExecutor["query"];
type User = AuthenticatedRequestUser;

const TODAY_SQL = "(NOW() AT TIME ZONE 'Africa/Kigali')::date";
const MAX_STUDENT_MESSAGES = 30;
const MIN_MESSAGES_FOR_FEEDBACK = 2;
const MAX_LESSON_CHARS = 60_000;
const DECLINED = "I can't help with that. Let's go back to what we were working on.";

const isStudent = (user: User) => user.role === "applicant" || user.role === "participant";

function assertStudent(user: User): void {
  if (!isStudent(user)) throw new ForbiddenError("This page is for students");
}

/** Tells open pages to load again: all students after staff change something. */
function announceToStudents(): void {
  broadcastInvalidation({
    rooms: ["role:applicant", "role:participant"],
    entity: "practice",
    scope: "role",
  });
}

/** The same student may have the page open on a phone and on a computer. */
function announceTo(userId: string): void {
  broadcastInvalidation({ rooms: [`user:${userId}`], entity: "practice", scope: "user" });
}

// ---------------------------------------------------------------------------
// Who may use the AI, and how much
// ---------------------------------------------------------------------------
interface AiAccess {
  id: string;
  name: string;
  daily_limit: number;
  used: number;
  monthly_limit: number;
  used_by_program: number;
}

/** Programs where this student may use the AI. An unknown age counts as under 18. */
async function loadAccess(query: Query, userId: string): Promise<AiAccess[]> {
  const res = await query<AiAccess>(
    `SELECT DISTINCT p.id, p.name, s.daily_limit, s.monthly_limit,
            COALESCE((SELECT SUM(a.messages) FROM ai_usage a
                      WHERE a.program_id = p.id
                        AND a.day >= DATE_TRUNC('month', ${TODAY_SQL})), 0)::int AS used_by_program,
            COALESCE((SELECT a.messages FROM ai_usage a
                      WHERE a.user_id = u.id AND a.program_id = p.id AND a.day = ${TODAY_SQL}), 0) AS used
     FROM users u
     INNER JOIN enrollments e ON e.participant_id = u.id AND e.status IN ('active', 'completed')
     INNER JOIN cohorts c ON c.id = e.cohort_id
     INNER JOIN program_activities pa ON pa.id = c.activity_id
     INNER JOIN programs p ON p.id = pa.program_id
     INNER JOIN ai_program_settings s ON s.program_id = p.id AND s.enabled
     WHERE u.id = $1
       AND (s.allow_minors OR u.date_of_birth <= CURRENT_DATE - INTERVAL '18 years')
     ORDER BY p.name`,
    [userId]
  );
  return res.rows;
}

function limitsOf(access: AiAccess) {
  const today = access.daily_limit - Number(access.used);
  const month = access.monthly_limit - Number(access.used_by_program);
  return {
    messagesLeft: Math.max(0, Math.min(today, month)),
    /** Which limit is used up, so the student knows when to come back. */
    limitReached: month <= 0 ? ("month" as const) : today <= 0 ? ("day" as const) : null,
  };
}

type ClosedReason = "no_course" | "not_open" | "no_birth_date" | "under_18";

/** Why a student cannot use the AI now, so the page can say what to do. */
async function whyClosed(query: Query, userId: string): Promise<ClosedReason> {
  const res = await orIfNotInstalled(
    query<{ enabled: boolean | null; has_birth_date: boolean }>(
      `SELECT s.enabled, u.date_of_birth IS NOT NULL AS has_birth_date
       FROM users u
       INNER JOIN enrollments e ON e.participant_id = u.id AND e.status IN ('active', 'completed')
       INNER JOIN cohorts c ON c.id = e.cohort_id
       INNER JOIN program_activities pa ON pa.id = c.activity_id
       LEFT JOIN ai_program_settings s ON s.program_id = pa.program_id
       WHERE u.id = $1`,
      [userId]
    ),
    null
  );
  if (!res) return "not_open";
  if (res.rows.length === 0) return "no_course";
  if (!isAiConfigured() || !res.rows.some((r) => r.enabled)) return "not_open";
  return res.rows[0]!.has_birth_date ? "under_18" : "no_birth_date";
}

async function assertAccess(query: Query, userId: string, programId: string): Promise<void> {
  const access = await installed(loadAccess(query, userId));
  if (!access.some((a) => a.id === programId)) {
    throw new ForbiddenError("The AI is not available for you in this program");
  }
}

/** Counts the message before it is sent, so many messages at once cannot pass the limit. */
async function claimMessage(
  query: Query,
  userId: string,
  programId: string,
  ignoreDailyLimit: boolean
): Promise<void> {
  const res = await query(
    `INSERT INTO ai_usage (user_id, program_id, day, messages)
     SELECT $1, s.program_id, ${TODAY_SQL}, 1 FROM ai_program_settings s
     WHERE s.program_id = $2
       AND (SELECT COALESCE(SUM(a.messages), 0) FROM ai_usage a
            WHERE a.program_id = s.program_id
              AND a.day >= DATE_TRUNC('month', ${TODAY_SQL})) < s.monthly_limit
     ON CONFLICT (user_id, program_id, day) DO UPDATE SET messages = ai_usage.messages + 1
     WHERE $3::boolean OR ai_usage.messages < (SELECT s2.daily_limit FROM ai_program_settings s2
                                WHERE s2.program_id = ai_usage.program_id)
     RETURNING messages`,
    [userId, programId, ignoreDailyLimit]
  );
  if (res.rows.length === 0) {
    const access = (await loadAccess(query, userId)).find((a) => a.id === programId);
    throw new TooManyRequestsError(
      access && limitsOf(access).limitReached === "month"
        ? "Your program has used all AI messages for this month. Please come back next month."
        : "You have used all AI messages for today. Please come back tomorrow."
    );
  }
}

async function askCounted<S extends z.ZodType>(
  query: Query,
  user: User,
  programId: string,
  request: AiRequest<S>,
  ignoreDailyLimit = false
): Promise<z.infer<S> | null> {
  await claimMessage(query, user.id, programId, ignoreDailyLimit);
  try {
    const result = await askAi(request);
    await query(
      `UPDATE ai_usage SET input_tokens = input_tokens + $3, output_tokens = output_tokens + $4
       WHERE user_id = $1 AND program_id = $2 AND day = ${TODAY_SQL}`,
      [user.id, programId, result.inputTokens, result.outputTokens]
    );
    return result.output;
  } catch (err) {
    await query(
      `UPDATE ai_usage SET messages = GREATEST(messages - 1, 0)
       WHERE user_id = $1 AND program_id = $2 AND day = ${TODAY_SQL}`,
      [user.id, programId]
    );
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Conversations
// ---------------------------------------------------------------------------
interface ConversationRow {
  id: string;
  user_id: string;
  program_id: string;
  kind: "practice" | "helper";
  scenario_id: string | null;
  lesson_id: string | null;
  title: string;
  status: "open" | "finished";
  feedback_json: PracticeFeedback | null;
  concern: boolean;
}
interface MessageRow {
  role: "student" | "ai";
  content: string;
}

async function loadConversation(query: Query, id: string): Promise<ConversationRow> {
  const res = await installed(
    query<ConversationRow>("SELECT * FROM ai_conversations WHERE id = $1", [id])
  );
  if (!res.rows[0]) throw new NotFoundError("Conversation not found");
  return res.rows[0];
}

async function loadOwn(query: Query, user: User, id: string, kind: ConversationRow["kind"]) {
  assertStudent(user);
  const conversation = await loadConversation(query, id);
  if (conversation.user_id !== user.id || conversation.kind !== kind) {
    throw new NotFoundError("Conversation not found");
  }
  if (conversation.status !== "open") throw new ConflictError("This practice is finished.");
  await assertAccess(query, user.id, conversation.program_id);
  return conversation;
}

async function loadMessages(query: Query, id: string): Promise<MessageRow[]> {
  const res = await query<MessageRow>(
    "SELECT role, content FROM ai_messages WHERE conversation_id = $1 ORDER BY id",
    [id]
  );
  return res.rows;
}

async function loadNames(query: Query, userId: string): Promise<string[]> {
  const res = await query<{ first_name: string; last_name: string }>(
    "SELECT first_name, last_name FROM users WHERE id = $1",
    [userId]
  );
  return res.rows.flatMap((r) => [r.first_name, r.last_name]);
}

/** The first message must come from the student, but in a practice the AI speaks first. */
function toAiMessages(history: MessageRow[], names: string[]): AiRequest<never>["messages"] {
  const messages = history.map((m) => ({
    role: m.role === "ai" ? ("assistant" as const) : ("user" as const),
    content: m.role === "ai" ? m.content : hidePersonalDetails(m.content, names),
  }));
  return messages[0]?.role === "assistant"
    ? [{ role: "user", content: "(The practice starts now.)" }, ...messages]
    : messages;
}

async function raiseConcern(query: Query, conversation: ConversationRow): Promise<void> {
  const flagged = await query(
    `UPDATE ai_conversations
     SET concern = TRUE, concern_reviewed_at = NULL, concern_reviewed_by = NULL
     WHERE id = $1 AND (NOT concern OR concern_reviewed_at IS NOT NULL) RETURNING id`,
    [conversation.id]
  );
  if (flagged.rows.length === 0) return;
  const staff = await query<{ id: string }>(
    `SELECT u.id FROM users u
     INNER JOIN program_staff_assignments s ON s.user_id = u.id AND s.program_id = $1
     WHERE u.status = 'active' AND u.role IN ('coordinator', 'manager')`,
    [conversation.program_id]
  );
  // No details here: notifications can show on a screen that others see.
  await notifyUsers(query, staff.rows.map((s) => s.id), {
    title: "A student may need help",
    body: "The AI noticed a message that needs your attention today. Open AI Practice to read it.",
    category: "safeguarding",
    link: "/coordinator/ai-practice",
  });
}

async function answer(
  query: Query,
  user: User,
  conversation: ConversationRow,
  system: string,
  text: string
) {
  const history = await loadMessages(query, conversation.id);
  if (history.filter((m) => m.role === "student").length >= MAX_STUDENT_MESSAGES) {
    throw new ConflictError(
      conversation.kind === "practice"
        ? "This practice is long enough. Finish it to get your feedback."
        : "This chat is long enough. Please start a new one."
    );
  }
  const names = await loadNames(query, user.id);
  const turn = await askCounted(query, user, conversation.program_id, {
    system,
    messages: toAiMessages([...history, { role: "student", content: text }], names),
    schema: chatTurnSchema,
  });
  const reply = turn?.reply.trim() || DECLINED;
  // Nothing is added after the feedback, even if it was asked for on another device meanwhile.
  const saved = await query(
    `WITH touched AS (
       UPDATE ai_conversations SET updated_at = NOW() WHERE id = $1 AND status = 'open' RETURNING id
     )
     INSERT INTO ai_messages (conversation_id, role, content)
     SELECT touched.id, m.role, m.content
     FROM touched,
          (VALUES (1, 'student', $2::text), (2, 'ai', $3::text)) AS m(position, role, content)
     ORDER BY m.position
     RETURNING id`,
    [conversation.id, text, reply]
  );
  if (turn?.concern) await raiseConcern(query, conversation);
  if (saved.rows.length === 0) throw new ConflictError("This practice is finished.");
  return { conversationId: conversation.id, reply, concern: turn?.concern ?? false };
}

// ---------------------------------------------------------------------------
// Students
// ---------------------------------------------------------------------------
export async function getMyAi(user: User) {
  assertStudent(user);
  const { query } = getDeps();
  const access = isAiConfigured() ? await orIfNotInstalled(loadAccess(query, user.id), []) : [];
  const programIds = access.map((a) => a.id);
  const loaded = await orIfNotInstalled(Promise.all([
    query<Record<string, unknown>>(
      `SELECT id, program_id, title, situation, criteria_json FROM practice_scenarios
       WHERE status = 'published' AND program_id = ANY($1::uuid[]) ORDER BY created_at`,
      [programIds]
    ),
    // Past practice stays readable when the AI is off. One without an own message has not begun.
    query<Record<string, unknown>>(
      `SELECT a.id, a.scenario_id, a.program_id, a.title, a.status, a.feedback_json, a.updated_at,
              COUNT(*) FILTER (WHERE a.status = 'finished') OVER ()::int AS finished,
              COUNT(*) FILTER (WHERE a.status = 'open') OVER ()::int AS unfinished
       FROM ai_conversations a
       WHERE a.user_id = $1 AND a.kind = 'practice'
         AND EXISTS (SELECT 1 FROM ai_messages m
                     WHERE m.conversation_id = a.id AND m.role = 'student')
       ORDER BY a.updated_at DESC LIMIT 100`,
      [user.id]
    ),
  ]), null);
  const history = loaded?.[1].rows ?? [];
  return {
    available: access.length > 0,
    reason: access.length > 0 ? null : await whyClosed(query, user.id),
    programs: access.map((a) => ({ id: a.id, name: a.name, ...limitsOf(a) })),
    totals: {
      finished: Number(history[0]?.finished ?? 0),
      unfinished: Number(history[0]?.unfinished ?? 0),
    },
    scenarios: (loaded?.[0].rows ?? []).map((s) => ({
      id: s.id,
      programId: s.program_id,
      title: s.title,
      situation: s.situation,
      criteria: s.criteria_json,
    })),
    history: history.map((h) => {
      const skills = (h.feedback_json as PracticeFeedback | null)?.criteria ?? [];
      return {
        id: h.id,
        scenarioId: h.scenario_id,
        title: h.title,
        status: h.status,
        updatedAt: h.updated_at,
        skillsDone: skills.filter((c) => c.result === "met").length,
        skills: skills.length,
        canContinue:
          h.status === "open" &&
          h.scenario_id !== null &&
          programIds.includes(String(h.program_id)),
      };
    }),
  };
}

interface ScenarioRow {
  id: string;
  program_id: string;
  title: string;
  situation: string;
  ai_role: string;
  opening_line: string;
  criteria_json: string[];
  status: string;
  updated_at: Date | string;
}

async function loadScenario(query: Query, id: string | null): Promise<ScenarioRow> {
  const res = await installed(
    query<ScenarioRow>("SELECT * FROM practice_scenarios WHERE id = $1", [id])
  );
  if (!res.rows[0]) throw new NotFoundError("This practice is no longer available");
  return res.rows[0];
}

const scenarioText = (s: ScenarioRow): ScenarioText => ({
  title: s.title,
  situation: s.situation,
  aiRole: s.ai_role,
  criteria: s.criteria_json,
});

export async function startPractice(user: User, scenarioId: string) {
  assertStudent(user);
  const { query, transaction } = getDeps();
  const scenario = await loadScenario(query, scenarioId);
  if (scenario.status !== "published") throw new NotFoundError("This practice is no longer available");
  await assertAccess(query, user.id, scenario.program_id);
  // Opening the same practice again must not leave empty chats behind.
  const unused = await query<{ id: string }>(
    `SELECT a.id FROM ai_conversations a
     WHERE a.user_id = $1 AND a.scenario_id = $2 AND a.kind = 'practice' AND a.status = 'open'
       AND a.created_at >= $3::timestamptz
       AND NOT EXISTS (SELECT 1 FROM ai_messages m
                       WHERE m.conversation_id = a.id AND m.role = 'student')
     ORDER BY a.created_at DESC LIMIT 1`,
    // After staff change the practice, its first line may be different.
    [user.id, scenario.id, scenario.updated_at]
  );
  if (unused.rows[0]) return { id: unused.rows[0].id };
  // The opening line is written by staff, so starting a practice costs nothing.
  return transaction(async (tx) => {
    const created = await tx.query<{ id: string }>(
      `INSERT INTO ai_conversations (user_id, program_id, kind, scenario_id, title)
       VALUES ($1, $2, 'practice', $3, $4) RETURNING id`,
      [user.id, scenario.program_id, scenario.id, scenario.title]
    );
    const id = created.rows[0]!.id;
    await tx.query(
      "INSERT INTO ai_messages (conversation_id, role, content) VALUES ($1, 'ai', $2)",
      [id, scenario.opening_line]
    );
    return { id };
  });
}

export async function sendPracticeMessage(user: User, id: string, text: string) {
  const { query } = getDeps();
  const conversation = await loadOwn(query, user, id, "practice");
  const scenario = await loadScenario(query, conversation.scenario_id);
  const result = await answer(
    query,
    user,
    conversation,
    practicePrompt(scenarioText(scenario)),
    text
  );
  announceTo(user.id);
  return result;
}

export async function finishPractice(user: User, id: string) {
  const { query } = getDeps();
  const conversation = await loadOwn(query, user, id, "practice");
  const scenario = await loadScenario(query, conversation.scenario_id);
  const [history, names] = await Promise.all([
    loadMessages(query, id),
    loadNames(query, user.id),
  ]);
  if (history.filter((m) => m.role === "student").length < MIN_MESSAGES_FOR_FEEDBACK) {
    throw new ValidationError("Send at least 2 messages before you ask for feedback.");
  }
  const transcript = history
    .map((m) =>
      m.role === "ai"
        ? `AI partner: ${m.content}`
        : `Student: ${hidePersonalDetails(m.content, names)}`
    )
    .join("\n\n");
  const feedback = await askCounted(query, user, conversation.program_id, {
    system: feedbackPrompt(scenarioText(scenario)),
    messages: [{ role: "user", content: `<conversation>\n${transcript}\n</conversation>` }],
    schema: feedbackSchema,
    // Someone who used the last message of the day still gets the feedback they worked for.
  }, true);
  if (!feedback) {
    throw new AppError("Feedback is not possible for this practice.", 422, "AI_DECLINED");
  }
  const saved = await query(
    `UPDATE ai_conversations SET status = 'finished', feedback_json = $2::jsonb, updated_at = NOW()
     WHERE id = $1 AND status = 'open' RETURNING id`,
    [id, JSON.stringify(feedback)]
  );
  if (saved.rows.length === 0) throw new ConflictError("This practice is finished.");
  announceTo(user.id);
  return { feedback };
}

/** What the student needs on the screen while practising, and what they can still do. */
async function practiceState(
  query: Query,
  user: User,
  conversation: ConversationRow,
  messages: MessageRow[]
) {
  const [scenarios, programs] = await Promise.all([
    query<ScenarioRow>("SELECT * FROM practice_scenarios WHERE id = $1", [conversation.scenario_id]),
    isAiConfigured() ? loadAccess(query, user.id) : [],
  ]);
  const scenario = scenarios.rows[0];
  const access = programs.find((p) => p.id === conversation.program_id);
  const sent = messages.filter((m) => m.role === "student").length;
  return {
    situation: scenario?.situation ?? null,
    criteria: scenario?.criteria_json ?? [],
    /** Set when the student can start this practice again. */
    scenarioId: scenario?.status === "published" && access ? scenario.id : null,
    canContinue: conversation.status === "open" && Boolean(scenario && access),
    chatLeft: Math.max(0, MAX_STUDENT_MESSAGES - sent),
    messagesLeft: access ? limitsOf(access).messagesLeft : 0,
    limitReached: access ? limitsOf(access).limitReached : null,
  };
}

/** Students read their own conversations. Staff only read the ones marked as a concern. */
export async function getConversation(user: User, id: string) {
  const { query } = getDeps();
  const conversation = await loadConversation(query, id);
  if (isStudent(user)) {
    if (conversation.user_id !== user.id) throw new NotFoundError("Conversation not found");
  } else {
    if (!conversation.concern) throw new NotFoundError("Conversation not found");
    assertManages(user, conversation.program_id);
  }
  const messages = await loadMessages(query, id);
  return {
    id: conversation.id,
    title: conversation.title,
    status: conversation.status,
    feedback: conversation.feedback_json,
    concern: conversation.concern,
    messages,
    ...(isStudent(user) && conversation.kind === "practice"
      ? { practice: await practiceState(query, user, conversation, messages) }
      : {}),
  };
}

/** Uses only what this student can already open, so a locked lesson stays locked. */
export async function askLessonHelper(
  user: User,
  input: { cohortId: string; lessonId: string; conversationId?: string; message: string }
) {
  assertStudent(user);
  const { query } = getDeps();
  const program = await query<{ program_id: string }>(
    `SELECT pa.program_id FROM cohorts c
     INNER JOIN program_activities pa ON pa.id = c.activity_id WHERE c.id = $1`,
    [input.cohortId]
  );
  const programId = program.rows[0]?.program_id;
  if (!programId) throw new NotFoundError("Course classroom not found");
  await assertAccess(query, user.id, programId);

  const lessons = (await listMaterials(user, input.cohortId)) as Array<Record<string, unknown>>;
  const lesson = lessons.find((l) => l.id === input.lessonId);
  if (!lesson) throw new NotFoundError("Lesson not found");
  if (lesson.is_locked) throw new ForbiddenError("This lesson is still locked");
  const text = [
    lesson.description,
    lesson.content_markdown,
    lesson.practical_instructions,
    lesson.video_transcript,
  ]
    .map((part) => String(part ?? "").trim())
    .filter(Boolean)
    .join("\n\n");
  if (text.length < 80) {
    throw new ConflictError("This lesson has no text, so the helper cannot answer questions about it.");
  }
  if (text.length > MAX_LESSON_CHARS) {
    throw new ConflictError("This lesson is too long for the study helper.");
  }

  let conversation: ConversationRow;
  if (input.conversationId) {
    conversation = await loadOwn(query, user, input.conversationId, "helper");
    if (conversation.lesson_id !== input.lessonId) throw new NotFoundError("Conversation not found");
  } else {
    const created = await query<ConversationRow>(
      `INSERT INTO ai_conversations (user_id, program_id, kind, lesson_id, title)
       VALUES ($1, $2, 'helper', $3, $4) RETURNING *`,
      [user.id, programId, input.lessonId, String(lesson.title)]
    );
    conversation = created.rows[0]!;
  }
  const system = helperPrompt({ title: String(lesson.title), text });
  return answer(query, user, conversation, system, input.message);
}

// ---------------------------------------------------------------------------
// Staff
// ---------------------------------------------------------------------------
export async function getAiSetup(user: User) {
  const programIds = managedPrograms(user);
  const { query } = getDeps();
  const programs = await query<{ id: string; name: string }>(
    `SELECT id, name FROM programs
     WHERE $1::uuid[] IS NULL OR id = ANY($1::uuid[]) ORDER BY name`,
    [programIds]
  );
  const loaded = await orIfNotInstalled(
    Promise.all([
      query<Record<string, unknown>>(
        `SELECT p.id AS program_id, COALESCE(s.enabled, FALSE) AS enabled,
                COALESCE(s.allow_minors, FALSE) AS allow_minors,
                COALESCE(s.daily_limit, 30) AS daily_limit,
                COALESCE(s.monthly_limit, 3000) AS monthly_limit,
                u.messages, u.students
         FROM programs p
         LEFT JOIN ai_program_settings s ON s.program_id = p.id
         CROSS JOIN LATERAL (
           SELECT COALESCE(SUM(a.messages), 0)::int AS messages,
                  COUNT(DISTINCT a.user_id)::int AS students
           FROM ai_usage a
           WHERE a.program_id = p.id AND a.day >= DATE_TRUNC('month', ${TODAY_SQL})
         ) u
         WHERE $1::uuid[] IS NULL OR p.id = ANY($1::uuid[])`,
        [programIds]
      ),
      query<ScenarioRow>(
        `SELECT * FROM practice_scenarios
         WHERE $1::uuid[] IS NULL OR program_id = ANY($1::uuid[]) ORDER BY created_at`,
        [programIds]
      ),
      query<Record<string, unknown>>(
        `SELECT a.id, a.program_id, a.title, a.updated_at, a.concern_reviewed_at,
                u.id AS student_id, CONCAT(u.first_name, ' ', u.last_name) AS student_name
         FROM ai_conversations a INNER JOIN users u ON u.id = a.user_id
         WHERE a.concern AND ($1::uuid[] IS NULL OR a.program_id = ANY($1::uuid[]))
         ORDER BY (a.concern_reviewed_at IS NULL) DESC, a.updated_at DESC LIMIT 100`,
        [programIds]
      ),
    ]),
    null
  );
  return {
    available: loaded !== null,
    connected: isAiConfigured(),
    programs: programs.rows,
    settings: (loaded?.[0].rows ?? []).map((s) => ({
      programId: s.program_id,
      enabled: s.enabled,
      allowMinors: s.allow_minors,
      dailyLimit: s.daily_limit,
      monthlyLimit: s.monthly_limit,
      messagesThisMonth: s.messages,
      studentsThisMonth: s.students,
    })),
    scenarios: (loaded?.[1].rows ?? []).map((s) => ({
      id: s.id,
      programId: s.program_id,
      title: s.title,
      situation: s.situation,
      aiRole: s.ai_role,
      openingLine: s.opening_line,
      criteria: s.criteria_json,
      status: s.status,
    })),
    concerns: (loaded?.[2].rows ?? []).map((c) => ({
      id: c.id,
      programId: c.program_id,
      title: c.title,
      studentId: c.student_id,
      studentName: String(c.student_name).trim(),
      updatedAt: c.updated_at,
      reviewed: c.concern_reviewed_at !== null,
    })),
  };
}

export interface AiSettingsInput {
  enabled: boolean;
  allowMinors: boolean;
  dailyLimit: number;
  monthlyLimit: number;
}

export async function saveAiSettings(user: User, programId: string, input: AiSettingsInput) {
  assertManages(user, programId);
  const { query } = getDeps();
  await installed(
    query(
      `INSERT INTO ai_program_settings
         (program_id, enabled, allow_minors, daily_limit, monthly_limit, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (program_id) DO UPDATE
       SET enabled = EXCLUDED.enabled, allow_minors = EXCLUDED.allow_minors,
           daily_limit = EXCLUDED.daily_limit, monthly_limit = EXCLUDED.monthly_limit,
           updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [programId, input.enabled, input.allowMinors, input.dailyLimit, input.monthlyLimit, user.id]
    )
  );
  await writeCourseAudit(
    query,
    user.id,
    "ai_settings_saved",
    programId,
    `AI for students ${input.enabled ? "on" : "off"}, under 18 ${input.allowMinors ? "allowed" : "not allowed"}`
  );
  announceToStudents();
  return { programId };
}

export interface ScenarioInput {
  programId: string;
  title: string;
  situation: string;
  aiRole: string;
  openingLine: string;
  criteria: string[];
  status: "draft" | "published";
}

export async function saveScenario(user: User, id: string | null, input: ScenarioInput) {
  assertManages(user, input.programId);
  const { query } = getDeps();
  const values = [
    input.programId,
    input.title,
    input.situation,
    input.aiRole,
    input.openingLine,
    JSON.stringify(input.criteria),
    input.status,
  ];
  const saved = await installed(
    id
      ? query<{ id: string }>(
          `UPDATE practice_scenarios
           SET title = $2, situation = $3, ai_role = $4, opening_line = $5,
               criteria_json = $6::jsonb, status = $7, updated_at = NOW()
           WHERE program_id = $1 AND id = $8 RETURNING id`,
          [...values, id]
        )
      : query<{ id: string }>(
          `INSERT INTO practice_scenarios
             (program_id, title, situation, ai_role, opening_line, criteria_json, status, created_by)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8) RETURNING id`,
          [...values, user.id]
        )
  );
  if (!saved.rows[0]) throw new NotFoundError("Practice not found");
  announceToStudents();
  return { id: saved.rows[0].id };
}

export async function deleteScenario(user: User, id: string) {
  const { query } = getDeps();
  const scenario = await loadScenario(query, id);
  assertManages(user, scenario.program_id);
  await query("DELETE FROM practice_scenarios WHERE id = $1", [id]);
  announceToStudents();
  return { id };
}

export async function markConcernReviewed(user: User, id: string) {
  const { query } = getDeps();
  const conversation = await loadConversation(query, id);
  if (!conversation.concern) throw new NotFoundError("Conversation not found");
  assertManages(user, conversation.program_id);
  await query(
    `UPDATE ai_conversations SET concern_reviewed_at = NOW(), concern_reviewed_by = $2
     WHERE id = $1`,
    [id, user.id]
  );
  return { id };
}
