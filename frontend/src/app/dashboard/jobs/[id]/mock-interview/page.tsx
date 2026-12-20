"use client";

import React, { useState, useRef, useEffect, useCallback, useSyncExternalStore } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ChevronLeft,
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
import { useLanguage } from "@/context/language-context";
import {
  type MockInterviewQuestion,
  type MockInterviewStartResponse,
  type MockInterviewEvaluationResponse,
} from "@/lib/types";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0?: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface IWindow extends Window {
  SpeechRecognition?: new () => SpeechRecognitionInstance;
  webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
}

const emptySubscribe = () => () => {};

export default function MockInterviewPage() {
  const params = useParams();
  const jobId = params?.id ? Number(params.id) : null;
  const { locale, pick } = useLanguage();

  const [stage, setStage] = useState<"INTRO" | "INTERVIEW" | "SUBMITTING" | "SCORECARD">("INTRO");
  const [companyName, setCompanyName] = useState("");
  const [positionTitle, setPositionTitle] = useState("");
  const [questions, setQuestions] = useState<MockInterviewQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [showHint, setShowHint] = useState(false);

  const [isRecording, setIsRecording] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [micError, setMicError] = useState<string | null>(null);
  const [speechLangOverride, setSpeechLangOverride] = useState<"vi-VN" | "en-US" | null>(null);
  const speechLang = speechLangOverride ?? (locale === "en" ? "en-US" : "vi-VN");

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const activeQuestionIdRef = useRef<number | null>(null);
  const keepRecordingRef = useRef(false);

  const [evaluation, setEvaluation] = useState<MockInterviewEvaluationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isQuotaExceeded, setIsQuotaExceeded] = useState(false);

  const speechSupported = useSyncExternalStore(
    emptySubscribe,
    () => {
      const win = window as IWindow;
      return !!(win.SpeechRecognition || win.webkitSpeechRecognition);
    },
    () => true
  );

  const stopRecording = useCallback(() => {
    keepRecordingRef.current = false;
    setIsRecording(false);
    setInterimTranscript("");
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore if already stopped
      }
      recognitionRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      keepRecordingRef.current = false;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore cleanup errors
        }
        recognitionRef.current = null;
      }
    };
  }, []);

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
            pick(
              "Bạn đã dùng hết hạn mức 5 lượt AI miễn phí của tháng. Vui lòng nâng cấp gói PRO qua MoMo.",
              "You have used all 5 free AI credits this month. Please upgrade to PRO via MoMo."
            )
        );
      } else {
        setError(
          errObj.response?.data?.detail ||
            pick("Không thể khởi tạo phòng phỏng vấn AI.", "Could not initialize AI mock interview.")
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const goToQuestion = (nextIndex: number) => {
    if (isRecording) {
      stopRecording();
    }
    setMicError(null);
    setCurrentIndex(nextIndex);
  };

  const toggleRecording = async () => {
    setMicError(null);

    if (isRecording) {
      stopRecording();
      return;
    }

    if (typeof window === "undefined") return;
    const win = window as IWindow;
    const SpeechRecognitionClass = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecognitionClass) {
      setMicError(
        pick(
          "Trình duyệt này chưa hỗ trợ nhận diện giọng nói. Vui lòng dùng Chrome hoặc Edge.",
          "This browser does not support speech recognition. Please use Chrome or Edge."
        )
      );
      return;
    }

    const activeQ = questions[currentIndex];
    if (!activeQ) return;

    // Request microphone permission up front so permission/hardware errors are caught clearly
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((track) => track.stop());
      } catch (mediaErr: unknown) {
        const errName = (mediaErr as { name?: string })?.name;
        if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
          setMicError(
            pick(
              "Bạn chưa cấp quyền truy cập Micro. Hãy bấm biểu tượng ổ khóa trên thanh địa chỉ trình duyệt và chọn Cho phép Micro.",
              "Microphone permission was denied. Click the lock icon in your browser address bar and allow Microphone access."
            )
          );
        } else if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
          setMicError(
            pick(
              "Không tìm thấy thiết bị Micro trên máy. Vui lòng kiểm tra lại tai nghe hoặc micro của bạn.",
              "No microphone device was found. Please check your headset or microphone."
            )
          );
        } else {
          setMicError(
            pick(
              "Không thể mở Micro. Vui lòng kiểm tra xem ứng dụng khác có đang chiếm micro không.",
              "Could not open microphone. Please check if another app is using it."
            )
          );
        }
        return;
      }
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }

    try {
      const recognition = new SpeechRecognitionClass();
      recognition.lang = speechLang;
      recognition.continuous = true;
      recognition.interimResults = true;

      activeQuestionIdRef.current = activeQ.id;
      keepRecordingRef.current = true;

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let finalChunk = "";
        let interimChunk = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? "";
          if (result.isFinal) {
            finalChunk += text;
          } else {
            interimChunk += text;
          }
        }

        setInterimTranscript(interimChunk.trim());

        if (finalChunk.trim() && activeQuestionIdRef.current !== null) {
          const targetQId = activeQuestionIdRef.current;
          setAnswers((prev) => {
            const oldText = (prev[targetQId] || "").trimEnd();
            const cleaned = finalChunk.trim();
            return {
              ...prev,
              [targetQId]: oldText ? `${oldText} ${cleaned}` : cleaned,
            };
          });
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        const code = event?.error || "";
        if (code === "aborted") {
          return;
        }
        if (code === "no-speech") {
          setMicError(
            pick(
              "Không nghe thấy giọng nói. Hãy nói gần micro hơn hoặc bấm Micro để thử lại.",
              "No speech detected. Speak closer to the mic or click Mic to try again."
            )
          );
          return;
        }

        keepRecordingRef.current = false;
        setIsRecording(false);
        setInterimTranscript("");

        if (code === "not-allowed" || code === "service-not-allowed") {
          setMicError(
            pick(
              "Trình duyệt đã chặn quyền Micro. Hãy cho phép quyền Micro trong cài đặt trình duyệt.",
              "Microphone access was blocked. Please allow microphone access in browser settings."
            )
          );
        } else if (code === "audio-capture") {
          setMicError(
            pick(
              "Không thu được âm thanh từ Micro. Vui lòng kiểm tra thiết bị ghi âm.",
              "Could not capture audio from your microphone. Please check your audio input."
            )
          );
        } else if (code === "network") {
          setMicError(
            pick(
              "Lỗi kết nối tới dịch vụ nhận diện giọng nói. Vui lòng kiểm tra mạng hoặc dùng Chrome/Edge.",
              "Network error connecting to the speech recognition service. Check your connection or use Chrome/Edge."
            )
          );
        } else {
          setMicError(
            pick(
              "Micro gặp sự cố khi ghi âm. Bạn có thể bấm thử lại hoặc nhập văn bản.",
              "Microphone error occurred. Please try again or type your answer."
            )
          );
        }
      };

      recognition.onend = () => {
        setInterimTranscript("");
        if (keepRecordingRef.current && recognitionRef.current === recognition) {
          try {
            recognition.start();
            return;
          } catch {
            // Fall through to clean stop if restart fails
          }
        }
        keepRecordingRef.current = false;
        setIsRecording(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsRecording(true);
    } catch {
      keepRecordingRef.current = false;
      setIsRecording(false);
      setMicError(
        pick(
          "Không thể khởi động nhận diện giọng nói. Vui lòng thử tải lại trang.",
          "Could not start speech recognition. Please try refreshing the page."
        )
      );
    }
  };

  const handleSubmitInterview = async () => {
    if (!jobId || !questions.length) return;

    if (isRecording) {
      stopRecording();
    }

    try {
      setStage("SUBMITTING");
      setError(null);

      const formattedAnswers = questions.map((q) => ({
        question_id: q.id,
        question: q.question,
        answer: answers[q.id]?.trim() || pick("Chưa có câu trả lời.", "No answer provided."),
      }));

      const res = await apiClient.post<MockInterviewEvaluationResponse>(
        `/api/v1/ai/jobs/${jobId}/mock-interview/evaluate`,
        { answers: formattedAnswers }
      );

      setEvaluation(res.data);
      setStage("SCORECARD");
    } catch (err: unknown) {
      const errObj = err as { response?: { data?: { detail?: string } } };
      setError(
        errObj.response?.data?.detail ||
          pick("Không thể chấm điểm buổi phỏng vấn.", "Could not evaluate the interview.")
      );
      setStage("INTERVIEW");
    }
  };

  const currentQ = questions[currentIndex];
  const currentAnswer = currentQ ? answers[currentQ.id] || "" : "";

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/dashboard/jobs"
          className="inline-flex items-center text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
        >
          <ChevronLeft className="w-4 h-4 mr-1" />
          {pick("Quay lại danh sách đơn ứng tuyển", "Back to job applications")}
        </Link>

        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-pink-500/10 border border-pink-500/20 text-pink-700 text-xs font-semibold">
          <Mic className="w-3.5 h-3.5" />
          {pick("Phỏng vấn thử", "Mock Interview")}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-700 text-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <span>{error}</span>
          {isQuotaExceeded && (
            <Link
              href="/pricing"
              className="shrink-0 px-4 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs flex items-center gap-1.5 transition-all"
            >
              <Crown className="w-3.5 h-3.5" />
              {pick("Nâng cấp PRO qua MoMo (99k/tháng)", "Upgrade PRO via MoMo (99k/mo)")}
            </Link>
          )}
        </div>
      )}

      {stage === "INTRO" && (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-8 sm:p-12 text-center relative overflow-hidden">
          <div className="max-w-2xl mx-auto relative z-10 space-y-6">
            <div className="w-20 h-20 mx-auto rounded-2xl bg-blue-50 border border-pink-500/30 flex items-center justify-center text-pink-700">
              <Mic className="w-10 h-10" />
            </div>

            <div className="space-y-2">
              <h1 className="text-3xl font-extrabold text-[var(--color-text-primary)]">
                {pick("Phòng Phỏng Vấn Giả Lập AI", "AI Mock Interview Room")}
              </h1>
              <p className="text-sm text-[var(--color-text-muted)] leading-relaxed">
                {pick("Gemini AI sẽ dựa trên hồ sơ công việc và CV của bạn để tạo ra ", "Gemini AI uses your job profile and CV to craft ")}
                <strong className="text-[var(--color-text-primary)]">
                  {pick("5 câu hỏi phỏng vấn thực tế", "5 realistic interview questions")}
                </strong>
                .{" "}
                {pick(
                  "Bạn có thể trả lời trực tiếp bằng giọng nói qua micro hoặc nhập văn bản.",
                  "Answer directly using your microphone or by typing."
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-left pt-2">
              <div className="p-4 rounded-xl bg-[var(--color-bg)]/60 border border-[var(--color-border)]">
                <span className="text-pink-700 font-bold text-lg block mb-1">01</span>
                <h4 className="text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                  {pick("Đúng chuẩn JD", "Tailored to JD")}
                </h4>
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  {pick("Bộ câu hỏi bám sát kỹ thuật chuyên sâu và tình huống thực tiễn.", "Questions focused on core skills and real-world scenarios.")}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[var(--color-bg)]/60 border border-[var(--color-border)]">
                <span className="text-purple-700 font-bold text-lg block mb-1">02</span>
                <h4 className="text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                  {pick("Nhận diện giọng nói", "Speech-to-Text")}
                </h4>
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  {pick("Nói trực tiếp vào Micro như một buổi phỏng vấn trực tuyến thật.", "Speak directly into your mic like a real online interview.")}
                </p>
              </div>

              <div className="p-4 rounded-xl bg-[var(--color-bg)]/60 border border-[var(--color-border)]">
                <span className="text-indigo-700 font-bold text-lg block mb-1">03</span>
                <h4 className="text-xs font-semibold text-[var(--color-text-primary)] mb-1">
                  {pick("Chấm điểm STAR", "STAR Scoring")}
                </h4>
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  {pick("Chỉ rõ điểm mạnh, điểm yếu và gợi ý câu trả lời mẫu tối ưu.", "Highlights strengths, gaps, and optimal sample answers.")}
                </p>
              </div>
            </div>

            <div className="pt-4">
              <button
                onClick={handleStartInterview}
                disabled={loading}
                className="px-8 py-4 rounded-xl font-bold text-white bg-blue-700 hover:bg-blue-800 transition-colors flex items-center justify-center gap-2 mx-auto text-base cursor-pointer disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>{pick("Gemini AI đang soạn bộ câu hỏi...", "Gemini AI is preparing questions...")}</span>
                  </>
                ) : (
                  <>
                    <Mic className="w-5 h-5" />
                    <span>{pick("Bắt đầu phiên phỏng vấn ngay", "Start interview session")}</span>
                    <ArrowRight className="w-5 h-5 ml-1" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {stage === "INTERVIEW" && currentQ && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h2 className="text-lg font-bold text-[var(--color-text-primary)]">
                  {positionTitle || pick("Vị trí tuyển dụng", "Target position")}
                </h2>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {pick("Doanh nghiệp:", "Company:")} {companyName || pick("Đang cập nhật", "Updating")}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-pink-500/15 text-pink-700 border border-pink-500/30">
                  {pick("Câu hỏi", "Question")} {currentIndex + 1} / {questions.length}
                </span>
              </div>
            </div>

            <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden flex">
              {questions.map((q, idx) => (
                <div
                  key={q.id}
                  onClick={() => goToQuestion(idx)}
                  className={`h-full flex-1 transition-all cursor-pointer ${
                    idx === currentIndex
                      ? "bg-pink-500"
                      : answers[q.id]?.trim()
                      ? "bg-emerald-500/70"
                      : "bg-slate-100 hover:bg-slate-200"
                  }`}
                  title={pick(`Câu ${idx + 1}`, `Question ${idx + 1}`)}
                />
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8 space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-purple-500/15 text-purple-700 border border-purple-500/30">
                  {currentQ.category || pick("Phỏng vấn chuyên môn", "Technical Interview")}
                </span>

                {currentQ.hint && (
                  <button
                    onClick={() => setShowHint(!showHint)}
                    className="inline-flex items-center gap-1.5 text-xs text-amber-700 hover:text-amber-700 transition-colors"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    {showHint ? pick("Ẩn gợi ý", "Hide hint") : pick("Xem gợi ý trả lời", "Show answer hint")}
                  </button>
                )}
              </div>

              <h3 className="text-xl sm:text-2xl font-bold text-[var(--color-text-primary)] leading-snug">
                {currentQ.question}
              </h3>

              {showHint && currentQ.hint && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 text-xs flex items-start gap-2">
                  <Lightbulb className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{currentQ.hint}</span>
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[var(--color-text-secondary)]">
                  {pick("Câu trả lời của bạn:", "Your answer:")}
                </label>

                {speechSupported ? (
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={pick("Ngôn ngữ nhận diện giọng nói", "Speech recognition language")}
                      value={speechLang}
                      disabled={isRecording}
                      onChange={(e) => setSpeechLangOverride(e.target.value as "vi-VN" | "en-US")}
                      className="rounded-full border border-[var(--color-border)] bg-[var(--color-bg)] px-2.5 py-1.5 text-xs text-[var(--color-text-secondary)] disabled:opacity-50"
                    >
                      <option value="vi-VN">{pick("Giọng nói: Tiếng Việt", "Voice: Vietnamese")}</option>
                      <option value="en-US">{pick("Giọng nói: Tiếng Anh", "Voice: English")}</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => void toggleRecording()}
                      className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                        isRecording
                          ? "bg-rose-600 text-white animate-pulse"
                          : "bg-pink-500/10 text-pink-700 border border-pink-500/30 hover:bg-pink-500/20"
                      }`}
                    >
                      {isRecording ? (
                        <>
                          <MicOff className="w-3.5 h-3.5" />
                          <span>{pick("Đang ghi âm (Bấm để dừng)", "Recording (Click to stop)")}</span>
                        </>
                      ) : (
                        <>
                          <Mic className="w-3.5 h-3.5" />
                          <span>{pick("Trả lời bằng giọng nói (Micro)", "Answer by voice (Mic)")}</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-amber-700">
                    {pick(
                      "Trình duyệt này chưa hỗ trợ Micro — hãy dùng Chrome hoặc Edge.",
                      "This browser does not support voice input — please use Chrome or Edge."
                    )}
                  </span>
                )}
              </div>

              {micError && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{micError}</span>
                </div>
              )}

              {isRecording && (
                <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 px-3.5 py-2 text-xs text-rose-700 flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-rose-600 animate-ping shrink-0" />
                  <span className="truncate">
                    {interimTranscript
                      ? `${pick("Đang nghe:", "Listening:")} "${interimTranscript}"`
                      : pick(
                          "Micro đang bật — hãy bắt đầu nói câu trả lời của bạn...",
                          "Microphone is active — start speaking your answer..."
                        )}
                  </span>
                </div>
              )}

              <textarea
                value={currentAnswer}
                onChange={(e) =>
                  setAnswers((prev) => ({
                    ...prev,
                    [currentQ.id]: e.target.value,
                  }))
                }
                placeholder={pick(
                  "Gõ câu trả lời hoặc bấm nút Micro ở trên để nói bằng giọng nói...",
                  "Type your answer or click the Mic button above to speak..."
                )}
                rows={7}
                className="input w-full p-4 text-sm leading-relaxed resize-y font-normal"
              />

              <div className="flex justify-between items-center text-xs text-[var(--color-text-muted)]">
                <span>
                  {pick("Số từ:", "Word count:")}{" "}
                  {currentAnswer.trim() ? currentAnswer.trim().split(/\s+/).length : 0}{" "}
                  {pick("từ", "words")}
                </span>
                <span>
                  {pick(
                    "Khuyên dùng phương pháp STAR (Tình huống, Nhiệm vụ, Hành động, Kết quả)",
                    "Tip: Use the STAR method (Situation, Task, Action, Result)"
                  )}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-[var(--color-border)]">
              <button
                type="button"
                onClick={() => goToQuestion(Math.max(0, currentIndex - 1))}
                disabled={currentIndex === 0}
                className="btn btn-secondary text-xs px-4 disabled:opacity-40"
              >
                <ArrowLeft className="w-3.5 h-3.5 mr-1" />
                {pick("Câu trước", "Previous")}
              </button>

              <div className="flex items-center gap-3">
                {currentIndex < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => goToQuestion(Math.min(questions.length - 1, currentIndex + 1))}
                    className="btn btn-primary text-xs px-5"
                  >
                    <span>{pick("Câu tiếp theo", "Next question")}</span>
                    <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSubmitInterview}
                    className="px-6 py-2.5 rounded-lg font-bold text-white bg-emerald-700 hover:bg-emerald-800 text-xs flex items-center gap-2 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{pick("Hoàn thành & Chấm điểm AI", "Finish & Get AI Score")}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {stage === "SUBMITTING" && (
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-16 text-center space-y-4">
          <Loader2 className="w-12 h-12 mx-auto text-pink-500 animate-spin" />
          <h2 className="text-xl font-bold text-[var(--color-text-primary)]">
            {pick(
              "Gemini AI đang phân tích và chấm điểm buổi phỏng vấn...",
              "Gemini AI is analyzing and scoring your interview..."
            )}
          </h2>
          <p className="text-xs text-[var(--color-text-muted)] max-w-md mx-auto">
            {pick(
              "Hệ thống đang đối chiếu câu trả lời của bạn với tiêu chuẩn tuyển dụng, đo lường độ mạch lạc theo mô hình STAR và soạn câu trả lời mẫu tối ưu.",
              "Comparing your responses against hiring criteria, evaluating STAR structure, and preparing sample answers."
            )}
          </p>
        </div>
      )}

      {stage === "SCORECARD" && evaluation && (
        <div className="space-y-6">
          <div className="rounded-xl border border-pink-500/30 bg-white p-8 relative overflow-hidden">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
              <div className="space-y-2 text-center sm:text-left">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-700 border border-emerald-500/20 text-xs font-bold uppercase">
                  <Award className="w-3.5 h-3.5" />
                  {pick("Báo cáo đánh giá năng lực phỏng vấn", "Interview Performance Scorecard")}
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                  {evaluation.overall_score >= 75
                    ? pick("🎉 Xuất sắc! Bạn đã sẵn sàng chinh phục nhà tuyển dụng", "🎉 Excellent! You're ready to impress recruiters")
                    : evaluation.overall_score >= 50
                    ? pick("👍 Khá tốt! Cần trau chuốt thêm các luận điểm thực tế", "👍 Good job! Polish your concrete examples further")
                    : pick("💡 Cần luyện tập thêm để tự tin tỏa sáng", "💡 Keep practicing to build confidence")}
                </h2>
                <p className="text-xs text-slate-700 max-w-xl">{evaluation.summary}</p>
              </div>

              <div className="shrink-0 flex flex-col items-center justify-center w-36 h-36 rounded-full bg-slate-50 border-4 border-pink-500/60">
                <span className="text-4xl font-extrabold text-blue-700">
                  {evaluation.overall_score}
                </span>
                <span className="text-[10px] text-slate-600 font-semibold uppercase tracking-wider">
                  {pick("Trên 100 điểm", "Out of 100")}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-6 space-y-4">
              <h3 className="text-sm font-bold text-emerald-700 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                {pick("Điểm mạnh nổi bật", "Key strengths")}
              </h3>
              <ul className="space-y-2 text-xs text-slate-800">
                {evaluation.strengths.map((str, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-emerald-700 mt-0.5">•</span>
                    <span>{str}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-amber-500/20 bg-amber-500/5 p-6 space-y-4">
              <h3 className="text-sm font-bold text-amber-700 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                {pick("Điểm cần cải thiện & khắc phục", "Areas for improvement")}
              </h3>
              <ul className="space-y-2 text-xs text-slate-800">
                {evaluation.improvements.map((imp, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-amber-700 mt-0.5">•</span>
                    <span>{imp}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-6 sm:p-8 space-y-6">
            <h3 className="text-base font-bold text-[var(--color-text-primary)] flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-pink-700" />
              {pick("Chi tiết nhận xét & Câu trả lời mẫu cho từng câu hỏi", "Per-question feedback & sample STAR answers")}
            </h3>

            <div className="space-y-6">
              {evaluation.detailed_feedback.map((item, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)]/60 p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <span className="text-[10px] font-bold text-pink-700 uppercase tracking-wider">
                        {pick("Câu hỏi", "Question")} {item.question_id || idx + 1}
                      </span>
                      <h4 className="text-sm font-semibold text-[var(--color-text-primary)]">
                        {item.question}
                      </h4>
                    </div>

                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold border shrink-0 ${
                        item.score >= 75
                          ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/20"
                          : item.score >= 50
                          ? "bg-amber-500/10 text-amber-700 border-amber-500/20"
                          : "bg-rose-500/10 text-rose-700 border-rose-500/20"
                      }`}
                    >
                      {item.score} / 100 {pick("điểm", "pts")}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs">
                    <span className="text-slate-600 font-semibold block mb-1">
                      {pick("Câu trả lời của bạn:", "Your answer:")}
                    </span>
                    <p className="text-slate-800 italic">
                      &quot;{item.user_answer || pick("Chưa cung cấp câu trả lời.", "No answer provided.")}&quot;
                    </p>
                  </div>

                  <div className="p-3 rounded-xl bg-pink-500/5 border border-pink-500/20 text-xs space-y-1">
                    <span className="text-pink-700 font-semibold block">
                      {pick("💡 Đánh giá của AI:", "💡 AI Feedback:")}
                    </span>
                    <p className="text-slate-700 leading-relaxed">{item.feedback}</p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-indigo-500/5 border border-indigo-500/20 text-xs space-y-1">
                    <span className="text-indigo-700 font-semibold block">
                      {pick("Câu trả lời mẫu tối ưu (Phương pháp STAR):", "Optimal sample answer (STAR Method):")}
                    </span>
                    <p className="text-slate-700 leading-relaxed font-mono text-[11px]">
                      {item.sample_answer}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {evaluation.action_plan && evaluation.action_plan.length > 0 && (
            <div className="rounded-2xl border border-indigo-500/30 bg-blue-50 p-6 space-y-3">
              <h3 className="text-sm font-bold text-indigo-700 flex items-center gap-2">
                <Lightbulb className="w-4 h-4" />
                {pick("Kế hoạch hành động để phỏng vấn thực tế tốt hơn", "Action plan for your real interview")}
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-700">
                {evaluation.action_plan.map((act, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <ArrowRight className="w-3.5 h-3.5 text-indigo-700 mt-0.5 shrink-0" />
                    <span>{act}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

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
              {pick("Luyện tập lại", "Practice again")}
            </button>

            <Link
              href="/dashboard/jobs"
              className="btn btn-primary text-xs px-6 py-2.5"
            >
              {pick("Về bảng theo dõi đơn ứng tuyển", "Back to job applications")}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
