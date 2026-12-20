"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, CircleAlert, CircleCheck, X } from "lucide-react";
import { diagnosticCodes, diagnosticDescription } from "@/lib/diagnostics";

export default function DiagnosticBadge({ value }: { value: unknown }) {
  const codes = diagnosticCodes(value);
  const normal = codes.length === 1 && codes[0] === "0";
  const unavailable = codes.length === 0;
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const panelId = useId();
  const titleId = useId();

  const label = normal
    ? "Normal operation"
    : unavailable
      ? "Diagnostic Code: unavailable"
      : codes.length === 1
        ? "Diagnostic Code: " + codes[0]
        : "Diagnostic Codes (" + codes.length + ")";

  function closePanel() {
    setOpen(false);
    trigger.current?.focus();
  }

  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)");
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!open) return;

    closeButton.current?.focus();
    const outside = (event: PointerEvent) => {
      if (!mobile && event.target instanceof Node && !container.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }
      if (mobile && event.key === "Tab") {
        const focusable = panelRef.current?.querySelectorAll<HTMLElement>(
          'button, [tabindex="0"]'
        );
        if (!focusable?.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    const previousOverflow = document.body.style.overflow;
    if (mobile) document.body.style.overflow = "hidden";
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      if (mobile) document.body.style.overflow = previousOverflow;
    };
  }, [open, mobile]);

  const tone = unavailable
    ? "border-navy-100 bg-surface text-navy-800"
    : normal
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : "border-red-200 bg-red-50 text-red-600";

  const panel = (
    <section
      ref={panelRef}
      id={panelId}
      role="dialog"
      aria-modal={mobile || undefined}
      aria-labelledby={titleId}
      className="diagnostic-popover overflow-hidden rounded-xl border border-navy-100 bg-surface shadow-xl"
    >
      <div className="flex items-center justify-between gap-3 border-b border-navy-100 px-4 py-3">
        <div>
          <h3 id={titleId} className="text-sm font-semibold text-navy-800">
            {normal ? "Diagnostic status" : unavailable ? "Diagnostics" : "Active diagnostics (" + codes.length + ")"}
          </h3>
          {!normal && !unavailable && (
            <p className="mt-0.5 text-[11px] text-navy-200">Reported by the unit</p>
          )}
        </div>
        <button
          ref={closeButton}
          type="button"
          aria-label="Close diagnostics"
          onClick={closePanel}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-navy-200 hover:bg-navy-50 hover:text-navy-800"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {unavailable ? (
        <p className="px-4 py-4 text-sm text-navy-200">No diagnostic code has been reported.</p>
      ) : (
        <ul tabIndex={mobile ? 0 : undefined} className="max-h-[min(50vh,22rem)] divide-y divide-navy-100 overflow-y-auto">
          {codes.map((code) => (
            <li key={code} className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-start gap-3 px-4 py-3">
              <span className={"w-fit max-w-full break-all rounded-md border px-2 py-1 text-xs font-semibold tabular-nums " + tone}>
                {code}
              </span>
              <span className="self-center break-words text-sm font-medium leading-snug text-navy-800">
                {diagnosticDescription(code)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <div ref={container} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="dialog"
        onClick={() => setOpen((previous) => !previous)}
        className={"flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition hover:shadow-sm " + tone}
      >
        {normal && <CircleCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
        {!normal && !unavailable && <CircleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
        <span className="max-w-[180px] truncate">{label}</span>
        <ChevronDown
          className={"h-3 w-3 shrink-0 transition-transform " + (open ? "rotate-180" : "")}
          aria-hidden="true"
        />
      </button>

      {open && (mobile
        ? createPortal(
            <div
              className="diagnostic-mobile-layer"
              onClick={(event) => {
                if (event.target === event.currentTarget) closePanel();
              }}
            >
              {panel}
            </div>,
            document.body
          )
        : panel)}
    </div>
  );
}
