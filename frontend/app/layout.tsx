import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });

/** Title and description for browser tabs and search results. */
export const metadata: Metadata = {
  title: "Property investment calculator",
  description: "See what an Australian investment property costs you each week, including strata, rates, water and land tax.",
};

/** Root layout: the font and page language for every route. */
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-AU" className={archivo.variable}>
      <body>{children}</body>
    </html>
  );
}
