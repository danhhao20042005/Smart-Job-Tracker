"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import {
  FileText,
  Loader2,
  Copy,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  TrendingUp,
  Crown,
  Mic,
  ArrowRight,
} from "lucide-react";
import type {
  AIMatchScoreResponse,
  AICoverLetterResponse,
  JobOut,
} from "@/lib/types";
import apiClient from "@/lib/api-client";
import { useLanguage } from "@/context/language-context";

async function fetchMatchScore(
  jobId: number,
  jobDescription: string
): Promise<AIMatchScoreResponse> {
  const { data } = await apiClient.post(
    `/api/v1/ai/jobs/${jobId}/match-score`,
    { job_description: jobDescription }
  );
  return data;
}

async function fetchCoverLetter(
  jobId: number,
  companyName?: string,
  positionTitle?: string
): Promise<AICoverLetterResponse> {
  const { data } = await apiClient.post(
    `/api/v1/ai/jobs/${jobId}/cover-letter`,
    { company_name: companyName, position_title: positionTitle }
  );
  return data;
}

function ScoreGauge({ score }: { score: number }) {
  const { pick } = useLanguage();
  const color =
    score >= 75
      ? "bg-emerald-600"
      : score >= 50
      ? "bg-amber-500"
      : "bg-rose-600";

  const textColor =
    score >= 75
      ? "text-emerald-700"
      : score >= 50
      ? "text-amber-700"
      : "text-rose-700";

  const label =
    score >= 75
      ? pick("Phù hợp cao", "Strong match")
      : score >= 50
      ? pick("Phù hợp vừa", "Moderate match")
      : pick("Cần cải thiện", "Needs work");

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative w-28 h-28">
        <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
          <circle
            cx="50"
            cy="50"
            r="40"
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="10"
          />
          <circle
            cx="50"
            cy="50"
            r="40"
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${(score / 100) * 251.2} 251.2`}
            className="transition-all duration-150 ease-out"
            style={{
              stroke:
                score >= 75
                  ? "#10b981"
                  : score >= 50
                  ? "#f59e0b"
                  : "#f43f5e",
            }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={`text-2xl font-black ${textColor}`}>{score}</span>
          <span className="text-[9px] text-[var(--color-text-muted)] font-medium">/ 100</span>
        </div>
      </div>

      <div className="w-full">
        <div className="flex justify-between text-[10px] text-[var(--color-text-muted)] mb-1">
          <span>{pick("Độ phù hợp", "Match score")}</span>
          <span className={`font-semibold ${textColor}`}>{label}</span>
        </div>
        <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
          <div
            className={`h-full rounded-full ${color} transition-all duration-150 ease-out`}
            style={{ width: `${score}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function BadgeList({
  items,
  variant,
  label,
  icon,
}: {
  items: string[];
  variant: "danger" | "success" | "info";
  label: string;
  icon: React.ReactNode;
}) {
  const { pick } = useLanguage();
  const [expanded, setExpanded] = useState(false);
  const styles = {
    danger: "bg-rose-500/10 text-rose-700 border-rose-500/20",
    success: "bg-emerald-500/10 text-emerald-700 border-emerald-500/20",
    info: "bg-indigo-500/10 text-indigo-700 border-indigo-500/20",
  };

  if (!items.length) return null;

  const visible = expanded ? items : items.slice(0, 4);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-secondary)]">
        {icon}
        {label} ({items.length})
      </div>
      <div className="flex flex-wrap gap-1.5">
        {visible.map((item, i) => (
          <span
            key={i}
            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium border ${styles[variant]}`}
          >
            {item}
          </span>
        ))}
      </div>
      {items.length > 4 && (
        <button
          onClick={() => setExpanded(!expanded)}
          className="flex items-center gap-1 text-[10px] text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)] transition-colors"
        >
          {expanded ? (
            <>
              <ChevronUp className="w-3 h-3" /> {pick("Ẩn bớt", "Show less")}
            </>
          ) : (
            <>
              <ChevronDown className="w-3 h-3" /> {pick(`Xem thêm ${items.length - 4}`, `Show ${items.length - 4} more`)}
            </>
          )}
        </button>
      )}
    </div>
  );
}

interface AIInsightsPanelProps {
  job: JobOut;
}

export function AIInsightsPanel({ job }: AIInsightsPanelProps) {
  const { pick } = useLanguage();
  const [jdText, setJdText] = useState("");
  const [matchResult, setMatchResult] = useState<AIMatchScoreResponse | null>(null);
  const [coverLetter, setCoverLetter] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const matchMutation = useMutation({
    mutationFn: () => fetchMatchScore(job.id, jdText),
    onSuccess: (data) => setMatchResult(data),
  });

  const coverLetterMutation = useMutation({
    mutationFn: () =>
      fetchCoverLetter(job.id, job.company_name, job.position_title),
    onSuccess: (data) => setCoverLetter(data.cover_letter),
  });

  const handleCopy = () => {
    navigator.clipboard.writeText(coverLetter).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  };

  return (
    <div className="space-y-6 pt-2">
      {/* ── Section 1: Match Score ─────────────────────────────────────────── */}
      <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden">
        <div className="flex items-center gap-2.5 p-4 border-b border-[var(--color-border)]">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/15 flex items-center justify-center">
            <FileText className="w-4 h-4 text-indigo-700" aria-hidden="true" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-[var(--color-text-primary)]">
              {pick("Phân tích độ phù hợp CV", "CV Match Score Analysis")}
            </h4>
            <p className="text-[10px] text-[var(--color-text-muted)]">
              {pick(
                "Dán mô tả công việc để Gemini AI so sánh với CV của bạn",
                "Paste the job description for Gemini AI to compare against your CV"
              )}
            </p>
          </div>
        </div>

        <div className="p-4 space-y-4">
          <textarea
            id="ai-jd-textarea"
            value={jdText}
            onChange={(e) => setJdText(e.target.value)}
            placeholder={pick(
              "Dán nội dung mô tả công việc (JD) vào đây...",
              "Paste the Job Description (JD) here..."
            )}
            rows={5}
            className="input text-xs resize-none w-full font-mono"
          />

          {matchMutation.isError && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 text-xs">
              <p className="font-semibold mb-1">
                {(matchMutation.error as { response?: { data?: { detail?: string } } })
                  ?.response?.data?.detail ||
                  pick("Đã xảy ra lỗi khi phân tích. Vui lòng thử lại.", "Analysis failed. Please try again.")}
              </p>
              {(matchMutation.error as { response?: { status?: number } })?.response?.status === 402 && (
                <Link
                  href="/pricing"
                  className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-500 text-white font-semibold text-xs transition-colors"
                >
                  <Crown className="w-3.5 h-3.5" />
                  {pick("Nâng cấp gói PRO qua Ví MoMo (99.000đ/tháng) →", "Upgrade to PRO with MoMo (99,000₫/month) →")}
                </Link>
              )}
            </div>
          )}

          <button
            id="ai-match-score-btn"
            onClick={() => matchMutation.mutate()}
            disabled={matchMutation.isPending || !jdText.trim() || jdText.length < 10}
            className="btn btn-primary text-xs w-full justify-center"
          >
            {matchMutation.isPending ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />{" "}
                {pick("Đang phân tích...", "Analyzing...")}
              </>
            ) : (
              <>{pick("Phân tích với Gemini AI", "Analyze with Gemini AI")}</>
            )}
          </button>

          {matchResult && (
            <div className="space-y-4 pt-2 animate-fade-in">
              <ScoreGauge score={matchResult.match_score} />

              <div className="grid gap-3">
                <BadgeList
                  items={matchResult.strengths}
                  variant="success"
                  label={pick("Điểm mạnh", "Strengths")}
                  icon={<TrendingUp className="w-3.5 h-3.5 text-emerald-700" />}
                />
                <BadgeList
                  items={matchResult.missing_keywords}
                  variant="danger"
                  label={pick("Từ khóa còn thiếu", "Missing keywords")}
                  icon={<AlertTriangle className="w-3.5 h-3.5 text-rose-700" />}
                />
                <BadgeList
                  items={matchResult.improvements}
                  variant="info"
                  label={pick("Đề xuất cải thiện", "Suggested improvements")}
                  icon={<TrendingUp className="w-3.5 h-3.5 text-indigo-700" />}
                />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── Section 2: Cover Letter Generator ────────────────────────────────── */}
      <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden">
        <div className="flex items-center gap-2.5 p-4 border-b border-[var(--color-border)]">
          <div className="w-8 h-8 rounded-lg bg-violet-500/15 flex items-center justify-center">
            <FileText className="w-4 h-4 text-violet-700" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-[var(--color-text-primary)]">
              {pick("Tạo Thư xin việc bằng AI", "AI Cover Letter Generator")}
            </h4>
            <p className="text-[10px] text-[var(--color-text-muted)]">
              {pick(
                "Gemini sẽ viết thư xin việc dựa trên CV và thông tin công việc",
                "Gemini drafts a tailored cover letter from your CV and job details"
              )}
            </p>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex gap-2 text-[10px] text-[var(--color-text-muted)]">
            <span className="px-2 py-1 rounded-md bg-slate-100 border border-slate-200">
              {job.company_name}
            </span>
            <span className="px-2 py-1 rounded-md bg-slate-100 border border-slate-200">
              {job.position_title}
            </span>
          </div>

          {coverLetterMutation.isError && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 text-xs">
              <p className="font-semibold mb-1">
                {(coverLetterMutation.error as { response?: { data?: { detail?: string } } })
                  ?.response?.data?.detail ||
                  pick("Đã xảy ra lỗi khi tạo thư xin việc. Vui lòng thử lại.", "Failed to generate cover letter. Please try again.")}
              </p>
              {(coverLetterMutation.error as { response?: { status?: number } })?.response?.status === 402 && (
                <Link
                  href="/pricing"
                  className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-500 text-white font-semibold text-xs transition-colors"
                >
                  <Crown className="w-3.5 h-3.5" />
                  {pick("Nâng cấp gói PRO qua Ví MoMo (99.000đ/tháng) →", "Upgrade to PRO with MoMo (99,000₫/month) →")}
                </Link>
              )}
            </div>
          )}

          <button
            id="ai-cover-letter-btn"
            onClick={() => coverLetterMutation.mutate()}
            disabled={coverLetterMutation.isPending}
            className="btn text-xs w-full justify-center"
            style={{
              background: "var(--color-accent)",
              border: "1px solid var(--color-accent)",
              color: "#fff",
            }}
          >
            {coverLetterMutation.isPending ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />{" "}
                {pick("Đang viết thư xin việc...", "Writing cover letter...")}
              </>
            ) : (
              <>{pick("Tạo Thư xin việc bằng AI", "Generate AI Cover Letter")}</>
            )}
          </button>

          {coverLetter && (
            <div className="space-y-2 animate-fade-in">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-[var(--color-text-muted)] font-medium">
                  {pick("Thư xin việc đã tạo (có thể chỉnh sửa)", "Generated cover letter (editable)")}
                </span>
                <button
                  id="ai-copy-cover-letter-btn"
                  onClick={handleCopy}
                  className="flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-medium transition-all"
                  style={{
                    background: copied
                      ? "rgba(16,185,129,0.15)"
                      : "rgba(255,255,255,0.05)",
                    color: copied ? "rgb(52,211,153)" : "var(--color-text-muted)",
                    border: `1px solid ${copied ? "rgba(16,185,129,0.3)" : "transparent"}`,
                  }}
                >
                  {copied ? (
                    <>
                      <CheckCheck className="w-3 h-3" /> {pick("Đã sao chép!", "Copied!")}
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" /> {pick("Sao chép", "Copy")}
                    </>
                  )}
                </button>
              </div>
              <textarea
                id="ai-cover-letter-result"
                value={coverLetter}
                onChange={(e) => setCoverLetter(e.target.value)}
                rows={14}
                className="input text-xs resize-y w-full font-mono leading-relaxed"
              />
            </div>
          )}
        </div>
      </section>

      {/* ── Section 3: AI Mock Interview CTA ───────────────────────────────── */}
      <section className="rounded-xl border border-pink-500/30 bg-white p-5 overflow-hidden">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-pink-500/20 text-pink-700 text-[10px] font-bold uppercase tracking-wider">
              <Mic className="w-3 h-3" />
              {pick("Tính năng mới", "New feature")}
            </div>
            <h4 className="text-sm font-bold text-[var(--color-text-primary)] flex items-center gap-2">
              {pick("Luyện phỏng vấn thử qua giọng nói", "Voice-Enabled AI Mock Interview")}
            </h4>
            <p className="text-xs text-slate-700">
              {pick("Mô phỏng buổi phỏng vấn thực tế với 5 câu hỏi sát theo JD vị trí ", "Simulate a realistic 5-question interview tailored to ")}
              <strong className="text-[var(--color-text-primary)]">{job.position_title}</strong>{" "}
              {pick("tại ", "at ")}
              <strong className="text-[var(--color-text-primary)]">{job.company_name}</strong>.{" "}
              {pick(
                "Hỗ trợ nhận diện giọng nói và chấm điểm chi tiết.",
                "Supports speech-to-text and detailed STAR scoring."
              )}
            </p>
          </div>

          <Link
            href={`/dashboard/jobs/${job.id}/mock-interview`}
            className="btn btn-primary shrink-0"
          >
            <span>{pick("Vào phòng phỏng vấn", "Start interview")}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </section>
    </div>
  );
}
