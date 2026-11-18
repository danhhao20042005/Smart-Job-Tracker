"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import {
  Sparkles,
  Brain,
  FileText,
  Loader2,
  Copy,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Zap,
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

// ── API Calls ─────────────────────────────────────────────────────────────────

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

// ── Sub-components ────────────────────────────────────────────────────────────

function ScoreGauge({ score }: { score: number }) {
  const color =
    score >= 75
      ? "from-emerald-500 to-green-400"
      : score >= 50
      ? "from-amber-500 to-yellow-400"
      : "from-rose-500 to-red-400";

  const textColor =
    score >= 75
      ? "text-emerald-400"
      : score >= 50
      ? "text-amber-400"
      : "text-rose-400";

  const label =
    score >= 75 ? "Phù hợp cao" : score >= 50 ? "Phù hợp vừa" : "Cần cải thiện";

  return (
    <div className="flex flex-col items-center gap-3">
      {/* Circular gauge */}
      <div className="relative w-28 h-28">
        <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
          {/* Track */}
          <circle
            cx="50"
            cy="50"
            r="40"
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="10"
          />
          {/* Progress */}
          <circle
            cx="50"
            cy="50"
            r="40"
            fill="none"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={`${(score / 100) * 251.2} 251.2`}
            className={`transition-all duration-1000 ease-out`}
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

      {/* Progress bar */}
      <div className="w-full">
        <div className="flex justify-between text-[10px] text-[var(--color-text-muted)] mb-1">
          <span>Độ phù hợp</span>
          <span className={`font-semibold ${textColor}`}>{label}</span>
        </div>
        <div className="h-2 rounded-full bg-white/5 overflow-hidden">
          <div
            className={`h-full rounded-full bg-gradient-to-r ${color} transition-all duration-1000 ease-out`}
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
  const [expanded, setExpanded] = useState(false);
  const styles = {
    danger: "bg-rose-500/10 text-rose-400 border-rose-500/20",
    success: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    info: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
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
            <><ChevronUp className="w-3 h-3" /> Ẩn bớt</>
          ) : (
            <><ChevronDown className="w-3 h-3" /> Xem thêm {items.length - 4}</>
          )}
        </button>
      )}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

interface AIInsightsPanelProps {
  job: JobOut;
}

export function AIInsightsPanel({ job }: AIInsightsPanelProps) {
  // Match Score State
  const [jdText, setJdText] = useState("");
  const [matchResult, setMatchResult] = useState<AIMatchScoreResponse | null>(null);

  // Cover Letter State
  const [coverLetter, setCoverLetter] = useState<string>("");
  const [copied, setCopied] = useState(false);

  // ── Mutations ──────────────────────────────────────────────────────────────
  const matchMutation = useMutation({
    mutationFn: () => fetchMatchScore(job.id, jdText),
    onSuccess: (data) => setMatchResult(data),
  });

  const coverLetterMutation = useMutation({
    mutationFn: () =>
      fetchCoverLetter(job.id, job.company_name, job.position_title),
    onSuccess: (data) => setCoverLetter(data.cover_letter),
  });

  // ── Copy to clipboard ──────────────────────────────────────────────────────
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
        {/* Header */}
        <div className="flex items-center gap-2.5 p-4 border-b border-[var(--color-border)]">
          <div className="w-8 h-8 rounded-lg bg-indigo-500/15 flex items-center justify-center">
            <Brain className="w-4 h-4 text-indigo-400" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Phân tích độ phù hợp CV
            </h4>
            <p className="text-[10px] text-[var(--color-text-muted)]">
              Dán mô tả công việc để Gemini AI so sánh với CV của bạn
            </p>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 space-y-4">
          <textarea
            id="ai-jd-textarea"
            value={jdText}
            onChange={(e) => setJdText(e.target.value)}
            placeholder="Dán nội dung mô tả công việc (Job Description) vào đây..."
            rows={5}
            className="input text-xs resize-none w-full font-mono"
          />

          {matchMutation.isError && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs">
              <p className="font-semibold mb-1">
                {(matchMutation.error as { response?: { data?: { detail?: string } } })
                  ?.response?.data?.detail || "Đã xảy ra lỗi khi phân tích. Vui lòng thử lại."}
              </p>
              {(matchMutation.error as { response?: { status?: number } })?.response?.status === 402 && (
                <Link
                  href="/pricing"
                  className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-500 text-white font-semibold text-xs transition-colors"
                >
                  <Crown className="w-3.5 h-3.5" />
                  Nâng cấp gói PRO qua Ví MoMo (99.000đ/tháng) →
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
              <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang phân tích...</>
            ) : (
              <><Zap className="w-3.5 h-3.5" /> Phân tích với Gemini AI</>
            )}
          </button>

          {/* Results */}
          {matchResult && (
            <div className="space-y-4 pt-2 animate-fade-in">
              <ScoreGauge score={matchResult.match_score} />

              <div className="grid gap-3">
                <BadgeList
                  items={matchResult.strengths}
                  variant="success"
                  label="Điểm mạnh"
                  icon={<TrendingUp className="w-3.5 h-3.5 text-emerald-400" />}
                />
                <BadgeList
                  items={matchResult.missing_keywords}
                  variant="danger"
                  label="Từ khóa còn thiếu"
                  icon={<AlertTriangle className="w-3.5 h-3.5 text-rose-400" />}
                />
                <BadgeList
                  items={matchResult.improvements}
                  variant="info"
                  label="Đề xuất cải thiện"
                  icon={<Sparkles className="w-3.5 h-3.5 text-indigo-400" />}
                />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── Section 2: Cover Letter Generator ────────────────────────────────── */}
      <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] overflow-hidden">
        {/* Header */}
        <div className="flex items-center gap-2.5 p-4 border-b border-[var(--color-border)]">
          <div className="w-8 h-8 rounded-lg bg-violet-500/15 flex items-center justify-center">
            <FileText className="w-4 h-4 text-violet-400" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Tạo Cover Letter bằng AI
            </h4>
            <p className="text-[10px] text-[var(--color-text-muted)]">
              Gemini sẽ viết cover letter dựa trên CV và thông tin công việc
            </p>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3">
          {/* Context preview */}
          <div className="flex gap-2 text-[10px] text-[var(--color-text-muted)]">
            <span className="px-2 py-1 rounded-md bg-white/5 border border-white/10">
              🏢 {job.company_name}
            </span>
            <span className="px-2 py-1 rounded-md bg-white/5 border border-white/10">
              💼 {job.position_title}
            </span>
          </div>

          {coverLetterMutation.isError && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs">
              <p className="font-semibold mb-1">
                {(coverLetterMutation.error as { response?: { data?: { detail?: string } } })
                  ?.response?.data?.detail || "Đã xảy ra lỗi khi tạo cover letter. Vui lòng thử lại."}
              </p>
              {(coverLetterMutation.error as { response?: { status?: number } })?.response?.status === 402 && (
                <Link
                  href="/pricing"
                  className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-pink-600 hover:bg-pink-500 text-white font-semibold text-xs transition-colors"
                >
                  <Crown className="w-3.5 h-3.5" />
                  Nâng cấp gói PRO qua Ví MoMo (99.000đ/tháng) →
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
              background: "linear-gradient(135deg, rgba(139,92,246,0.2) 0%, rgba(99,102,241,0.2) 100%)",
              border: "1px solid rgba(139,92,246,0.3)",
              color: "rgb(167,139,250)",
            }}
          >
            {coverLetterMutation.isPending ? (
              <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang viết cover letter...</>
            ) : (
              <><Sparkles className="w-3.5 h-3.5" /> Tạo Cover Letter bằng AI</>
            )}
          </button>

          {/* Editable Result */}
          {coverLetter && (
            <div className="space-y-2 animate-fade-in">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-[var(--color-text-muted)] font-medium">
                  ✨ Cover Letter đã tạo (có thể chỉnh sửa)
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
                    <><CheckCheck className="w-3 h-3" /> Đã sao chép!</>
                  ) : (
                    <><Copy className="w-3 h-3" /> Sao chép</>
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
      <section className="rounded-xl border border-pink-500/30 bg-gradient-to-r from-pink-500/10 via-purple-500/10 to-indigo-500/10 p-5 overflow-hidden">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-pink-500/20 text-pink-300 text-[10px] font-bold uppercase tracking-wider">
              <Mic className="w-3 h-3" />
              Tính năng mới
            </div>
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              AI Mock Interview: Phỏng vấn thử giọng nói
            </h4>
            <p className="text-xs text-slate-300">
              Mô phỏng buổi phỏng vấn thực tế với 5 câu hỏi sát theo JD vị trí{" "}
              <strong className="text-white">{job.position_title}</strong> tại{" "}
              <strong className="text-white">{job.company_name}</strong>. Hỗ trợ nhận diện giọng nói và chấm điểm chi tiết.
            </p>
          </div>

          <Link
            href={`/dashboard/jobs/${job.id}/mock-interview`}
            className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-pink-600 to-rose-600 hover:from-pink-500 hover:to-rose-500 text-white text-xs font-bold shadow-md shadow-pink-600/30 transition-all"
          >
            <span>Vào phòng phỏng vấn</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </section>
    </div>
  );
}
