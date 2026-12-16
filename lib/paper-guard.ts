// PAPER ONLY. The one place that decides whether the Alpaca URL is safe.
// Every Alpaca call and /health goes through assertPaper(). There is no live-trading code path.

export const PAPER_BASE_URL = "https://paper-api.alpaca.markets";

export class PaperGuardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaperGuardError";
  }
}

/** Returns the clean paper URL, or throws. Only an exact match (ignoring trailing slashes) passes. */
export function assertPaper(baseUrl: string | undefined): string {
  const cleaned = (baseUrl ?? "").trim().replace(/\/+$/, "");
  if (cleaned !== PAPER_BASE_URL) {
    throw new PaperGuardError(
      `Refusing to start: ALPACA_BASE_URL must be exactly ${PAPER_BASE_URL}. ` +
        `This system is paper-trading only.`,
    );
  }
  return cleaned;
}

/** Non-throwing version for the health page. */
export function isPaper(baseUrl: string | undefined): boolean {
  try {
    assertPaper(baseUrl);
    return true;
  } catch {
    return false;
  }
}
