import type { Metadata } from "next";
import { Atkinson_Hyperlegible, Geist_Mono, Zilla_Slab } from "next/font/google";
import "./globals.css";

// Fiche design system: Atkinson Hyperlegible for text, Zilla Slab for headings.
const fontSans = Atkinson_Hyperlegible({
  variable: "--font-sans",
  weight: ["400", "700"],
  subsets: ["latin"],
});

const fontDisplay = Zilla_Slab({
  variable: "--font-display",
  weight: ["500", "600"],
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Pipeline",
  description: "Suivi de prospects",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      className={`${fontSans.variable} ${fontDisplay.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
