"use client";

import { useState } from "react";
import { ChevronDown, Copy } from "lucide-react";
import type { FirmwareIdentity } from "@/lib/live-readings";

const reportedTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "Asia/Kolkata",
});

export default function FirmwareBadge({ firmware, capturedAtMs }: {
  firmware: FirmwareIdentity;
  capturedAtMs: number;
}) {
  const [copyStatus, setCopyStatus] = useState("");

  async function copyFingerprint() {
    try {
      await navigator.clipboard.writeText(firmware.sha256);
      setCopyStatus("Fingerprint copied");
    } catch {
      setCopyStatus("Select the fingerprint to copy it.");
    }
  }

  return (
    <details className="group min-w-0 open:basis-full" onToggle={() => setCopyStatus("")}>
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-full border border-navy-100 bg-surface px-2.5 py-1 text-xs font-medium text-navy-800 [&::-webkit-details-marker]:hidden">
        Firmware v{firmware.version}
        <ChevronDown size={12} aria-hidden="true" className="group-open:rotate-180" />
      </summary>
      <div className="mt-2 max-w-sm space-y-2 rounded-lg border border-navy-100 bg-surface p-3 text-xs text-navy-800">
        <dl className="space-y-2">
          <div className="flex flex-wrap justify-between gap-x-4">
            <dt className="text-navy-400">Release counter</dt>
            <dd>{firmware.releaseCounter}</dd>
          </div>
          <div className="flex flex-wrap justify-between gap-x-4">
            <dt className="text-navy-400">Last reported</dt>
            <dd><time dateTime={new Date(capturedAtMs).toISOString()}>{reportedTime.format(capturedAtMs)} IST</time></dd>
          </div>
          <div>
            <dt className="mb-1 text-navy-400">SHA-256 fingerprint</dt>
            <dd><code className="select-all break-all font-mono">{firmware.sha256}</code></dd>
          </div>
        </dl>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={copyFingerprint}
            className="inline-flex items-center gap-1 rounded-md border border-navy-100 px-2 py-1 hover:bg-navy-50">
            <Copy size={12} aria-hidden="true" /> Copy fingerprint
          </button>
          <span role="status" className="text-navy-400">{copyStatus}</span>
        </div>
      </div>
    </details>
  );
}
