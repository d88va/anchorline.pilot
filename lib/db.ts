import { neon } from "@neondatabase/serverless";

/** Tagged-template SQL client: sql`select * from trades where id = ${id}` (values are parameterised). */
export function getSql() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return neon(url);
}
