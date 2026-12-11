// TEMP: which variables does each new unit actually send?
import { apiPost } from "../src/lib/anedya";
const NODES: Record<string, string> = {};
(async () => {
  const list = await apiPost("/variables/list", { limit: 1000, offset: 0 });
  const vars: any[] = list?.nodeparams ?? list?.variables ?? [];
  const ids = vars.map((v) => v.variable ?? v.identifier ?? v.variableIdentifier).filter(Boolean);
  console.log("ANEDYA_VARS", ids.length, ids.join(","));
  const cfg = JSON.parse(process.env.NEXT_PUBLIC_VARIABLES_IDENTIFIER || "{}");
  console.log("CONFIGURED", Object.entries(cfg).map(([k, v]: any) => `${k}=${v.identifier}`).join(","));
  const units = await (await import("../src/lib/units")).listAnedyaNodes();
  const targets = (units ?? []).filter((id) => /(7ea111|fc5cfa|fc9f7e|572206)$/.test(id));
  const now = Math.floor(Date.now() / 1000);
  for (const node of targets) {
    const out: string[] = [];
    for (const v of ids) {
      const r = await apiPost("/data/latest", { nodes: [node], variable: v });
      const d = r?.data?.[node];
      if (d) out.push(`${v}@${new Date(d.timestamp * 1000).toISOString().slice(5, 16)}=${d.value}`);
    }
    const h = await apiPost("/data/getData", { nodes: [node], variable: "LID_STATUS", from: now - 86400 * 3, to: now, limit: 5, order: "desc" });
    console.log("NODE …" + node.slice(-6), out.length ? out.join(" ") : "NONE", "| lidHist:", JSON.stringify(h?.data?.[node]?.slice?.(0, 2) ?? h?.data ?? h?.error ?? null).slice(0, 200));
  }
})();
