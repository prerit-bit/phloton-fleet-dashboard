"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { fromIstDateTimeInput, toIstDateTimeInput, type HistoryWindow } from "@/lib/history-window";

export default function HistoryWindowDialog({
  title, confirmLabel, initialWindow, onCancel, onConfirm,
}: {
  title: string;
  confirmLabel: string;
  initialWindow: HistoryWindow;
  onCancel: () => void;
  onConfirm: (window: HistoryWindow) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [start, setStart] = useState(() => toIstDateTimeInput(initialWindow.from));
  const [end, setEnd] = useState(() => toIstDateTimeInput(initialWindow.to));
  const [error, setError] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const from = fromIstDateTimeInput(start);
    const to = fromIstDateTimeInput(end);
    if (from === null || to === null) {
      setError("Enter a valid start and end date and time.");
      return;
    }
    if (from >= to) {
      setError("End time must be after start time.");
      return;
    }
    onConfirm({ from, to });
  }

  const inputClass = "w-full min-w-0 rounded-lg border border-navy-100 bg-navy-50 p-2.5 text-sm text-navy-800 focus-visible:outline-teal-500";

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      className="m-auto w-11/12 max-w-lg rounded-xl border border-navy-100 bg-surface p-0 text-navy-800 shadow-xl backdrop:bg-black/50"
    >
      <form onSubmit={submit} className="space-y-4 p-5">
        <h2 id={titleId} className="text-base font-semibold">{title}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid min-w-0 gap-1.5 text-xs font-medium">
            Start (IST)
            <input type="datetime-local" step={1} required value={start} className={inputClass}
              onChange={(event) => { setStart(event.target.value); setError(""); }} />
          </label>
          <label className="grid min-w-0 gap-1.5 text-xs font-medium">
            End (IST)
            <input type="datetime-local" step={1} required value={end} className={inputClass}
              onChange={(event) => { setEnd(event.target.value); setError(""); }} />
          </label>
        </div>
        {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onCancel}
            className="rounded-lg border border-navy-100 px-3 py-2 text-sm font-medium hover:bg-navy-50">
            Cancel
          </button>
          <button type="submit" className="rounded-lg bg-teal-500 px-3 py-2 text-sm font-medium text-white hover:bg-teal-600">
            {confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
