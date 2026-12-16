// Gemini wrapper: JSON-schema output, schema validation by the caller, token + cost logging for every call.
import { GoogleGenAI } from "@google/genai";
import { getSql } from "./db";

export const MODEL = process.env.GEMINI_MODEL || "gemini-3.6-flash";

// USD per 1M tokens. ESTIMATE: Gemini 3.6 Flash introductory price (per third-party listings, through 31 Dec 2026).
// Verify against Google's pricing page; dashboard cost figures are labelled as estimates.
const PRICE = { in: 0.75, out: 3.75 };

export type Usage = { purpose: string; model: string; tokensIn: number; tokensOut: number; costUsd: number };

export const costUsd = (tin: number, tout: number) => (tin * PRICE.in + tout * PRICE.out) / 1e6;

async function logCall(runId: number | null | undefined, u: Usage) {
  try {
    const sql = getSql();
    await sql`insert into llm_calls (run_id, purpose, model, tokens_in, tokens_out, cost_usd)
              values (${runId ?? null}, ${u.purpose}, ${u.model}, ${u.tokensIn}, ${u.tokensOut}, ${u.costUsd})`;
  } catch { /* logging must never break a run; the usage is still returned to the caller */ }
}

/** Calls Gemini asking for JSON matching `schema`; `validate` throws if the shape is wrong. Retries twice. */
export async function generateJson<T>(opts: {
  purpose: string;
  system: string;
  prompt: string;
  schema: object;
  validate: (raw: unknown) => T;
  runId?: number | null;
  logToDb?: boolean;
}): Promise<{ data: T; usage: Usage }> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not set");
  const ai = new GoogleGenAI({ apiKey: key });
  let lastErr: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await ai.models.generateContent({
        model: MODEL,
        contents: opts.prompt,
        config: {
          systemInstruction: opts.system,
          responseMimeType: "application/json",
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          responseSchema: opts.schema as any,
          temperature: 0.1,
          thinkingConfig: { thinkingBudget: 0 },
        },
      });
      const tin = res.usageMetadata?.promptTokenCount ?? 0;
      const tout = (res.usageMetadata?.candidatesTokenCount ?? 0) + (res.usageMetadata?.thoughtsTokenCount ?? 0);
      const usage: Usage = { purpose: opts.purpose, model: MODEL, tokensIn: tin, tokensOut: tout, costUsd: costUsd(tin, tout) };
      if (opts.logToDb !== false) await logCall(opts.runId, usage);
      const data = opts.validate(JSON.parse(res.text ?? ""));
      return { data, usage };
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
    }
  }
  throw lastErr;
}
