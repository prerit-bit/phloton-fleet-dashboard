"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import { diagnosticCodes } from "@/lib/diagnostics";
import DiagnosticCodeRow from "@/components/DiagnosticCodeRow";
import UnitBadgePopover from "@/components/UnitBadgePopover";

export default function DiagnosticBadge({ value }: { value: unknown }) {
  const codes = diagnosticCodes(value);
  const normal = codes.length === 1 && codes[0] === "0";
  const unavailable = codes.length === 0;
  const label = normal
    ? "Normal operation"
    : unavailable
      ? "Diagnostic Code: unavailable"
      : codes.length === 1
        ? "Diagnostic Code: " + codes[0]
        : "Diagnostic Codes (" + codes.length + ")";

  const tone = unavailable
    ? "border-navy-100 bg-surface text-navy-800"
    : normal
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : "border-red-200 bg-red-50 text-red-600";

  return (
    <UnitBadgePopover
      badge={(
        <>
          {normal && <CircleCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
          {!normal && !unavailable && <CircleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
          <span className="max-w-[180px] truncate">{label}</span>
        </>
      )}
      tone={tone}
      title={normal ? "Diagnostic status" : unavailable ? "Diagnostics" : "Active diagnostics (" + codes.length + ")"}
      description={!normal && !unavailable ? "Select a code for details" : undefined}
      closeLabel="Close diagnostics"
    >
      {unavailable ? (
        <p className="px-4 py-4 text-sm text-navy-200">No diagnostic code has been reported.</p>
      ) : (
        <ul tabIndex={0} className="max-h-[min(50vh,22rem)] divide-y divide-navy-100 overflow-y-auto">
          {codes.map((code) => (
            <DiagnosticCodeRow key={code} code={code} />
          ))}
        </ul>
      )}
    </UnitBadgePopover>
  );
}
