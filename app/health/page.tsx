import { getHealth } from "@/lib/health";

export const dynamic = "force-dynamic";

export default async function HealthPage() {
  const h = await getHealth();
  const row = (label: string, ok: boolean, detail?: string) => (
    <tr>
      <td style={{ padding: "6px 16px 6px 0" }}>{label}</td>
      <td style={{ fontWeight: 600, color: ok ? "#0a7a3d" : "#b3261e" }}>
        {ok ? "OK" : "PROBLEM"} {detail ? <span style={{ fontWeight: 400, color: "#555" }}>({detail})</span> : null}
      </td>
    </tr>
  );
  return (
    <main style={{ maxWidth: 560, margin: "40px auto", padding: "0 16px", fontFamily: "system-ui, sans-serif" }}>
      <h1>Anchorline pilot: health</h1>
      <table>
        <tbody>
          {row("Paper trading only", h.paper_only)}
          {row("Database", h.database === "ok", h.database)}
          {row("Environment variables", h.missing_env.length === 0, h.missing_env.length ? `missing: ${h.missing_env.join(", ")}` : undefined)}
        </tbody>
      </table>
      <p>Mode: <b>{h.mode}</b> · Active rules version: <b>{h.active_rules_version ?? "none"}</b></p>
      <p style={{ color: "#555" }}>Checked at {h.checked_at} (UTC)</p>
      <p><a href="/">Home</a></p>
    </main>
  );
}
