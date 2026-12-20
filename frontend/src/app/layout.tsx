import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/context/auth-context";
import { QueryProvider } from "@/context/query-provider";
import { LanguageProvider } from "@/context/language-context";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "https://smartjobtracker.vn";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: "Smart Job Tracker – Quản lý ứng tuyển & Tối ưu CV bằng AI",
    template: "%s | Smart Job Tracker",
  },
  description:
    "Nền tảng quản lý hành trình ứng tuyển thông minh tích hợp AI Match Score, tạo CV chuẩn ATS, luyện phỏng vấn giả lập, Chrome Extension 1-Click và đồng bộ Telegram/Google Calendar.",
  keywords: [
    "Smart Job Tracker",
    "quản lý ứng tuyển",
    "AI Match Score",
    "tạo CV ATS",
    "phỏng vấn giả lập AI",
    "tìm việc làm IT",
  ],
  openGraph: {
    type: "website",
    locale: "vi_VN",
    url: APP_URL,
    siteName: "Smart Job Tracker",
    title: "Smart Job Tracker – Nâng tầm cơ hội nghề nghiệp với AI",
    description:
      "Theo dõi đơn ứng tuyển, chấm điểm CV-JD bằng Gemini AI, luyện phỏng vấn và nhận nhắc lịch tự động qua Telegram & Google Calendar.",
    images: [
      {
        url: "/og-cover.svg",
        width: 1200,
        height: 630,
        alt: "Smart Job Tracker – AI Career Copilot",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Smart Job Tracker – Quản lý ứng tuyển & Tối ưu CV bằng AI",
    description:
      "Theo dõi đơn ứng tuyển, chấm điểm CV-JD bằng Gemini AI và luyện phỏng vấn giả lập.",
    images: ["/og-cover.svg"],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className="h-full">
      <body className="min-h-full font-sans antialiased">
        <LanguageProvider>
          <QueryProvider>
            <AuthProvider>{children}</AuthProvider>
          </QueryProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
