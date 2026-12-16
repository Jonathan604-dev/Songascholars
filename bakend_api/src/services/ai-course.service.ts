import { z } from "zod";
import { AppError, ValidationError } from "../utils/errors.js";

export type CourseAiMode =
  | "full_course"
  | "chapters"
  | "lesson_content"
  | "quiz_questions"
  | "assignment";

export interface GenerateCourseAiInput {
  mode: CourseAiMode;
  programName: string;
  topic: string;
  level?: string;
  durationLabel?: string;
  moduleCount?: number;
  notes?: string;
  chapterTitle?: string;
  lessonTitle?: string;
  questionCount?: number;
}

const fullCourseSchema = z.object({
  courseInfo: z.object({
    title: z.string().min(2),
    subtitle: z.string().optional().default(""),
    category: z.string().optional().default("Skills Development"),
    summary: z.string().min(5),
    description: z.string().min(10),
    level: z.enum(["beginner", "intermediate", "advanced"]).optional().default("beginner"),
    durationLabel: z.string().optional().default("6 Weeks"),
    estimatedHours: z.number().optional().default(18),
    targetAudience: z.string().optional().default(""),
    learningObjectives: z.array(z.string()).optional().default([]),
    skills: z.array(z.string()).optional().default([]),
    prerequisites: z.array(z.string()).optional().default([]),
    tags: z.array(z.string()).optional().default([]),
  }),
  chapters: z
    .array(
      z.object({
        title: z.string().min(2),
        description: z.string().optional().default(""),
        learningObjectives: z.array(z.string()).optional().default([]),
      })
    )
    .min(1),
  lessons: z
    .array(
      z.object({
        chapterIndex: z.number().int().min(0),
        title: z.string().min(2),
        type: z
          .enum(["video", "text", "practical", "slides", "document"])
          .optional()
          .default("video"),
        durationMinutes: z.number().int().min(5).max(180).optional().default(20),
        description: z.string().optional().default(""),
        contentMarkdown: z.string().optional().default(""),
        practicalInstructions: z.string().optional().default(""),
        videoTranscript: z.string().optional().default(""),
      })
    )
    .optional()
    .default([]),
  quizzes: z
    .array(
      z.object({
        chapterIndex: z.number().int().min(0),
        title: z.string().min(2),
        description: z.string().optional().default(""),
        timeLimitMinutes: z.number().int().min(5).max(120).optional().default(15),
        passingScore: z.number().int().min(1).max(100).optional().default(70),
        maxAttempts: z.number().int().min(1).max(10).optional().default(3),
        questions: z
          .array(
            z.object({
              type: z
                .enum([
                  "multiple_choice",
                  "multi_select",
                  "true_false",
                  "fill_blank",
                  "short_answer",
                ])
                .optional()
                .default("multiple_choice"),
              prompt: z.string().min(2),
              options: z.array(z.string()).optional().default([]),
              correctIndex: z.number().int().min(0).optional().default(0),
              correctIndices: z.array(z.number().int().min(0)).optional().default([0]),
              acceptedAnswer: z.string().optional().default(""),
              marks: z.number().min(1).optional().default(1),
              explanation: z.string().optional().default(""),
            })
          )
          .min(1),
      })
    )
    .optional()
    .default([]),
  assignments: z
    .array(
      z.object({
        chapterIndex: z.number().int().min(0),
        title: z.string().min(2),
        assignmentType: z.string().optional().default("practical"),
        description: z.string().optional().default(""),
        instructions: z.string().optional().default(""),
        maxScore: z.number().int().min(1).optional().default(100),
        passingScore: z.number().int().min(0).optional().default(60),
        submissionFormat: z.string().optional().default("text_or_file"),
        rubric: z
          .array(
            z.object({
              criterion: z.string().min(1),
              maxMarks: z.number().min(1),
            })
          )
          .optional()
          .default([]),
      })
    )
    .optional()
    .default([]),
  completionRules: z
    .object({
      minOverallScore: z.number().int().min(0).max(100).optional().default(70),
      requireAllLessons: z.boolean().optional().default(true),
      requireQuizzes: z.boolean().optional().default(true),
      requireAssignments: z.boolean().optional().default(true),
    })
    .optional(),
});

const chaptersOnlySchema = z.object({
  chapters: z
    .array(
      z.object({
        title: z.string().min(2),
        description: z.string().optional().default(""),
        learningObjectives: z.array(z.string()).optional().default([]),
      })
    )
    .min(1),
});

const lessonContentSchema = z.object({
  description: z.string().optional().default(""),
  contentMarkdown: z.string().min(10),
  practicalInstructions: z.string().optional().default(""),
  videoTranscript: z.string().optional().default(""),
  durationMinutes: z.number().int().min(5).max(180).optional().default(20),
});

const quizQuestionsSchema = z.object({
  questions: z
    .array(
      z.object({
        type: z
          .enum([
            "multiple_choice",
            "multi_select",
            "true_false",
            "fill_blank",
            "short_answer",
          ])
          .optional()
          .default("multiple_choice"),
        prompt: z.string().min(2),
        options: z.array(z.string()).optional().default([]),
        correctIndex: z.number().int().min(0).optional().default(0),
        correctIndices: z.array(z.number().int().min(0)).optional().default([0]),
        acceptedAnswer: z.string().optional().default(""),
        marks: z.number().min(1).optional().default(1),
        explanation: z.string().optional().default(""),
      })
    )
    .min(1),
});

const assignmentOnlySchema = z.object({
  title: z.string().min(2),
  assignmentType: z.string().optional().default("practical"),
  description: z.string().optional().default(""),
  instructions: z.string().min(10),
  maxScore: z.number().int().min(1).optional().default(100),
  passingScore: z.number().int().min(0).optional().default(60),
  submissionFormat: z.string().optional().default("text_or_file"),
  rubric: z
    .array(
      z.object({
        criterion: z.string().min(1),
        maxMarks: z.number().min(1),
      })
    )
    .optional()
    .default([]),
});

function buildPrompt(input: GenerateCourseAiInput): string {
  const orgContext = `You are an expert curriculum designer for Songa Scholars Foundation in Kigali, Rwanda (Tagline: "Preparation Before Opportunity"). Program: "${input.programName}". Keep content practical, encouraging, modern, and tailored to young African learners. Return ONLY valid JSON (no markdown fences).`;
  const modules = Math.min(8, Math.max(2, input.moduleCount ?? 3));
  const qCount = Math.min(10, Math.max(2, input.questionCount ?? 4));

  if (input.mode === "full_course") {
    return `${orgContext}
Generate a complete, ready-to-teach online course draft for:
- Topic / Title: "${input.topic}"
- Level: "${input.level || "beginner"}"
- Duration: "${input.durationLabel || "6 Weeks"}"
- Number of Modules/Chapters: ${modules}
${input.notes ? `- Extra Admin Notes / Syllabus: ${input.notes}` : ""}

Return JSON with this exact shape:
{
  "courseInfo": {
    "title": string,
    "subtitle": string,
    "category": string,
    "summary": string (1-2 concise sentences),
    "description": string (1-2 concise paragraphs),
    "level": "beginner" | "intermediate" | "advanced",
    "durationLabel": string,
    "estimatedHours": number,
    "targetAudience": string,
    "learningObjectives": string[] (3-4 items),
    "skills": string[] (3-4 items),
    "prerequisites": string[] (1-2 items),
    "tags": string[] (3 items)
  },
  "chapters": [
    { "title": "Module 1: ...", "description": string (1 sentence), "learningObjectives": string[] (2 items) }
  ] (${modules} modules),
  "lessons": [
    {
      "chapterIndex": 0-based index into chapters,
      "title": string,
      "type": "video" | "text" | "practical",
      "durationMinutes": number,
      "description": string (1 sentence),
      "contentMarkdown": string (concise 3-4 bullet/sentence teaching notes),
      "practicalInstructions": string (1-2 sentence hands-on activity),
      "videoTranscript": string (2-3 sentence presenter intro script)
    }
  ] (2 lessons per module),
  "quizzes": [
    {
      "chapterIndex": 0-based index,
      "title": "Module 1 Quiz: ...",
      "description": string (1 sentence),
      "timeLimitMinutes": 15,
      "passingScore": 70,
      "maxAttempts": 3,
      "questions": [
        {
          "type": "multiple_choice" | "true_false",
          "prompt": string,
          "options": string[] (4 options for multiple_choice, ["True","False"] for true_false),
          "correctIndex": number (0-based),
          "marks": 1,
          "explanation": string (1 sentence)
        }
      ] (2 questions per quiz)
    }
  ] (1 quiz per module),
  "assignments": [
    {
      "chapterIndex": 0-based index,
      "title": "Module 1 Assignment: ...",
      "assignmentType": "practical" | "written" | "coding" | "research",
      "description": string (1 sentence),
      "instructions": string (2-3 sentence step-by-step deliverable),
      "maxScore": 100,
      "passingScore": 60,
      "submissionFormat": "text_or_file",
      "rubric": [
        { "criterion": string, "maxMarks": number }
      ] (2 rubric items summing to 100)
    }
  ] (1 assignment for key modules),
  "completionRules": {
    "minOverallScore": 70,
    "requireAllLessons": true,
    "requireQuizzes": true,
    "requireAssignments": true
  }
}`;
  }

  if (input.mode === "chapters") {
    return `${orgContext}
Suggest ${modules} well-structured sequential modules/chapters for a course titled "${input.topic}" (${input.level || "beginner"} level).
${input.notes ? `Notes: ${input.notes}` : ""}
Return JSON: { "chapters": [{ "title": "Module 1: ...", "description": string, "learningObjectives": string[] }] }`;
  }

  if (input.mode === "lesson_content") {
    return `${orgContext}
Write rich e-learning content for a single lesson:
- Course: "${input.topic}"
- Module: "${input.chapterTitle || "Module 1"}"
- Lesson Title: "${input.lessonTitle || input.topic}"
${input.notes ? `- Notes: ${input.notes}` : ""}
Return JSON:
{
  "description": string (1-2 sentence overview),
  "contentMarkdown": string (comprehensive lesson notes, examples, and key takeaways),
  "practicalInstructions": string (practical exercise for the learner),
  "videoTranscript": string (concise presenter script),
  "durationMinutes": number
}`;
  }

  if (input.mode === "quiz_questions") {
    return `${orgContext}
Generate ${qCount} quiz questions for:
- Course: "${input.topic}"
- Module: "${input.chapterTitle || "Module 1"}"
${input.notes ? `- Context: ${input.notes}` : ""}
Include a mix of "multiple_choice", "multi_select", and "true_false" questions.
Return JSON:
{
  "questions": [
    {
      "type": "multiple_choice" | "multi_select" | "true_false",
      "prompt": string,
      "options": string[] (4 options for choice/multi_select, ["True","False"] for true_false),
      "correctIndex": number,
      "correctIndices": number[],
      "marks": 1,
      "explanation": string
    }
  ]
}`;
  }

  return `${orgContext}
Create a practical assignment with a grading rubric for:
- Course: "${input.topic}"
- Module: "${input.chapterTitle || "Module 1"}"
${input.notes ? `- Notes: ${input.notes}` : ""}
Return JSON:
{
  "title": string,
  "assignmentType": "practical" | "written" | "coding" | "research",
  "description": string,
  "instructions": string,
  "maxScore": 100,
  "passingScore": 60,
  "submissionFormat": "text_or_file",
  "rubric": [{ "criterion": string, "maxMarks": number }]
}`;
}

export async function generateCourseAiDraft(input: GenerateCourseAiInput) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new AppError(
      "AI Course Assistant is not configured (missing GEMINI_API_KEY).",
      503,
      "AI_NOT_CONFIGURED"
    );
  }
  const primaryModel = process.env.GEMINI_MODEL?.trim() || "gemini-flash-lite-latest";
  const candidateModels = Array.from(
    new Set([
      primaryModel,
      "gemini-flash-lite-latest",
      "gemini-3-flash-preview",
      "gemini-3.1-flash-lite-preview",
      "gemini-flash-latest",
    ])
  );

  const prompt = buildPrompt(input);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 22_000);

  let parsedJson: unknown;
  try {
    parsedJson = await Promise.any(
      candidateModels.map(async (model) => {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(apiKey)}`;

        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.3,
              maxOutputTokens: 4096,
            },
          }),
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => "");
          throw new Error(`${model} (${res.status}): ${errText.slice(0, 160)}`);
        }

        const data = (await res.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };
        const txt = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
        const cleanedTxt = txt
          .replace(/^```json\s*/i, "")
          .replace(/^```\s*/i, "")
          .replace(/```\s*$/i, "")
          .trim();
        if (!cleanedTxt) throw new Error(`${model} returned empty response`);
        const parsed = JSON.parse(cleanedTxt);
        return parsed;
      })
    );
  } catch (err) {
    const aggMsg =
      err instanceof AggregateError
        ? err.errors.map((e) => (e instanceof Error ? e.message : String(e))).join(" | ")
        : err instanceof Error
        ? err.message
        : "Gemini AI request failed";
    throw new AppError(
      `Gemini AI request failed: ${aggMsg.slice(0, 260)}`,
      502,
      "AI_UPSTREAM_ERROR"
    );
  } finally {
    clearTimeout(timer);
    controller.abort();
  }

  const parsed = parsedJson;
  if (input.mode === "full_course") return fullCourseSchema.parse(parsed);
  if (input.mode === "chapters") return chaptersOnlySchema.parse(parsed);
  if (input.mode === "lesson_content") return lessonContentSchema.parse(parsed);
  if (input.mode === "quiz_questions") return quizQuestionsSchema.parse(parsed);
  return assignmentOnlySchema.parse(parsed);
}
