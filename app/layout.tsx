import type { Metadata } from "next";
import { Bricolage_Grotesque, Hanken_Grotesk } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { contactEmail } from "@/lib/messages";
import "./globals.css";

// The board mock-up's fonts (ADR-027). next/font downloads them at build time
// and serves them from our own site, so no visitor's browser calls Google.
const bodyFont = Hanken_Grotesk({
  subsets: ["latin", "latin-ext"],
  variable: "--font-body",
  display: "swap",
});
const headingFont = Bricolage_Grotesque({
  subsets: ["latin", "latin-ext"],
  variable: "--font-heading",
  display: "swap",
});

export const metadata: Metadata = {
  title: "BAN members platform",
  description: "Members platform for the BEST Alumni Network.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${bodyFont.variable} ${headingFont.variable}`}>
      <body>
        <header className="site-header">
          <div className="site-bar">
            {/* A wordmark until the board provides the BAN logo file (ADR-027). */}
            <Link href="/" className="brand">
              BEST Alumni Network
            </Link>
          </div>
        </header>
        <div className="page">{children}</div>
        <footer className="site-footer">
          <div className="site-bar">
            <span>BEST Alumni Network</span>
            <span>
              Questions? Write to <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
