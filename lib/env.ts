import { assertPaper } from "./paper-guard";

export const REQUIRED_ENV = [
  "ALPACA_KEY",
  "ALPACA_SECRET",
  "ALPACA_BASE_URL",
  "DATABASE_URL",
  "GEMINI_API_KEY",
  "GMAIL_USER",
  "GMAIL_APP_PASSWORD",
  "CRON_SECRET",
] as const;

/** Names of required variables that are missing or empty. Never returns values. */
export function missingEnv(): string[] {
  return REQUIRED_ENV.filter((k) => !process.env[k]?.trim());
}

/** Loaded config. Throws if the Alpaca URL is not the paper URL. */
export function getConfig() {
  return {
    alpacaKey: process.env.ALPACA_KEY ?? "",
    alpacaSecret: process.env.ALPACA_SECRET ?? "",
    alpacaBaseUrl: assertPaper(process.env.ALPACA_BASE_URL),
    databaseUrl: process.env.DATABASE_URL ?? "",
    reportTo: process.env.REPORT_TO ?? "squad_1@pg27.mesaschool.co",
    controlFrom: process.env.CONTROL_FROM ?? "squad_1@pg27.mesaschool.co",
    dryRun: process.env.DRY_RUN === "true",
  };
}
