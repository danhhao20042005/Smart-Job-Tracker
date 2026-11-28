"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { JobStatus, type JobOut, type JobCreate } from "@/lib/types";
import {
  X,
  Loader2,
  Building,
  Briefcase,
  MapPin,
  DollarSign,
  Link as LinkIcon,
  FileText,
  Calendar,
  Clock,
} from "lucide-react";
import { AttachmentPanel } from "@/components/attachment-panel";
import { AIInsightsPanel } from "@/components/ai-insights-panel";

const jobSchema = z.object({
  company_name: z.string().min(1, "Vui lòng nhập tên công ty"),
  position_title: z.string().min(1, "Vui lòng nhập chức danh vị trí"),
  job_url: z.string().url("Link tuyển dụng không hợp lệ").optional().or(z.literal("")),
  location: z.string().optional().or(z.literal("")),
  salary_range: z.string().optional().or(z.literal("")),
  status: z.nativeEnum(JobStatus),
  notes: z.string().optional().or(z.literal("")),
  applied_date: z.string().optional().or(z.literal("")),
  interview_date: z.string().optional().or(z.literal("")),
});

type JobFormData = z.infer<typeof jobSchema>;

interface JobModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: JobCreate) => Promise<void>;
  initialData?: JobOut | null;
  title: string;
}

export function JobModal({
  isOpen,
  onClose,
  onSubmit,
  initialData,
  title,
}: JobModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [activeTab, setActiveTab] = useState<"details" | "attachments" | "ai">("details");

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<JobFormData>({
    resolver: zodResolver(jobSchema),
    defaultValues: {
      company_name: "",
      position_title: "",
      job_url: "",
      location: "",
      salary_range: "",
      status: JobStatus.APPLIED,
      notes: "",
      applied_date: "",
      interview_date: "",
    },
  });

  useEffect(() => {
    if (initialData) {
      reset({
        company_name: initialData.company_name,
        position_title: initialData.position_title,
        job_url: initialData.job_url || "",
        location: initialData.location || "",
        salary_range: initialData.salary_range || "",
        status: initialData.status,
        notes: initialData.notes || "",
        applied_date: initialData.applied_date
          ? new Date(initialData.applied_date).toISOString().split("T")[0]
          : "",
        interview_date: initialData.interview_date
          ? new Date(initialData.interview_date).toISOString().slice(0, 16)
          : "",
      });
    } else {
      reset({
        company_name: "",
        position_title: "",
        job_url: "",
        location: "",
        salary_range: "",
        status: JobStatus.APPLIED,
        notes: "",
        applied_date: new Date().toISOString().split("T")[0],
        interview_date: "",
      });
    }
  }, [initialData, reset, isOpen]);

  const handleClose = () => {
    setSubmitError("");
    setActiveTab("details");
    onClose();
  };

  const [now] = useState(() => Date.now());

  if (!isOpen) return null;

  const onFormSubmit = async (data: JobFormData) => {
    setIsSubmitting(true);
    setSubmitError("");
    try {
      const payload: JobCreate = {
        company_name: data.company_name,
        position_title: data.position_title,
        job_url: data.job_url || null,
        location: data.location || null,
        salary_range: data.salary_range || null,
        status: data.status,
        notes: data.notes || null,
        applied_date: data.applied_date ? new Date(data.applied_date).toISOString() : null,
        interview_date: data.interview_date ? new Date(data.interview_date).toISOString() : null,
      };
      await onSubmit(payload);
      handleClose();
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { detail?: string } } };
      setSubmitError(axiosErr.response?.data?.detail || "Đã xảy ra lỗi, vui lòng thử lại");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Show upcoming interview badge
  const hasUpcomingInterview =
    initialData?.interview_date &&
    new Date(initialData.interview_date).getTime() > now;

  return (
    <div className="modal-overlay">
      <div className="modal-content" style={{ maxWidth: "680px" }}>
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[var(--color-border)] mb-0">
          <div>
            <h3 className="text-lg font-bold text-[var(--color-text-primary)]">
              {title}
            </h3>
            {hasUpcomingInterview && (
              <div className="flex items-center gap-1.5 mt-1">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 border border-amber-500/30">
                  <Clock className="w-3 h-3" />
                  Phỏng vấn sắp tới
                </span>
              </div>
            )}
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs – only show Attachments tab when editing an existing job */}
        {initialData && (
          <div className="flex border-b border-[var(--color-border)] mb-4">
            {([
              { key: "details", label: "Thông tin" },
              { key: "attachments", label: "File đính kèm" },
              { key: "ai", label: "Phân tích hồ sơ" },
            ] as const).map(({ key, label }) => (
              <button
                key={key}
                onClick={() => setActiveTab(key)}
                className={`px-4 py-2.5 text-xs font-medium transition-colors border-b-2 -mb-px ${
                  activeTab === key
                    ? key === "ai"
                      ? "border-violet-500 text-violet-700"
                      : "border-indigo-500 text-indigo-700"
                    : "border-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {/* ── Tab: Details ──────────────────────────────────────────── */}
        {(!initialData || activeTab === "details") && (
          <>
            {!initialData && <div className="mb-4" />}
            {submitError && (
              <div className="p-3 mb-4 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-700 text-xs">
                {submitError}
              </div>
            )}

            <form onSubmit={handleSubmit(onFormSubmit)} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Tên công ty */}
                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
                    Tên công ty *
                  </label>
                  <div className="relative">
                    <Building className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted)]" />
                    <input
                      {...register("company_name")}
                      placeholder="Google, VNG, Shopee..."
                      className={`input pl-9 text-xs ${errors.company_name ? "input-error" : ""}`}
                    />
                  </div>
                  {errors.company_name && (
                    <p className="text-rose-700 text-[11px] mt-1">
                      {errors.company_name.message}
                    </p>
                  )}
                </div>

                {/* Vị trí ứng tuyển */}
                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
                    Vị trí ứng tuyển *
                  </label>
                  <div className="relative">
                    <Briefcase className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted)]" />
                    <input
                      {...register("position_title")}
                      placeholder="Frontend Developer..."
                      className={`input pl-9 text-xs ${errors.position_title ? "input-error" : ""}`}
                    />
                  </div>
                  {errors.position_title && (
                    <p className="text-rose-700 text-[11px] mt-1">
                      {errors.position_title.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Trạng thái */}
                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
                    Trạng thái tuyển dụng
                  </label>
                  <select {...register("status")} className="select text-xs">
                    <option value={JobStatus.SAVED}>Đã lưu</option>
                    <option value={JobStatus.APPLIED}>Đã nộp</option>
                    <option value={JobStatus.INTERVIEWING}>Phỏng vấn</option>
                    <option value={JobStatus.OFFERED}>Nhận Offer</option>
                    <option value={JobStatus.REJECTED}>Bị từ chối</option>
                  </select>
                </div>

                {/* Mức lương */}
                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
                    Mức lương
                  </label>
                  <div className="relative">
                    <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted)]" />
                    <input
                      {...register("salary_range")}
                      placeholder="15 - 25 triệu, $1,500..."
                      className="input pl-9 text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Địa điểm */}
                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
                    Địa điểm làm việc
                  </label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted)]" />
                    <input
                      {...register("location")}
                      placeholder="Hà Nội, TP.HCM, Remote..."
                      className="input pl-9 text-xs"
                    />
                  </div>
                </div>

                {/* Ngày ứng tuyển */}
                <div>
                  <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
                    Ngày ứng tuyển
                  </label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted)]" />
                    <input
                      type="date"
                      {...register("applied_date")}
                      className="input pl-9 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Interview Date & Time (full-width) */}
              <div>
                <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
                  Ngày & giờ phỏng vấn
                  <span className="ml-1 text-[10px] text-amber-700 font-normal">
                    ← Sẽ gửi email nhắc nhở
                  </span>
                </label>
                <div className="relative">
                  <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-amber-700/70" />
                  <input
                    type="datetime-local"
                    {...register("interview_date")}
                    className="input pl-9 text-xs"
                  />
                </div>
              </div>

              {/* Link tuyển dụng */}
              <div>
                <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
                  Link bài tuyển dụng
                </label>
                <div className="relative">
                  <LinkIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted)]" />
                  <input
                    {...register("job_url")}
                    placeholder="https://linkedin.com/jobs/..."
                    className={`input pl-9 text-xs ${errors.job_url ? "input-error" : ""}`}
                  />
                </div>
                {errors.job_url && (
                  <p className="text-rose-700 text-[11px] mt-1">
                    {errors.job_url.message}
                  </p>
                )}
              </div>

              {/* Ghi chú */}
              <div>
                <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
                  Ghi chú thêm
                </label>
                <div className="relative">
                  <FileText className="absolute left-3 top-3 w-4 h-4 text-[var(--color-text-muted)]" />
                  <textarea
                    {...register("notes")}
                    rows={3}
                    placeholder="Vòng 1 pv HR, chuẩn bị LeetCode, người liên hệ..."
                    className="input pl-9 text-xs resize-none"
                  />
                </div>
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={isSubmitting}
                  className="btn btn-ghost text-xs"
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn btn-primary text-xs"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Đang lưu...
                    </>
                  ) : (
                    "Lưu thông tin"
                  )}
                </button>
              </div>
            </form>
          </>
        )}

        {/* ── Tab: Attachments ──────────────────────────────────────── */}
        {initialData && activeTab === "attachments" && (
          <div className="pt-2">
            <AttachmentPanel jobId={initialData.id} />
            <div className="flex justify-end pt-4 border-t border-[var(--color-border)] mt-4">
              <button onClick={handleClose} className="btn btn-ghost text-xs">
                Đóng
              </button>
            </div>
          </div>
        )}

        {/* ── Tab: AI Insights ──────────────────────────────────────── */}
        {initialData && activeTab === "ai" && (
          <div className="overflow-y-auto max-h-[65vh] pr-1">
            <AIInsightsPanel job={initialData} />
            <div className="flex justify-end pt-4 border-t border-[var(--color-border)] mt-4">
              <button onClick={handleClose} className="btn btn-ghost text-xs">
                Đóng
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
