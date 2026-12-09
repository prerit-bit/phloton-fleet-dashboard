"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

interface Row {
  unit_number: number;
  node_id: string;
  node_name: string | null;
  first_seen_at: string;
}

/**
 * Admin-only: units auto-discovered from Anedya that no customer owns yet.
 * The `unassigned_units` view returns nothing for non-admins, so this
 * renders nothing for customers (and nothing if the registry SQL hasn't run).
 */
export default function UnassignedUnits({ refreshKey }: { refreshKey?: unknown }) {
  const [rows, setRows] = useState<Row[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!supabase) return;
      const { data, error } = await supabase
        .from("unassigned_units")
        .select("unit_number, node_id, node_name, first_seen_at");
      if (!cancelled) setRows(error || !data ? [] : (data as Row[]));
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  if (rows.length === 0) return null;

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
      <h2 className="text-sm font-semibold text-navy-800">
        Unassigned units ({rows.length})
      </h2>
      <p className="mb-3 text-xs text-navy-200">
        Detected in Anedya, visible only to admins. Add a device_owners row to show a unit to a customer.
      </p>
      <ul className="divide-y divide-amber-100 text-sm">
        {rows.map((r) => (
          <li key={r.unit_number} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
            <Link href={`/unit/${r.unit_number}`} className="font-medium text-teal-600 hover:underline">
              Unit {r.unit_number}
              {r.node_name ? ` · ${r.node_name}` : ""}
            </Link>
            <span className="text-xs text-navy-200">
              first seen{" "}
              {new Date(r.first_seen_at).toLocaleString("en-IN", {
                timeZone: "Asia/Kolkata",
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
