import type { Metadata } from "next";
import Link from "next/link";
import ThemeToggle from "@/components/theme-toggle";
import "./globals.css";

export const metadata: Metadata = {
  title: "Miniutes",
  description: "Local-first meeting minutes",
};

const themeScript = `
(function () {
  try {
    var stored = localStorage.getItem("miniutes-theme");
    var prefersDark =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches;
    var dark = stored === "dark" || (stored !== "light" && prefersDark);
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="flex min-h-screen flex-col bg-paper font-sans text-ink antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:border focus:border-line focus:bg-paper focus:px-3 focus:py-2 focus:text-sm focus:text-ink focus:outline-none focus:ring-2 focus:ring-accent"
        >
          Skip to content
        </a>
        <header className="sticky top-0 z-10 border-b border-line bg-paper">
          <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-4 py-4">
            <Link
              href="/"
              className="inline-flex items-baseline gap-1.5 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
            >
              <span className="text-lg font-semibold tracking-tight text-ink">
                Miniutes
              </span>
              <span className="hidden text-xs text-muted sm:inline">
                meeting minutes
              </span>
            </Link>
            <div className="flex items-center gap-3 sm:gap-4">
              <nav aria-label="Primary" className="flex items-center gap-4 text-sm">
                <Link
                  href="/"
                  className="rounded-sm text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
                >
                  Meetings
                </Link>
              </nav>
              <ThemeToggle />
            </div>
          </div>
        </header>
        <main
          id="main-content"
          className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:py-10"
        >
          {children}
        </main>
        <footer className="border-t border-line">
          <div className="mx-auto flex w-full max-w-3xl flex-col items-center justify-between gap-1 px-4 py-4 text-xs text-muted sm:flex-row">
            <span>Miniutes — local-first meeting minutes</span>
            <span>Stored locally. No accounts, no cloud.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
