"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { diagnosticDescription, diagnosticExplanation } from "@/lib/diagnostics";

export default function DiagnosticCodeRow({ code, detail }: { code: string; detail?: string }) {
  const [expanded, setExpanded] = useState(false);
  const explanationId = useId();
  const explanationRef = useRef<HTMLDivElement>(null);
  const tone = code === "0"
    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
    : "border-red-200 bg-red-50 text-red-600";

  useEffect(() => {
    if (!expanded) return;
    const explanation = explanationRef.current;
    const list = explanation?.closest("ul");
    if (!explanation || !list) return;

    // Keep a newly expanded explanation visible within the scrollable list.
    const overflow = explanation.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom;
    if (overflow > 0) list.scrollTop += overflow;
  }, [expanded]);

  return (
    <li>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={explanationId}
        onClick={() => setExpanded((previous) => !previous)}
        className="grid w-full grid-cols-[4.5rem_minmax(0,1fr)_1rem] items-start gap-3 px-4 py-3 text-left transition hover:bg-navy-50 focus-visible:outline-teal-500"
      >
        <span className={"w-fit max-w-full break-all rounded-md border px-2 py-1 text-xs font-semibold tabular-nums " + tone}>
          {code}
        </span>
        <span className="self-center">
          <span className="block break-words text-sm font-medium leading-snug text-navy-800">
            {diagnosticDescription(code)}
          </span>
          {detail && <span className="mt-1 block text-[11px] leading-snug text-navy-200">{detail}</span>}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={"h-4 w-4 self-center text-navy-200 transition-transform " + (expanded ? "rotate-180" : "")}
        />
      </button>
      <div ref={explanationRef} id={explanationId} hidden={!expanded} className="px-4 pb-3">
        <p className="rounded-lg bg-navy-50 px-3 py-2.5 text-xs leading-relaxed text-navy-700">
          {diagnosticExplanation(code)}
        </p>
      </div>
    </li>
  );
}
