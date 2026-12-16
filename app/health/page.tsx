import { getHealth } from "@/lib/health";
import { Page, Section, Panel, Check } from "../ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "System health · Anchorline pilot" };

export default async function HealthPage() {
  const h = await getHealth();
  const allOk = h.paper_only && h.database === "ok" && h.missing_env.length === 0;
  return (
    <Page title="System health" subtitle={allOk ? "Everything the system needs is in place." : "Something needs attention."} mode={`Mode: ${h.mode}`}>
      <Section id="status" title="Checks">
        <div className="grid2">
          <Panel title="Status">
            <Check ok={h.paper_only} label="Paper trading only" detail={h.paper_only ? "The broker address is Alpaca's paper-trading address." : "The broker address is NOT the paper address. The system will refuse to run."} />
            <Check ok={h.database === "ok"} label="Database" detail={h.database === "ok" ? "Connected." : `Problem: ${h.database}`} />
            <Check ok={h.missing_env.length === 0} label="Settings" detail={h.missing_env.length ? `Missing: ${h.missing_env.join(", ")}` : "All required settings are present (values are never shown)."} />
          </Panel>
          <Panel title="Details">
            <p style={{ margin: "0 0 8px" }}>Active rules version: <b>{h.active_rules_version ?? "none"}</b></p>
            <p style={{ margin: "0 0 8px" }}>Mode: <b>{h.mode}</b></p>
            <p style={{ margin: 0, color: "#5b6573", fontSize: 14 }}>Checked at {h.checked_at} (UTC)</p>
          </Panel>
        </div>
      </Section>
    </Page>
  );
}
