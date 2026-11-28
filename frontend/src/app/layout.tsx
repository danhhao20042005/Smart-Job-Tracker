import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/context/auth-context";
import { QueryProvider } from "@/context/query-provider";

export const metadata: Metadata = {
  title: "Smart Job Tracker",
  description:
    "Quản lý quy trình ứng tuyển việc làm thông minh - Theo dõi trạng thái, phân tích dữ liệu, tối ưu cơ hội.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" className="h-full">
      <body className="min-h-full font-sans antialiased">
        <QueryProvider>
          <AuthProvider>{children}</AuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
