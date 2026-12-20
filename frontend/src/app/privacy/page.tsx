import type { Metadata } from "next";
import { LegalDocument } from "@/components/legal-document";

export const metadata: Metadata = {
  title: "Chính sách bảo mật",
  description: "Chính sách bảo mật dữ liệu cá nhân và CV trên Smart Job Tracker.",
};

export default function PrivacyPage() {
  return <LegalDocument kind="privacy" />;
}
