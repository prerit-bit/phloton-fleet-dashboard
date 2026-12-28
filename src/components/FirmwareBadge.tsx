"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import UnitBadgePopover from "@/components/UnitBadgePopover";
import type { FirmwareIdentity } from "@/lib/live-readings";

const reportedTime = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "Asia/Kolkata",
});

type FirmwareBadgeProps = {
  firmware: FirmwareIdentity;
  capturedAtMs: number;
};

export default function FirmwareBadge({ firmware, capturedAtMs }: FirmwareBadgeProps) {
  return (
    <UnitBadgePopover
      badge={<span className="truncate">Firmware v{firmware.version}</span>}
      tone="border-navy-100 bg-surface text-navy-800"
      title="Firmware details"
      closeLabel="Close firmware details"
    >
      <FirmwareDetails firmware={firmware} capturedAtMs={capturedAtMs} />
    </UnitBadgePopover>
  );
}

function FirmwareDetails({ firmware, capturedAtMs }: FirmwareBadgeProps) {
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
    <dl className="max-h-[min(60dvh,22rem)] divide-y divide-navy-100 overflow-y-auto text-xs text-navy-800">
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-4 py-3">
        <dt className="text-navy-200">Release counter</dt>
        <dd className="font-medium tabular-nums">{firmware.releaseCounter}</dd>
      </div>
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-4 py-3">
        <dt className="text-navy-200">Last reported</dt>
        <dd><time dateTime={new Date(capturedAtMs).toISOString()}>{reportedTime.format(capturedAtMs)} IST</time></dd>
      </div>
      <div className="space-y-2 px-4 py-3">
        <dt className="text-navy-200">SHA-256 fingerprint</dt>
        <dd>
          <code className="block select-all break-all rounded-md bg-navy-50 px-2.5 py-2 font-mono">{firmware.sha256}</code>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" onClick={copyFingerprint}
              className="inline-flex items-center gap-1 rounded-md border border-navy-100 px-2.5 py-1.5 font-medium hover:bg-navy-50">
              <Copy size={12} aria-hidden="true" /> Copy fingerprint
            </button>
            <span role="status" className="text-navy-200">{copyStatus}</span>
          </div>
        </dd>
      </div>
    </dl>
  );
}
