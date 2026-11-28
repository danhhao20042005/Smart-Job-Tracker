"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import apiClient from "@/lib/api-client";
import {
  JobStatus,
  type JobOut,
  type JobCreate,
  type JobUpdate,
  type JobPaginatedResponse,
} from "@/lib/types";
import { getStatusColor, formatDate } from "@/lib/utils";
import { JobModal } from "@/components/job-modal";
import { DeleteConfirmModal } from "@/components/delete-confirm-modal";
import {
  Search,
  Plus,
  Edit2,
  Trash2,
  ExternalLink,
  Building,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Filter,
  Loader2,
  Calendar,
  Clock,
  FileText,
} from "lucide-react";

export default function JobsManagementPage() {
  const queryClient = useQueryClient();

  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [page, setPage] = useState(1);
  const limit = 10;

  // Debounce search input (400ms)
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1); // Reset to page 1 on new search
    }, 400);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  // Modals state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<JobOut | null>(null);
  const [deletingJob, setDeletingJob] = useState<JobOut | null>(null);

  // Fetch Jobs Query
  const { data, isLoading, isFetching } = useQuery<JobPaginatedResponse>({
    queryKey: ["jobs", page, limit, debouncedSearch, statusFilter],
    queryFn: async () => {
      const params: Record<string, string | number> = {
        page,
        limit,
      };
      if (debouncedSearch) params.search = debouncedSearch;
      if (statusFilter !== "ALL") params.status = statusFilter;

      const res = await apiClient.get<JobPaginatedResponse>("/api/v1/jobs", {
        params,
      });
      return res.data;
    },
  });

  // Create Job Mutation
  const createMutation = useMutation({
    mutationFn: async (newJob: JobCreate) => {
      const res = await apiClient.post<JobOut>("/api/v1/jobs", newJob);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["jobs"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-overview"] });
    },
  });

  // Update Job Mutation
  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: JobUpdate }) => {
      const res = await apiClient.put<JobOut>(`/api/v1/jobs/${id}`, data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["jobs"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-overview"] });
    },
  });

  // Delete Job Mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiClient.delete(`/api/v1/jobs/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["jobs"] });
      queryClient.invalidateQueries({ queryKey: ["analytics-overview"] });
    },
  });

  // Handle Quick Status Change
  const handleQuickStatusChange = async (jobId: number, newStatus: JobStatus) => {
    await updateMutation.mutateAsync({
      id: jobId,
      data: { status: newStatus },
    });
  };

  const [now] = useState(() => Date.now());

  // Helper: compute interview countdown text
  function getInterviewCountdown(interviewDate: string | null): string | null {
    if (!interviewDate) return null;
    const diff = new Date(interviewDate).getTime() - now;
    if (diff <= 0) return null; // Already passed
    const hours = Math.floor(diff / (1000 * 60 * 60));
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    return `${days} ngày`;
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page Title & Add Button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
            Quản lý đơn ứng tuyển
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">
            Theo dõi danh sách các cơ hội việc làm, trạng thái phỏng vấn và các ghi chú quan trọng.
          </p>
        </div>

        <button
          onClick={() => setIsCreateOpen(true)}
          className="btn btn-primary self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Thêm đơn ứng tuyển
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="card p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted)]" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo tên công ty hoặc vị trí ứng tuyển..."
            className="input pl-10 text-xs"
          />
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 shrink-0">
            <Filter className="w-4 h-4 text-[var(--color-text-muted)]" />
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="select text-xs w-44"
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value={JobStatus.SAVED}>Đã lưu</option>
              <option value={JobStatus.APPLIED}>Đã nộp</option>
              <option value={JobStatus.INTERVIEWING}>Phỏng vấn</option>
              <option value={JobStatus.OFFERED}>Nhận Offer</option>
              <option value={JobStatus.REJECTED}>Bị từ chối</option>
            </select>
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div className="card p-0 overflow-hidden relative">
        {isFetching && !isLoading && (
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-indigo-500/20 overflow-hidden">
            <div className="h-full bg-indigo-500 animate-pulse w-full" />
          </div>
        )}

        {isLoading ? (
          <div className="h-64 flex flex-col items-center justify-center gap-3 text-[var(--color-text-secondary)]">
            <Loader2 className="w-8 h-8 animate-spin text-indigo-500" />
            <p className="text-xs">Đang tải danh sách việc làm...</p>
          </div>
        ) : data && data.items.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-hover)] text-xs font-semibold text-[var(--color-text-muted)] uppercase">
                  <th className="py-3 px-4">Công ty & Vị trí</th>
                  <th className="py-3 px-4">Mức lương & Địa điểm</th>
                  <th className="py-3 px-4">Ngày nộp</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)] text-sm">
                {data.items.map((job) => (
                  <tr
                    key={job.id}
                    className="hover:bg-[var(--color-surface-hover)]/70 transition-colors"
                  >
                    {/* Công ty & Vị trí */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center shrink-0">
                          <Building className="w-4 h-4 text-indigo-700" />
                        </div>
                        <div className="overflow-hidden">
                          <div className="flex items-center gap-1.5 font-semibold text-[var(--color-text-primary)] leading-tight">
                            <span>{job.company_name}</span>
                            {job.job_url && (
                              <a
                                href={job.job_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[var(--color-text-muted)] hover:text-indigo-700 transition-colors"
                                title="Xem bài đăng tuyển dụng"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                          <span className="text-xs text-[var(--color-text-secondary)]">
                            {job.position_title}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Mức lương & Địa điểm */}
                    <td className="py-3.5 px-4">
                      <div className="text-xs space-y-0.5">
                        <div className="font-medium text-[var(--color-text-primary)]">
                          {job.salary_range || "Thoả thuận"}
                        </div>
                        {job.location && (
                          <div className="text-[var(--color-text-muted)] flex items-center gap-1">
                            <MapPin className="w-3 h-3 shrink-0" />
                            <span className="truncate max-w-[150px]">{job.location}</span>
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Ngày nộp & Interview badge */}
                    <td className="py-3.5 px-4 text-xs text-[var(--color-text-muted)]">
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 shrink-0" />
                          <span>{formatDate(job.applied_date || job.created_at)}</span>
                        </div>
                        {getInterviewCountdown(job.interview_date) && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 border border-amber-500/30 w-fit">
                            <Clock className="w-2.5 h-2.5" />
                            {getInterviewCountdown(job.interview_date)}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Trạng thái (Quick Dropdown) */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <select
                          value={job.status}
                          onChange={(e) =>
                            handleQuickStatusChange(job.id, e.target.value as JobStatus)
                          }
                          className={`badge text-xs py-1 px-2 cursor-pointer outline-none bg-[var(--color-surface)] border ${getStatusColor(
                            job.status
                          )}`}
                        >
                          <option value={JobStatus.SAVED}>Đã lưu</option>
                          <option value={JobStatus.APPLIED}>Đã nộp</option>
                          <option value={JobStatus.INTERVIEWING}>Phỏng vấn</option>
                          <option value={JobStatus.OFFERED}>Nhận Offer</option>
                          <option value={JobStatus.REJECTED}>Bị từ chối</option>
                          <option value={JobStatus.INVITED}>Được mời</option>
                        </select>
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={`/dashboard/jobs/${job.id}/resume-builder`}
                          className="rounded-md p-1.5 text-[var(--color-text-muted)] transition-colors hover:bg-emerald-500/10 hover:text-emerald-700"
                          title="Tạo CV theo công việc" aria-label="Tạo CV theo công việc"
                        >
                          <FileText className="h-4 w-4" />
                        </Link>
                        <button
                          onClick={() => setEditingJob(job)}
                          className="p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-indigo-700 hover:bg-indigo-500/10 transition-colors"
                          title="Chỉnh sửa đơn"
                          aria-label={`Chỉnh sửa đơn ứng tuyển vị trí ${job.position_title}`}
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setDeletingJob(job)}
                          className="p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-rose-700 hover:bg-rose-500/10 transition-colors"
                          title="Xóa đơn"
                          aria-label={`Xóa đơn ứng tuyển vị trí ${job.position_title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-16 px-4">
            <Building className="w-12 h-12 text-[var(--color-text-muted)] mx-auto mb-3 opacity-40" />
            <h3 className="text-base font-semibold text-[var(--color-text-primary)]">
              Không tìm thấy đơn ứng tuyển nào
            </h3>
            <p className="text-xs text-[var(--color-text-muted)] mt-1 max-w-sm mx-auto">
              {searchTerm || statusFilter !== "ALL"
                ? "Không có bản ghi nào khớp với điều kiện tìm kiếm và bộ lọc hiện tại."
                : "Bắt đầu thêm công ty và vị trí bạn đang quan tâm hoặc ứng tuyển."}
            </p>
            {!searchTerm && statusFilter === "ALL" && (
              <button
                onClick={() => setIsCreateOpen(true)}
                className="btn btn-primary text-xs mt-4"
              >
                <Plus className="w-4 h-4" />
                Thêm đơn đầu tiên
              </button>
            )}
          </div>
        )}

        {/* Pagination bar */}
        {data && data.total > 0 && (
          <div className="p-4 border-t border-[var(--color-border)] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--color-text-muted)]">
            <div>
              Hiển thị <span className="font-semibold text-[var(--color-text-primary)]">{(page - 1) * limit + 1}</span> -{" "}
              <span className="font-semibold text-[var(--color-text-primary)]">
                {Math.min(page * limit, data.total)}
              </span>{" "}
              trong tổng số{" "}
              <span className="font-semibold text-[var(--color-text-primary)]">{data.total}</span> đơn
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="btn btn-ghost py-1 px-2.5 text-xs"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Trước
              </button>

              <span className="px-2 text-[var(--color-text-secondary)] font-medium">
                Trang {page} / {data.total_pages || 1}
              </span>

              <button
                onClick={() => setPage((p) => Math.min(data.total_pages || 1, p + 1))}
                disabled={page >= data.total_pages}
                className="btn btn-ghost py-1 px-2.5 text-xs"
              >
                Sau
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal: Thêm mới */}
      <JobModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Thêm đơn ứng tuyển mới"
        onSubmit={async (payload) => {
          await createMutation.mutateAsync(payload);
        }}
      />

      {/* Modal: Chỉnh sửa */}
      <JobModal
        isOpen={Boolean(editingJob)}
        onClose={() => setEditingJob(null)}
        title="Chỉnh sửa đơn ứng tuyển"
        initialData={editingJob}
        onSubmit={async (payload) => {
          if (editingJob) {
            await updateMutation.mutateAsync({
              id: editingJob.id,
              data: payload,
            });
          }
        }}
      />

      {/* Modal: Xác nhận Xóa */}
      <DeleteConfirmModal
        isOpen={Boolean(deletingJob)}
        onClose={() => setDeletingJob(null)}
        title="Xác nhận xóa hồ sơ"
        description={`Bạn có chắc chắn muốn xóa đơn ứng tuyển vị trí "${deletingJob?.position_title}" tại công ty "${deletingJob?.company_name}"?`}
        onConfirm={async () => {
          if (deletingJob) {
            await deleteMutation.mutateAsync(deletingJob.id);
          }
        }}
      />
    </div>
  );
}
