import type { Metadata, Viewport } from "next";
import { Hind_Siliguri } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

// Bangla webfont with proper conjunct rendering.
// If your build environment cannot reach Google Fonts, remove this and
// add a CSS @import in globals.css instead (see README).
const banglaFont = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-bangla",
  display: "swap",
});

export const metadata: Metadata = {
  title: "ভোটার খুঁজুন — ভোটার তালিকা সার্চ",
  description:
    "নির্বাচন কমিশনের ফরম-১ ভোটার তালিকার PDF আপলোড করে নাম, ভোটার নং, ক্রমিক নং, পিতার নাম বা জন্ম সাল দিয়ে সেকেন্ডেই ভোটার খুঁজুন। ডেটা আপনার ব্রাউজারেই থাকে।",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#14663c",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="bn" className={banglaFont.variable}>
      <body>{children}</body>
    </html>
  );
}
