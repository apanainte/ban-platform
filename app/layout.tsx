import type { Metadata } from "next";
import { Bricolage_Grotesque, Hanken_Grotesk } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { contactEmail } from "@/lib/messages";
import banLogo from "@/public/ban-logo.png";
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
            {/* The BAN logo, as in the board mock-up (ADR-027). The file is
                small already, so it is served as it is. */}
            <Link href="/" className="brand">
              <Image src={banLogo} alt="BEST Alumni Network" height={48} unoptimized />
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
