"use client";

import { useEffect, useState } from "react";
import DiagnosticCodeRow from "@/components/DiagnosticCodeRow";
import type { DiagnosticHistoryPage, DiagnosticReport } from "@/lib/diagnostics";

function lastReportedLabel(report: DiagnosticReport): string {
  const time = new Date(report.lastReported).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `Last reported ${time} · ${report.reports.toLocaleString("en-IN")} ${report.reports === 1 ? "report" : "reports"}`;
}

export default function DiagnosticHistory({
  unitNumber,
  variableKey,
  rangeSeconds,
  rangeLabel,
}: {
  unitNumber: number;
  variableKey: string;
  rangeSeconds: number;
  rangeLabel: string;
}) {
  const [reports, setReports] = useState<DiagnosticReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setReports([]);
    setLoading(true);
    setFailed(false);

    async function loadHistory() {
      const now = Math.floor(Date.now() / 1000);
      const from = now - rangeSeconds;
      const collected = new Map<string, DiagnosticReport>();

      try {
        let to: number | null = now;
        while (to !== null && !controller.signal.aborted) {
          const pageTo: number = to;
          const params = new URLSearchParams({
            unit: String(unitNumber),
            key: variableKey,
            from: String(from),
            to: String(pageTo),
            bucket: "diagnostics",
          });
          const response = await fetch(`/api/telemetry?${params}`, {
            signal: controller.signal,
          });
          if (!response.ok) throw new Error("Diagnostic history request failed");
          const page: DiagnosticHistoryPage = await response.json();
          if (!Array.isArray(page.reports)) throw new Error("Invalid diagnostic history response");
          if (controller.signal.aborted) return;

          for (const report of page.reports) {
            const previous = collected.get(report.code);
            collected.set(report.code, {
              code: report.code,
              reports: (previous?.reports ?? 0) + report.reports,
              lastReported: previous && Date.parse(previous.lastReported) > Date.parse(report.lastReported)
                ? previous.lastReported
                : report.lastReported,
            });
          }
          setReports(Array.from(collected.values()).sort(
            (a, b) => Date.parse(b.lastReported) - Date.parse(a.lastReported)
          ));

          if (page.nextTo !== null &&
              (!Number.isInteger(page.nextTo) || page.nextTo >= pageTo || page.nextTo < from)) {
            throw new Error("Invalid diagnostic history cursor");
          }
          to = page.nextTo;
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadHistory();
    return () => controller.abort();
  }, [unitNumber, variableKey, rangeSeconds]);

  return (
    <section aria-label="Diagnostic Code history" className="rounded-xl border border-navy-100 bg-surface p-5 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-navy-800">Diagnostic Code</h3>
          <p className="mt-0.5 text-[11px] text-navy-200">{rangeLabel}</p>
        </div>
        <span className="text-[10px] text-navy-200" aria-live="polite">
          {reports.length} {reports.length === 1 ? "code" : "codes"}
        </span>
      </div>

      {reports.length > 0 ? (
        <ul className="max-h-[240px] divide-y divide-navy-100 overflow-y-auto rounded-lg border border-navy-100" tabIndex={0}>
          {reports.map((report) => (
            <DiagnosticCodeRow key={report.code} code={report.code} detail={lastReportedLabel(report)} />
          ))}
        </ul>
      ) : (
        <div className="flex h-[240px] items-center justify-center text-center text-sm text-navy-200">
          {loading ? "Loading diagnostic history..." : failed ? "Unable to load diagnostic history." : "No diagnostic reports in this period."}
        </div>
      )}

      {reports.length > 0 && loading && (
        <p className="mt-3 text-xs text-navy-200" role="status">Loading earlier reports...</p>
      )}
      {reports.length > 0 && failed && (
        <p className="mt-3 text-xs text-red-600" role="status">Some earlier diagnostic reports could not be loaded.</p>
      )}
    </section>
  );
}
