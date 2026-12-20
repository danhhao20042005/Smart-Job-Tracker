"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, Loader2, Search, Send, ShieldCheck, Unlock, CreditCard } from "lucide-react";
import apiClient from "@/lib/api-client";
import { useAuth } from "@/context/auth-context";
import { useLanguage } from "@/context/language-context";
import { LanguageSwitcher } from "@/components/language-switcher";
import { UserRole, type CandidateProfile, type ContactUnlock, type MoMoCreatePaymentResponse } from "@/lib/types";

interface CandidateResponse { items: CandidateProfile[]; total: number }

export default function TalentPoolPage() {
  const router = useRouter();
  const { user, isLoading, refreshUser } = useAuth();
  const { pick } = useLanguage();
  const [search, setSearch] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState("");
  const [company, setCompany] = useState("");
  const [position, setPosition] = useState("");
  const [message, setMessage] = useState("");
  const [inviting, setInviting] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [unlocking, setUnlocking] = useState<string | null>(null);
  const [buyingCredits, setBuyingCredits] = useState(false);
  const [contacts, setContacts] = useState<Record<string, ContactUnlock>>({});

  useEffect(() => {
    if (!isLoading && !user) router.replace("/login");
    if (!isLoading && user?.role !== UserRole.RECRUITER) router.replace("/dashboard");
  }, [isLoading, user, router]);

  const { data: candidateData, isLoading: loading, error: queryError, refetch } = useQuery<CandidateResponse>({
    queryKey: ["talent-pool", searchQuery],
    queryFn: async () => (await apiClient.get<CandidateResponse>("/api/v1/recruiter/candidates", {
      params: searchQuery ? { search: searchQuery } : {},
    })).data,
    enabled: !isLoading && user?.role === UserRole.RECRUITER,
  });
  const candidates = candidateData?.items || [];

  const invite = async (candidate: CandidateProfile) => {
    if (!position.trim() || !(company.trim() || user?.full_name)) {
      setError(pick("Nhập công ty và vị trí trước khi gửi lời mời.", "Enter company and position before sending an invitation."));
      return;
    }
    setInviting(candidate.candidate_id); setError(""); setNotice("");
    try {
      await apiClient.post(`/api/v1/recruiter/candidates/${candidate.candidate_id}/invite`, {
        company_name: company.trim() || user?.full_name || "",
        position_title: position,
        message: message || null,
      });
      setNotice(
        pick(
          `Đã gửi lời mời đến ${candidate.display_name}. Lời mời đã được thêm vào bảng công việc của ứng viên.`,
          `Invitation sent to ${candidate.display_name}. It has been added to their job board.`
        )
      );
    } catch (err: unknown) {
      const apiError = err as { response?: { data?: { detail?: string } } };
      setError(apiError.response?.data?.detail || pick("Không gửi được lời mời.", "Could not send invitation."));
    } finally { setInviting(null); }
  };

  const unlockContact = async (candidate: CandidateProfile) => {
    setUnlocking(candidate.candidate_id); setError(""); setNotice("");
    try {
      const response = await apiClient.post<ContactUnlock>(`/api/v1/recruiter/candidates/${candidate.candidate_id}/unlock-contact`);
      setContacts((previous) => ({ ...previous, [candidate.candidate_id]: response.data }));
      await refreshUser();
      setNotice(
        pick(
          `Đã mở khóa thông tin liên hệ. Còn lại ${response.data.credits_remaining} lượt.`,
          `Contact unlocked. ${response.data.credits_remaining} credits left.`
        )
      );
    } catch (err: unknown) {
      const apiError = err as { response?: { data?: { detail?: string } } };
      setError(apiError.response?.data?.detail || pick("Không thể mở khóa thông tin liên hệ của ứng viên này.", "Could not unlock this candidate's contact details."));
    } finally { setUnlocking(null); }
  };

  const buyCredits = async () => {
    setBuyingCredits(true); setError("");
    try {
      const response = await apiClient.post<MoMoCreatePaymentResponse>("/api/v1/payment/momo/buy-credits");
      window.location.href = response.data.pay_url;
    } catch (err: unknown) {
      const apiError = err as { response?: { data?: { detail?: string } } };
      setError(apiError.response?.data?.detail || pick("Không thể khởi tạo giao dịch mua lượt qua MoMo.", "Could not start the MoMo credit purchase."));
      setBuyingCredits(false);
    }
  };

  if (isLoading || !user || user.role !== UserRole.RECRUITER) return <div className="flex h-72 items-center justify-center"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between gap-4">
        <Link href="/dashboard" className="inline-flex items-center text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]">
          <ChevronLeft className="mr-1 h-4 w-4" />
          {pick("Quay lại bảng điều khiển", "Back to Dashboard")}
        </Link>
        <LanguageSwitcher />
      </div>

      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-indigo-700">
            <ShieldCheck className="h-5 w-5" />
            <span className="text-xs font-bold uppercase tracking-widest">
              {pick("Cổng nhà tuyển dụng", "Recruiter portal")}
            </span>
          </div>
          <h1 className="mt-2 text-3xl font-bold">{pick("Kho Ứng Viên (Talent Pool)", "Talent Pool")}</h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            {pick(
              "Tìm ứng viên đã bật Sẵn sàng nhận việc. Mở khóa email hoặc số điện thoại tốn 1 lượt.",
              "Find candidates with Open to Work enabled. Unlocking email or phone costs 1 credit."
            )}
          </p>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-[var(--color-border)] bg-white px-4 py-3">
          <div>
            <p className="text-xs text-slate-500">{pick("Lượt mở khóa", "Recruiter credits")}</p>
            <p className="text-lg font-bold">{user.recruiter_credits}</p>
          </div>
          <button className="btn btn-primary text-xs" onClick={() => void buyCredits()} disabled={buyingCredits}>
            {buyingCredits ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
            {pick("Mua 10 lượt · 199.000₫", "Buy 10 · 199,000₫")}
          </button>
        </div>
      </header>

      {(error || queryError) && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-700">
          {error || pick("Không tải được danh sách ứng viên.", "Could not load candidate list.")}
        </div>
      )}
      {notice && <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700">{notice}</div>}

      <section className="card grid gap-3 md:grid-cols-2">
        <label className="text-xs text-[var(--color-text-secondary)]">
          {pick("Công ty", "Company")}
          <input className="input mt-1 w-full" value={company} placeholder={user.full_name} onChange={(e) => setCompany(e.target.value)} />
        </label>
        <label className="text-xs text-[var(--color-text-secondary)]">
          {pick("Vị trí đang tuyển", "Open position")}
          <input className="input mt-1 w-full" value={position} onChange={(e) => setPosition(e.target.value)} placeholder={pick("VD: Lập trình viên Backend Cao cấp", "e.g., Senior Backend Engineer")} />
        </label>
        <label className="text-xs text-[var(--color-text-secondary)] md:col-span-2">
          {pick("Lời nhắn kèm theo (không bắt buộc)", "Optional message")}
          <textarea className="input mt-1 w-full" rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={pick("Chia sẻ ngắn về cơ hội và bước tiếp theo", "Briefly share the role and next steps")} />
        </label>
      </section>

      <form className="card flex flex-col gap-3 sm:flex-row" onSubmit={(event) => { event.preventDefault(); const nextQuery = search.trim(); if (nextQuery === searchQuery) void refetch(); else setSearchQuery(nextQuery); }}>
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" />
          <input className="input w-full pl-10" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={pick("Tìm theo kỹ năng, chức danh...", "Search by skills, title...")} />
        </div>
        <button className="btn btn-primary" disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          {pick("Tìm ứng viên", "Search candidates")}
        </button>
      </form>

      <div className="flex items-center justify-between text-sm text-[var(--color-text-secondary)]">
        <span>
          {candidateData?.total ?? candidates.length} {pick("hồ sơ phù hợp", "matching profiles")}
        </span>
      </div>

      {loading ? (
        <div className="flex h-48 items-center justify-center"><Loader2 className="animate-spin" /></div>
      ) : candidates.length ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {candidates.map((candidate) => (
            <article key={candidate.candidate_id} className="card space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{candidate.display_name}</h2>
                  <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                    {candidate.headline || pick("Ứng viên sẵn sàng trao đổi cơ hội mới.", "Candidate open to discussing new opportunities.")}
                  </p>
                </div>
                {candidate.match_score != null && (
                  <span className="shrink-0 rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-bold text-indigo-700">
                    {pick(`Độ phù hợp ${candidate.match_score}%`, `${candidate.match_score}% match`)}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {candidate.skills.map((skill) => (
                  <span key={skill} className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface-hover)] px-2.5 py-1 text-xs">
                    {skill}
                  </span>
                ))}
              </div>
              {candidate.experience.length > 0 && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    {pick("Kinh nghiệm", "Experience")}
                  </h3>
                  <ul className="space-y-1 text-sm text-[var(--color-text-secondary)]">
                    {candidate.experience.slice(0, 3).map((item, index) => (
                      <li key={index}>
                        <strong className="text-[var(--color-text-primary)]">{item.role}</strong>
                        {item.company ? ` · ${item.company}` : ""}
                        {item.dates ? ` · ${item.dates}` : ""}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {contacts[candidate.candidate_id] ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                  <p className="font-semibold">{pick("Thông tin liên hệ", "Contact details")}</p>
                  <p className="mt-1">
                    Email: <a className="underline" href={`mailto:${contacts[candidate.candidate_id].email}`}>{contacts[candidate.candidate_id].email}</a>
                  </p>
                  {contacts[candidate.candidate_id].phone_number && (
                    <p>
                      {pick("Điện thoại", "Phone")}:{" "}
                      <a className="underline" href={`tel:${contacts[candidate.candidate_id].phone_number}`}>
                        {contacts[candidate.candidate_id].phone_number}
                      </a>
                    </p>
                  )}
                </div>
              ) : (
                <button
                  className="btn btn-ghost w-full border border-[var(--color-border)]"
                  disabled={unlocking === candidate.candidate_id}
                  onClick={() => void unlockContact(candidate)}
                >
                  {unlocking === candidate.candidate_id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Unlock className="h-4 w-4" />}
                  {pick("Mở khóa liên hệ · 1 lượt", "Unlock contact · 1 credit")}
                </button>
              )}
              <button
                className="btn btn-primary w-full"
                disabled={inviting === candidate.candidate_id}
                onClick={() => void invite(candidate)}
              >
                {inviting === candidate.candidate_id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {pick("Gửi lời mời phỏng vấn", "Send interview invitation")}
              </button>
            </article>
          ))}
        </div>
      ) : (
        <div className="card py-12 text-center text-sm text-[var(--color-text-secondary)]">
          {pick(
            "Chưa có ứng viên phù hợp. Ứng viên cần bật Sẵn sàng nhận việc và tải lên CV trước khi xuất hiện trong tìm kiếm.",
            "No matching candidates yet. Candidates must enable Open to Work and upload a CV to appear in search."
          )}
        </div>
      )}
    </div>
  );
}
