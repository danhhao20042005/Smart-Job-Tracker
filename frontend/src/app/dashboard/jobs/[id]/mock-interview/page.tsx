"use client";

import React, { useState, useRef } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ChevronLeft,
  Sparkles,
  Mic,
  MicOff,
  Send,
  Loader2,
  Award,
  CheckCircle2,
  AlertTriangle,
  Lightbulb,
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  Crown,
  TrendingUp,
} from "lucide-react";
import apiClient from "@/lib/api-client";
import {
  type MockInterviewQuestion,
  type MockInterviewStartResponse,
  type MockInterviewEvaluationResponse,
} from "@/lib/types";

// SpeechRecognition window augmentation
interface IWindow extends Window {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  SpeechRecognition?: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  webkitSpeechRecognition?: any;
}

export default function MockInterviewPage() {
  const params = useParams();
  const jobId = params?.id ? Number(params.id) : null;

  // Stages: "INTRO" | "INTERVIEW" | "SUBMITTING" | "SCORECARD"
  const [stage, setStage] = useState<"INTRO" | "INTERVIEW" | "SUBMITTING" | "SCORECARD">("INTRO");

  // Interview state
  const [companyName, setCompanyName] = useState("");
  const [positionTitle, setPositionTitle] = useState("");
  const [questions, setQuestions] = useState<MockInterviewQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [showHint, setShowHint] = useState(false);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);

  // Evaluation result state
  const [evaluation, setEvaluation] = useState<MockInterviewEvaluationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isQuotaExceeded, setIsQuotaExceeded] = useState(false);

  // Check SpeechRecognition support (computed once, no setState in effect)
  const [speechSupported] = useState(() => {
    if (typeof window !== "undefined") {
      const win = window as IWindow;
      return !!(win.SpeechRecognition || win.webkitSpeechRecognition);
    }
    return true; // SSR: assume supported, will verify on client
  });

  // Start interview session
  const handleStartInterview = async () => {
    if (!jobId) return;

    try {
      setLoading(true);
      setError(null);
      setIsQuotaExceeded(false);

      const res = await apiClient.post<MockInterviewStartResponse>(
        `/api/v1/ai/jobs/${jobId}/mock-interview/start`
      );

      setCompanyName(res.data.company_name);
      setPositionTitle(res.data.position_title);
      setQuestions(res.data.questions);
      setCurrentIndex(0);
      setStage("INTERVIEW");
    } catch (err: unknown) {
      const errObj = err as { response?: { status?: number; data?: { detail?: string } } };
      if (errObj.response?.status === 402) {
        setIsQuotaExceeded(true);
        setError(
          errObj.response?.data?.detail ||
            "Bạn đã dùng hết hạn mức 5 lượt AI miễn phí của tháng. Vui lòng nâng cấp gói PRO qua MoMo."
        );
      } else {
        setError(errObj.response?.data?.detail || "Không thể khởi tạo phòng phỏng vấn AI.");
      }
    } finally {
      setLoading(false);
    }
  };

  // Voice recognition toggle
  const toggleRecording = () => {
    if (isRecording) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      setIsRecording(false);
      return;
    }

    if (typeof window === "undefined") return;
    const win = window as IWindow;
    const SpeechRecognitionClass = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionClass) {
      return;
    }

    try {
      const recognition = new SpeechRecognitionClass();
      recognition.lang = "vi-VN";
      recognition.continuous = true;
      recognition.interimResults = true;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      recognition.onresult = (event: any) => {
        let transcript = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        if (transcript.trim()) {
          setAnswers((prev) => {
            const currentQ = questions[currentIndex];
            const oldText = prev[currentQ.id] || "";
            return {
              ...prev,
              [currentQ.id]: oldText ? `${oldText} ${transcript}` : transcript,
            };
          });
        }
      };

      recognition.onerror = () => {
        setIsRecording(false);
      };

      recognition.onend = () => {
        setIsRecording(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsRecording(true);
    } catch {
      setIsRecording(false);
    }
  };

  // Submit all answers for AI evaluation
  const handleSubmitInterview = async () => {
    if (!jobId || !questions.length) return;

    // Stop recording if active
    if (isRecording && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsRecording(false);
    }

    try {
      setStage("SUBMITTING");
      setError(null);

      const formattedAnswers = questions.map((q) => ({
        question_id: q.id,
        question: q.question,
        answer: answers[q.id]?.trim() || "Chưa có câu trả lời.",
      }));

      const res = await apiClient.post<MockInterviewEvaluationResponse>(
        `/api/v1/ai/jobs/${jobId}/mock-interview/evaluate`,
        { answers: formattedAnswers }
      );

      setEvaluation(res.data);
      setStage("SCORECARD");
    } catch (err: unknown) {
      const errObj = err as { response?: { data?: { detail?: string } } };
      setError(errObj.response?.data?.detail || "Không thể chấm điểm buổi phỏng vấn.");
      setStage("INTERVIEW");
    }
  };

  const currentQ = questions[currentIndex];
  const currentAnswer = currentQ ? answers[currentQ.id] || "" : "";

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Top Navigation */}
      <div className="flex items-center justify-between">
        <Link
          href={`/dashboard/jobs`}
          className="inline-flex items-center text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
        >
          <ChevronLeft className="w-4 h-4 mr-1" />
          Quay lại danh sách đơn ứng tuyển
        </Link>

        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-pink-500/10 border border-pink-500/20 text-pink-400 text-xs font-semibold">
          <Sparkles className="w-3.5 h-3.5" />
          AI Mock Interview Studio
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <span>{error}</span>
          {isQuotaExceeded && (
            <Link
              href="/pricing"
              className="shrink-0 px-4 py-1.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-md shadow-pink-600/30 transition-all"
            >
              <Crown className="w-3.5 h-3.5" />
              Nâng cấp PRO qua MoMo (99k/tháng)
            </Link>
          )}
        </div>
      )}

      {/* ── STAGE 1: INTRO / PREPARATION ───────────────────────────────────── */}
      {stage === "INTRO" && (
        <div className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-8 sm:p-12 text-center relative overflow-hidden backdrop-blur-md">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-96 h-96 bg-pink-500/10 blur-[100px] rounded-full pointer-events-none" />

          <div className="max-w-2xl mx-auto relative z-10 space-y-6">
            <div className="w-20 h-20 mx-auto rounded-2xl bg-gradient-to-br from-pink-500/20 to-purple-500/20 border border-pink-500/30 flex items-center justify-center text-pink-400">
              <Mic className="w-10 h-10" />
            </div>

            <div className="space-y-2">
              <h1 className="text-3xl font-extrabold text-[var(--color-text-primary)]">
                Phòng Phỏng Vấn Giả Lập AI
              </h1>
              <p className="text-sm text-[var(--color-text-muted)] leading-relaxed">
                Gemini AI sẽ dựa trên hồ sơ công việc và CV của bạn để tạo ra{" "}
                <strong className="text-[var(--color-text-primary)]">5 câu hỏi phỏng vấn thực tế</strong>.
                Bạn có thể trả lời trực tiếp bằng giọng nói qua micro hoặc nhập văn bản.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-left pt-2">
              <div className="p-4 rounded-xl bg-[var(--color-bg)]/60 border border-[var(--color-border)]">
                <span className="text-pink-400 font-bold text-lg block mb-1">01</span>
                <h4 className="text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                  Đúng chuẩn JD
                </h4>
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  Bộ câu hỏi bám sát kỹ thuật chuyên sâu và tình huống thực tiễn.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[var(--color-bg)]/60 border border-[var(--color-border)]">
                <span className="text-purple-400 font-bold text-lg block mb-1">02</span>
                <h4 className="text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                  Nhận diện giọng nói
                </h4>
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  Nói trực tiếp vào Micro như một buổi phỏng vấn online thật.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[var(--color-bg)]/60 border border-[var(--color-border)]">
                <span className="text-indigo-400 font-bold text-lg block mb-1">03</span>
                <h4 className="text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                  Chấm điểm STAR
                </h4>
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  Chỉ rõ điểm mạnh, điểm yếu và gợi ý câu trả lời mẫu tối ưu.
                </p>
              </div>
            </div>

            <div className="pt-4">
              <button
                onClick={handleStartInterview}
                disabled={loading}
                className="px-8 py-4 rounded-2xl font-bold text-white bg-gradient-to-r from-pink-600 via-rose-600 to-indigo-600 hover:opacity-95 shadow-xl shadow-pink-600/30 transition-all flex items-center justify-center gap-2 mx-auto text-base cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Gemini AI đang soạn bộ câu hỏi...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5" />
                    <span>Bắt đầu phiên phỏng vấn ngay</span>
                    <ArrowRight className="w-5 h-5 ml-1" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── STAGE 2: INTERVIEW IN PROGRESS ─────────────────────────────────── */}
      {stage === "INTERVIEW" && currentQ && (
        <div className="space-y-6">
          {/* Header Job Info & Stepper */}
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="text-lg font-bold text-[var(--color-text-primary)]">
                  {positionTitle || "Vị trí tuyển dụng"}
                </h2>
                <p className="text-xs text-[var(--color-text-muted)]">
                  Doanh nghiệp: {companyName || "Đang cập nhật"}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-pink-500/15 text-pink-400 border border-pink-500/30">
                  Câu hỏi {currentIndex + 1} / {questions.length}
                </span>
              </div>
            </div>

            {/* Stepper Progress Bar */}
            <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden flex">
              {questions.map((q, idx) => (
                <div
                  key={q.id}
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-full flex-1 transition-all cursor-pointer ${
                    idx === currentIndex
                      ? "bg-pink-500"
                      : answers[q.id]?.trim()
                      ? "bg-emerald-500/70"
                      : "bg-slate-800 hover:bg-slate-700"
                  }`}
                  title={`Câu ${idx + 1}`}
                />
              ))}
            </div>
          </div>

          {/* Question Card */}
          <div className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8 space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-purple-500/15 text-purple-300 border border-purple-500/30">
                  {currentQ.category || "Phỏng vấn chuyên môn"}
                </span>

                {currentQ.hint && (
                  <button
                    onClick={() => setShowHint(!showHint)}
                    className="inline-flex items-center gap-1.5 text-xs text-amber-400 hover:text-amber-300 transition-colors"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    {showHint ? "Ẩn gợi ý" : "Xem gợi ý trả lời"}
                  </button>
                )}
              </div>

              <h3 className="text-xl sm:text-2xl font-bold text-[var(--color-text-primary)] leading-snug">
                {currentQ.question}
              </h3>

              {showHint && currentQ.hint && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs flex items-start gap-2">
                  <Lightbulb className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{currentQ.hint}</span>
                </div>
              )}
            </div>

            {/* Answer Input Area */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[var(--color-text-secondary)]">
                  Câu trả lời của bạn:
                </label>

                {speechSupported && (
                  <button
                    type="button"
                    onClick={toggleRecording}
                    className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
                      isRecording
                        ? "bg-rose-500 text-white animate-pulse"
                        : "bg-pink-500/10 text-pink-400 border border-pink-500/30 hover:bg-pink-500/20"
                    }`}
                  >
                    {isRecording ? (
                      <>
                        <MicOff className="w-3.5 h-3.5" />
                        <span>Đang ghi âm (Bấm để dừng)</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5" />
                        <span>Trả lời bằng giọng nói (Micro)</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              <textarea
                value={currentAnswer}
                onChange={(e) =>
                  setAnswers((prev) => ({
                    ...prev,
                    [currentQ.id]: e.target.value,
                  }))
                }
                placeholder="Gõ câu trả lời hoặc bấm nút Micro ở trên để nói bằng giọng nói..."
                rows={7}
                className="input w-full p-4 text-sm leading-relaxed resize-y font-normal"
              />

              <div className="flex justify-between items-center text-xs text-[var(--color-text-muted)]">
                <span>Số từ: {currentAnswer.trim() ? currentAnswer.trim().split(/\s+/).length : 0} từ</span>
                <span>Khuyên dùng phương pháp STAR (Tình huống, Nhiệm vụ, Hành động, Kết quả)</span>
              </div>
            </div>

            {/* Navigation buttons */}
            <div className="flex items-center justify-between pt-4 border-t border-[var(--color-border)]">
              <button
                type="button"
                onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
                disabled={currentIndex === 0}
                className="btn btn-secondary text-xs px-4 disabled:opacity-40"
              >
                <ArrowLeft className="w-3.5 h-3.5 mr-1" />
                Câu trước
              </button>

              <div className="flex items-center gap-3">
                {currentIndex < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentIndex((prev) => Math.min(questions.length - 1, prev + 1))}
                    className="btn btn-primary text-xs px-5"
                  >
                    <span>Câu tiếp theo</span>
                    <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSubmitInterview}
                    className="px-6 py-2.5 rounded-xl font-bold text-white bg-gradient-to-r from-emerald-600 to-green-600 hover:opacity-95 shadow-lg shadow-emerald-600/20 text-xs flex items-center gap-2 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Hoàn thành & Chấm điểm AI</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── STAGE: SUBMITTING / EVALUATING ──────────────────────────────────── */}
      {stage === "SUBMITTING" && (
        <div className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-16 text-center space-y-4">
          <Loader2 className="w-12 h-12 mx-auto text-pink-500 animate-spin" />
          <h2 className="text-xl font-bold text-[var(--color-text-primary)]">
            Gemini AI đang phân tích và chấm điểm buổi phỏng vấn...
          </h2>
          <p className="text-xs text-[var(--color-text-muted)] max-w-md mx-auto">
            Hệ thống đang đối chiếu câu trả lời của bạn với tiêu chuẩn tuyển dụng,
            đo lường độ mạch lạc theo mô hình STAR và soạn câu trả lời mẫu tối ưu.
          </p>
        </div>
      )}

      {/* ── STAGE 3: SCORECARD & PERFORMANCE EVALUATION ─────────────────────── */}
      {stage === "SCORECARD" && evaluation && (
        <div className="space-y-6">
          {/* Top Score Banner */}
          <div className="rounded-3xl border border-pink-500/30 bg-gradient-to-r from-slate-900/90 via-slate-900/80 to-slate-950 p-8 relative overflow-hidden backdrop-blur-md">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
              <div className="space-y-2 text-center sm:text-left">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-bold uppercase">
                  <Award className="w-3.5 h-3.5" />
                  Báo cáo đánh giá năng lực phỏng vấn
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
                  {evaluation.overall_score >= 75
                    ? "🎉 Xuất sắc! Bạn đã sẵn sàng chinh phục nhà tuyển dụng"
                    : evaluation.overall_score >= 50
                    ? "👍 Khá tốt! Cần trau chuốt thêm các luận điểm thực tế"
                    : "💡 Cần luyện tập thêm để tự tin tỏa sáng"}
                </h2>
                <p className="text-xs text-slate-300 max-w-xl">
                  {evaluation.summary}
                </p>
              </div>

              {/* Big Score Radial/Circle */}
              <div className="shrink-0 flex flex-col items-center justify-center w-36 h-36 rounded-full bg-slate-950/80 border-4 border-pink-500/60 shadow-xl shadow-pink-500/20">
                <span className="text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-pink-400 to-rose-300">
                  {evaluation.overall_score}
                </span>
                <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                  Trên 100 điểm
                </span>
              </div>
            </div>
          </div>

          {/* Strengths & Improvements */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Strengths */}
            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-6 space-y-4">
              <h3 className="text-sm font-bold text-emerald-400 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                Điểm mạnh nổi bật
              </h3>
              <ul className="space-y-2 text-xs text-slate-200">
                {evaluation.strengths.map((str, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-emerald-400 mt-0.5">•</span>
                    <span>{str}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Improvements */}
            <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-6 space-y-4">
              <h3 className="text-sm font-bold text-amber-400 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                Điểm cần cải thiện & khắc phục
              </h3>
              <ul className="space-y-2 text-xs text-slate-200">
                {evaluation.improvements.map((imp, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-amber-400 mt-0.5">•</span>
                    <span>{imp}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Detailed Question by Question Feedback */}
          <div className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8 space-y-6">
            <h3 className="text-base font-bold text-[var(--color-text-primary)] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-pink-400" />
              Chi tiết nhận xét & Câu trả lời mẫu cho từng câu hỏi
            </h3>

            <div className="space-y-6">
              {evaluation.detailed_feedback.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)]/60 p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-pink-400 uppercase tracking-wider">
                        Câu hỏi {item.question_id || idx + 1}
                      </span>
                      <h4 className="text-sm font-semibold text-[var(--color-text-primary)]">
                        {item.question}
                      </h4>
                    </div>

                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold border shrink-0 ${
                        item.score >= 75
                          ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                          : item.score >= 50
                          ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
                          : "bg-rose-500/10 text-rose-400 border-rose-500/20"
                      }`}
                    >
                      {item.score} / 100 điểm
                    </span>
                  </div>

                  {/* User answer */}
                  <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 text-xs">
                    <span className="text-slate-400 font-semibold block mb-1">
                      Câu trả lời của bạn:
                    </span>
                    <p className="text-slate-200 italic">
                      &quot;{item.user_answer || "Chưa cung cấp câu trả lời."}&quot;
                    </p>
                  </div>

                  {/* AI Critique */}
                  <div className="p-3 rounded-xl bg-pink-500/5 border border-pink-500/20 text-xs space-y-1">
                    <span className="text-pink-400 font-semibold block">
                      💡 Đánh giá của AI:
                    </span>
                    <p className="text-slate-300 leading-relaxed">{item.feedback}</p>
                  </div>

                  {/* Optimal sample answer */}
                  <div className="p-3.5 rounded-xl bg-indigo-500/5 border border-indigo-500/20 text-xs space-y-1">
                    <span className="text-indigo-400 font-semibold block">
                      ✨ Câu trả lời mẫu tối ưu (STAR Method):
                    </span>
                    <p className="text-slate-300 leading-relaxed font-mono text-[11px]">
                      {item.sample_answer}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Action Plan */}
          {evaluation.action_plan && evaluation.action_plan.length > 0 && (
            <div className="rounded-2xl border border-indigo-500/30 bg-gradient-to-r from-indigo-500/10 to-purple-500/10 p-6 space-y-3">
              <h3 className="text-sm font-bold text-indigo-300 flex items-center gap-2">
                <Lightbulb className="w-4 h-4" />
                Kế hoạch hành động để phỏng vấn thực tế tốt hơn
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-300">
                {evaluation.action_plan.map((act, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <ArrowRight className="w-3.5 h-3.5 text-indigo-400 mt-0.5 shrink-0" />
                    <span>{act}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Bottom Actions */}
          <div className="flex items-center justify-center gap-4 pt-4">
            <button
              onClick={() => {
                setStage("INTRO");
                setEvaluation(null);
                setAnswers({});
              }}
              className="btn btn-secondary text-xs px-5 py-2.5"
            >
              <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
              Luyện tập lại
            </button>

            <Link
              href="/dashboard/jobs"
              className="btn btn-primary text-xs px-6 py-2.5"
            >
              Về bảng theo dõi đơn ứng tuyển
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

