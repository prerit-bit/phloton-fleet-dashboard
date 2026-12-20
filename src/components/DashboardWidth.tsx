"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

export default function DashboardWidth({
  as: Element,
  className,
  children,
}: {
  as: "div" | "main";
  className: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const widthClass = pathname?.startsWith("/unit/")
    ? "unit-detail-width"
    : "mx-auto max-w-7xl px-4 sm:px-6";

  return <Element className={widthClass + " " + className}>{children}</Element>;
}
