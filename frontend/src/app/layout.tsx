import type { Metadata } from "next";
import {
  Noto_Sans_Devanagari,
  Noto_Sans_Telugu,
  Space_Grotesk,
  Urbanist,
} from "next/font/google";
import "./globals.css";

const urbanist = Urbanist({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-urbanist",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  weight: ["400", "600", "700"],
  variable: "--font-devanagari",
  display: "swap",
});

const notoTelugu = Noto_Sans_Telugu({
  subsets: ["telugu"],
  weight: ["400", "600", "700"],
  variable: "--font-telugu",
  display: "swap",
});

export const metadata: Metadata = {
  title: "MedBridge — From Chaos to Action · The Gemini Life Bridge",
  description:
    "Stateless, 5-layer verified multilingual clinical triage assistant powered by Gemini Flash.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${urbanist.variable} ${spaceGrotesk.variable} ${notoDevanagari.variable} ${notoTelugu.variable}`}
      suppressHydrationWarning
    >
      <body className="font-sans antialiased selection:bg-emerald-500/20">{children}</body>
    </html>
  );
}
