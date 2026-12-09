import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Fraunces, Inter, Mrs_Saint_Delafield } from "next/font/google";
import { FLAGS_SCRIPT } from "@/lib/capabilities";
import { GREETING } from "@/components/welcome";
import { jsonLd, site, siteUrl } from "@/lib/content";
import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  display: "swap",
  axes: ["opsz"],
});
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
// The open book on the portico stand. Not preloaded: only the book's pages
// (drawn once the world loads) and its spread overlay ask for them.
const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  variable: "--font-cormorant",
  display: "swap",
  style: ["normal", "italic"],
  preload: false,
});
const delafield = Mrs_Saint_Delafield({ subsets: ["latin"], weight: "400", variable: "--font-delafield", display: "swap", preload: false });

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: {
    default: site.profile.name,
    template: `%s · ${site.profile.name}`,
  },
  // Third person in full, so search doesn't borrow the page's first-person
  // "my growth" line to finish the snippet.
  description: `Explore the life and work of ${site.profile.name}. You can find projects, videos, and moments that represent his growth and curiosity.`,
  // A shared link shows the welcome screen and one line, and keeps the rest
  // for whoever walks in. Search still gets the full description above.
  openGraph: {
    type: "website",
    siteName: site.profile.name,
    title: GREETING,
    description: site.profile.intro[0],
    url: "/",
  },
  twitter: { card: "summary_large_image" },
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#efeae2",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fraunces.variable} ${inter.variable} ${cormorant.variable} ${delafield.variable}`} suppressHydrationWarning>
      <head>
        {/* Sets data-webgl / data-motion / data-save before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: FLAGS_SCRIPT }} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd()) }}
        />
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
