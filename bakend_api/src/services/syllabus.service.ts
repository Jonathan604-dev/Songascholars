// Turns an uploaded course syllabus (PDF, Word .docx, or plain text) into text
// that the AI course assistant can use as notes. PDFs are read by Gemini (which
// understands PDF natively); .docx text is extracted locally from the zip.
import { inflateRawSync } from "node:zlib";
import { AppError, ValidationError } from "../utils/errors.js";

export const SYLLABUS_MIME_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "text/markdown",
  "text/csv",
] as const;
export type SyllabusMimeType = (typeof SYLLABUS_MIME_TYPES)[number];

const MAX_TEXT_CHARS = 12_000;

function cleanText(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_TEXT_CHARS);
}

/** Reads word/document.xml out of a .docx (zip) and strips the XML to text. */
export function extractDocxText(buf: Buffer): string {
  // End of central directory record (search backwards; comment may follow it)
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66_000); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ValidationError("This Word file looks damaged (not a valid .docx).");
  const entries = buf.readUInt16LE(eocd + 10);
  let ptr = buf.readUInt32LE(eocd + 16);

  for (let n = 0; n < entries && ptr + 46 <= buf.length; n++) {
    if (buf.readUInt32LE(ptr) !== 0x02014b50) break;
    const method = buf.readUInt16LE(ptr + 10);
    const compSize = buf.readUInt32LE(ptr + 20);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const localOffset = buf.readUInt32LE(ptr + 42);
    const name = buf.subarray(ptr + 46, ptr + 46 + nameLen).toString("utf8");
    ptr += 46 + nameLen + extraLen + commentLen;
    if (name !== "word/document.xml") continue;

    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + lNameLen + lExtraLen;
    const data = buf.subarray(start, start + compSize);
    const xml = (method === 0 ? data : inflateRawSync(data)).toString("utf8");
    const text = xml
      .replace(/<w:tab\/>/g, "\t")
      .replace(/<\/w:p>/g, "\n")
      .replace(/<w:br\/>/g, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&amp;/g, "&");
    return cleanText(text);
  }
  throw new ValidationError("No document text found in this Word file.");
}

async function extractPdfTextWithGemini(buf: Buffer): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new AppError(
      "Reading PDF syllabi needs the AI assistant (GEMINI_API_KEY is not set). Upload a .docx or .txt instead.",
      503,
      "AI_NOT_CONFIGURED"
    );
  }
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-flash-lite-latest";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45_000);
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { inline_data: { mime_type: "application/pdf", data: buf.toString("base64") } },
                {
                  text: "Extract the course syllabus from this document as plain text: course title, modules/weeks, topics, outcomes and assessments. Keep the original wording; no commentary.",
                },
              ],
            },
          ],
          generationConfig: { temperature: 0, maxOutputTokens: 4096 },
        }),
      }
    );
    if (!res.ok) {
      throw new AppError(`Could not read the PDF (AI service returned ${res.status}).`, 502, "AI_ERROR");
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    if (!text.trim()) throw new AppError("No text could be read from this PDF.", 422, "EMPTY_SYLLABUS");
    return cleanText(text);
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError("Reading the PDF timed out. Try a smaller file or a .docx/.txt.", 504, "AI_TIMEOUT");
  } finally {
    clearTimeout(timer);
  }
}

export async function extractSyllabusText(input: {
  fileName: string;
  mimeType: SyllabusMimeType;
  dataBase64: string;
}): Promise<{ text: string; fileName: string }> {
  const buf = Buffer.from(input.dataBase64, "base64");
  if (buf.length === 0) throw new ValidationError("The syllabus file is empty.");

  let text: string;
  if (input.mimeType === "application/pdf") {
    if (buf.subarray(0, 5).toString("latin1") !== "%PDF-") {
      throw new ValidationError("This file is not a valid PDF.");
    }
    text = await extractPdfTextWithGemini(buf);
  } else if (input.mimeType.endsWith("wordprocessingml.document")) {
    if (buf.readUInt32LE(0) !== 0x04034b50) {
      throw new ValidationError("This file is not a valid Word (.docx) document.");
    }
    text = extractDocxText(buf);
  } else {
    if (buf.includes(0)) throw new ValidationError("This text file contains binary data.");
    text = cleanText(buf.toString("utf8"));
  }
  if (!text) throw new ValidationError("No readable text was found in the syllabus.");
  return { text, fileName: input.fileName };
}
