import type { Metadata } from "next";
import { LegalDocument } from "@/components/legal-document";

export const metadata: Metadata = {
  title: "Điều khoản sử dụng",
  description: "Điều khoản sử dụng dịch vụ Smart Job Tracker cho ứng viên và nhà tuyển dụng.",
};

export default function TermsPage() {
  return <LegalDocument kind="terms" />;
}
