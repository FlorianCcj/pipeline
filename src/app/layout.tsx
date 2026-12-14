import type { Metadata } from "next";
import { Atkinson_Hyperlegible, Zilla_Slab } from "next/font/google";
import { SYSTEM_THEME_SCRIPT } from "@/presentation/theme/system-theme";
import "./globals.css";

// Fiche design system: Atkinson Hyperlegible for text, Zilla Slab for headings. Code uses the system
// monospace font (Tailwind's default font-mono): no web font for a few <code> tags (issue #18).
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

export const metadata: Metadata = {
  title: "Pipeline",
  description: "Suivi de prospects",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      className={`${fontSans.variable} ${fontDisplay.variable} h-full antialiased`}
      // The theme script adds the `dark` class before React hydrates (issue #15).
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: SYSTEM_THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
