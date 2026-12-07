import type { Metadata } from "next";
import { Tajawal, Almarai } from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import "./globals.css";

const tajawal = Tajawal({
  subsets: ["arabic"],
  weight: ["400", "500", "700"],
  variable: "--font-tajawal",
});
const kufi = Almarai({
  subsets: ["arabic"],
  weight: ["400", "700", "800"],
  variable: "--font-kufi",
});

const title = "مِشكاة — خطط حفظ القرآن الكريم ومراجعته";
const description =
  "منصة لإعداد خطط حفظ القرآن الكريم ومراجعته بحسب المقدار وعدد اللقاءات الأسبوعية، في جدول جاهز للطباعة يشمل الحفظ الجديد والمراجعة القريبة والبعيدة والاختبارات.";

export const metadata: Metadata = {
  metadataBase: new URL("https://mishkat-hifz-planner.vercel.app"),
  title: {
    default: title,
    template: "%s | مِشكاة",
  },
  description,
  applicationName: "مِشكاة",
  openGraph: {
    type: "website",
    locale: "ar",
    siteName: "مِشكاة",
    title,
    description,
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${tajawal.variable} ${kufi.variable}`}
    >
      <body className="flex min-h-screen flex-col antialiased">
        <SiteHeader />
        <main className="flex-1">{children}</main>
      </body>
    </html>
  );
}
