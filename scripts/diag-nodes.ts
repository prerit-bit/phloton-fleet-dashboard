// TEMP diagnostic: list Anedya nodes with names and last data. Removed before merge.
import { apiPost, getNodesConfig } from "../src/lib/anedya";
import { listAnedyaNodes } from "../src/lib/units";

async function latestTs(id: string, v: string) {
  const r = await apiPost("/data/latest", { nodes: [id], variable: v });
  const t = r?.data?.[id]?.timestamp;
  return t ? new Date(t * 1000).toISOString().slice(0, 16) : "-";
}

(async () => {
  const ids = (await listAnedyaNodes()) ?? [];
  const env = getNodesConfig();
  const envOf = new Map(Object.entries(env).map(([k, v]) => [v, k]));
  console.log(`listed=${ids.length} envEntries=${Object.keys(env).length} envUniqueIds=${new Set(Object.values(env)).size}`);
  const det = (await apiPost("/node/details", { nodes: ids }))?.data ?? {};
  for (const id of ids) {
    const d = det[id] ?? {};
    const created = d.createdAt ? new Date(isNaN(+d.createdAt) ? d.createdAt : +d.createdAt * 1000).toISOString().slice(0, 10) : "-";
    console.log(["NODE", envOf.get(id) ?? "NEW", "…" + id.slice(-6), JSON.stringify(d.nodeName ?? null), JSON.stringify(d.nodeDescription ?? ""), JSON.stringify(d.tags ?? []), created,
      "batt=" + (await latestTs(id, "BATTVOLT")), "lid=" + (await latestTs(id, "LID_STATUS"))].join(" | "));
  }
  for (const [k, v] of Object.entries(env)) if (!ids.includes(v)) console.log(`ENV_NOT_IN_ANEDYA ${k} …${v.slice(-6)}`);
})();
