import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";
import { createServerSupabase } from "@/lib/supabase/server";
import UserMenu from "@/components/UserMenu";
import DashboardWidth from "@/components/DashboardWidth";
import ThemeToggle from "@/components/ThemeToggle";
import { THEME_INIT_SCRIPT } from "@/lib/theme";

// Pages that should render bare (no app chrome) regardless of session
// — login + password-recovery (a recovery session is authenticated but
// the user must stay on /reset-password to set a new password).
const BARE_PATHS = new Set<string>(["/login", "/reset-password"]);

export const metadata: Metadata = {
  title: "Phloton Dashboard",
  description: "AI-powered cold chain device monitoring by Enhanced Innovations",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = headers().get("x-phloton-pathname") ?? "";
  const showChrome = !!user && !BARE_PATHS.has(pathname);

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <link
          rel="stylesheet"
          href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
          crossOrigin=""
        />
      </head>
      <body className="min-h-screen bg-navy-50 antialiased">
        {showChrome ? (
          <>
            {/* Top nav (signed-in) */}
            <nav className="sticky top-0 z-50 border-b border-navy-100 bg-surface/80 backdrop-blur-md">
              <DashboardWidth as="div" className="flex flex-wrap items-center justify-between gap-2 py-3">
                <a href="/" className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-500">
                    <span className="text-sm font-bold text-white">P</span>
                  </div>
                  <span className="text-lg font-bold text-navy-800">
                    Phloton{" "}
                    <span className="font-normal text-navy-200">Dashboard</span>
                  </span>
                </a>
                <div className="flex items-center gap-2 sm:gap-3">
                  <ThemeToggle />
                  <UserMenu email={user?.email ?? ""} />
                </div>
              </DashboardWidth>
            </nav>
            <DashboardWidth as="main" className="py-6">
              {children}
            </DashboardWidth>
          </>
        ) : (
          <>
            <div className="fixed right-4 top-4 z-50">
              <ThemeToggle />
            </div>
            {children}
          </>
        )}
      </body>
    </html>
  );
}
