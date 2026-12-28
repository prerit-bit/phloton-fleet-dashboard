"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, X } from "lucide-react";

export default function UnitBadgePopover({ badge, tone, title, description, closeLabel, children }: {
  badge: ReactNode;
  tone: string;
  title: string;
  description?: string;
  closeLabel: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const panelId = useId();
  const titleId = useId();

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

  useLayoutEffect(() => {
    const panel = panelRef.current;
    const anchor = container.current;
    if (!open || mobile || !panel || !anchor) return;

    const positionPanel = () => {
      const left = anchor.getBoundingClientRect().left;
      const room = document.documentElement.clientWidth - left - panel.offsetWidth - 12;
      panel.style.left = Math.min(0, room) + "px";
    };

    positionPanel();
    window.addEventListener("resize", positionPanel);
    return () => window.removeEventListener("resize", positionPanel);
  }, [open, mobile]);

  useEffect(() => {
    if (!open) return;

    closeButton.current?.focus();
    const outside = (event: PointerEvent) => {
      if (!mobile && event.target instanceof Node && !container.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }
      if (mobile && event.key === "Tab") {
        const focusable = panelRef.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [tabindex="0"]'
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
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", onKeyDown);
      if (mobile) document.body.style.overflow = previousOverflow;
    };
  }, [open, mobile]);

  const panel = (
    <section
      ref={panelRef}
      id={panelId}
      role="dialog"
      aria-modal={mobile || undefined}
      aria-labelledby={titleId}
      className="unit-badge-popover overflow-hidden rounded-xl border border-navy-100 bg-surface shadow-xl"
    >
      <div className="flex items-center justify-between gap-3 border-b border-navy-100 px-4 py-3">
        <div>
          <h3 id={titleId} className="text-sm font-semibold text-navy-800">{title}</h3>
          {description && <p className="mt-0.5 text-[11px] text-navy-200">{description}</p>}
        </div>
        <button
          ref={closeButton}
          type="button"
          aria-label={closeLabel}
          onClick={closePanel}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-navy-200 hover:bg-navy-50 hover:text-navy-800"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {children}
    </section>
  );

  return (
    <div ref={container} className="relative min-w-0">
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="dialog"
        onClick={() => setOpen((previous) => !previous)}
        className={"flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition hover:shadow-sm " + tone}
      >
        {badge}
        <ChevronDown
          className={"h-3 w-3 shrink-0 transition-transform " + (open ? "rotate-180" : "")}
          aria-hidden="true"
        />
      </button>

      {open && (mobile
        ? createPortal(
            <div
              className="unit-badge-mobile-layer"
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
