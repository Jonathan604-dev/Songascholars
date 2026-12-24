// The only file that talks to the AI company used for student features.
// Student features must not use the Gemini key of the course builder: Google's Gemini API
// terms do not allow services that people under 18 are likely to use.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod/v4";
import { AppError } from "../utils/errors.js";
import { logger } from "../utils/logger.js";

export interface AiRequest<S extends z.ZodType> {
  system: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  schema: S;
}

export interface AiResult<T> {
  /** Null when the AI declined to answer. */
  output: T | null;
  inputTokens: number;
  outputTokens: number;
}

export type AskAi = <S extends z.ZodType>(request: AiRequest<S>) => Promise<AiResult<z.infer<S>>>;

let client: Anthropic | null = null;
let customAskAi: AskAi | null = null;

/** Tests replace the AI here, so they never send a paid request. */
export function setAskAi(fn: AskAi | null): void {
  customAskAi = fn;
}

export function isAiConfigured(): boolean {
  return customAskAi !== null || Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

const NO_ANSWER = "The AI did not answer. Please try again in a moment.";

export const askAi: AskAi = async (request) => {
  if (customAskAi) return customAskAi(request);
  if (!isAiConfigured()) {
    throw new AppError("The AI is not connected yet.", 503, "AI_NOT_CONFIGURED");
  }
  client ??= new Anthropic({ timeout: 60_000, maxRetries: 1 });
  try {
    const response = await client.beta.messages.parse({
      model: process.env.ANTHROPIC_MODEL?.trim() || "claude-opus-5-6",
      max_tokens: 8_000,
      // When a safety check declines a harmless message, another model answers instead.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      cache_control: { type: "ephemeral" },
      system: request.system,
      messages: request.messages,
      output_config: { effort: "low", format: betaZodOutputFormat(request.schema) },
    });
    const { usage } = response;
    const counts = {
      inputTokens:
        usage.input_tokens +
        (usage.cache_creation_input_tokens ?? 0) +
        (usage.cache_read_input_tokens ?? 0),
      outputTokens: usage.output_tokens,
    };
    if (response.stop_reason === "refusal") return { output: null, ...counts };
    if (response.stop_reason !== "end_turn" || response.parsed_output === null) {
      logger.warn({ stopReason: response.stop_reason }, "AI reply could not be used");
      throw new AppError(NO_ANSWER, 502, "AI_UPSTREAM_ERROR");
    }
    return { output: response.parsed_output, ...counts };
  } catch (err) {
    if (err instanceof AppError) throw err;
    // Only the kind of error is logged: the message could repeat what a student wrote.
    const status = err instanceof Anthropic.APIError ? err.status : undefined;
    logger.error({ status, name: err instanceof Error ? err.name : "unknown" }, "AI request failed");
    if (err instanceof Anthropic.AuthenticationError) {
      throw new AppError("The AI account key is not valid.", 503, "AI_NOT_CONFIGURED");
    }
    if (err instanceof Anthropic.RateLimitError) {
      throw new AppError("The AI is busy. Please try again in a minute.", 503, "AI_BUSY");
    }
    throw new AppError(NO_ANSWER, 502, "AI_UPSTREAM_ERROR");
  }
};
