// LOCAL TESTING ONLY. If DB_HOST_OVERRIDE is set, point DATABASE_URL at that host (e.g. a throwaway Neon branch)
// without ever printing the connection string.
const h = process.env.DB_HOST_OVERRIDE;
if (h && process.env.DATABASE_URL) {
  process.env.DATABASE_URL = process.env.DATABASE_URL.replace(/@[^/?]+/, `@${h}`);
  console.log(`[host-override] database host is now ${h}`);
}
