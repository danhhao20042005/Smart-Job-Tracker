"use client";

import { useRef, useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import apiClient from "@/lib/api-client";
import type { AttachmentOut } from "@/lib/types";
import { useLanguage } from "@/context/language-context";
import {
  Upload,
  File,
  FileText,
  Trash2,
  Download,
  Loader2,
  AlertCircle,
  Paperclip,
} from "lucide-react";

interface AttachmentPanelProps {
  jobId: number;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const ALLOWED_TYPES = [".pdf", ".doc", ".docx"];
const MAX_SIZE_MB = 5;

function getFileUrl(fileUrl: string): string {
  if (fileUrl.startsWith("http://") || fileUrl.startsWith("https://")) {
    return fileUrl;
  }
  if (API_BASE.startsWith("http://") || API_BASE.startsWith("https://")) {
    try {
      return new URL(fileUrl, API_BASE).href;
    } catch {
      return fileUrl;
    }
  }
  return fileUrl;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function FileIcon({ fileType }: { fileType: string }) {
  if (fileType === "pdf") return <FileText className="w-4 h-4 text-rose-700" />;
  return <File className="w-4 h-4 text-blue-700" />;
}

export function AttachmentPanel({ jobId }: AttachmentPanelProps) {
  const queryClient = useQueryClient();
  const { pick } = useLanguage();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const { data: attachments = [], isLoading } = useQuery<AttachmentOut[]>({
    queryKey: ["attachments", jobId],
    queryFn: async () => {
      const res = await apiClient.get<AttachmentOut[]>(
        `/api/v1/jobs/${jobId}/attachments`
      );
      return res.data;
    },
    enabled: !!jobId,
  });

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("file", file);
      const res = await apiClient.post<AttachmentOut>(
        `/api/v1/jobs/${jobId}/attachments`,
        formData,
        { headers: { "Content-Type": "multipart/form-data" } }
      );
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["attachments", jobId] });
      setUploadError(null);
    },
    onError: (err: { response?: { data?: { detail?: string } } }) => {
      setUploadError(
        err.response?.data?.detail ||
          pick("Tải lên thất bại, vui lòng thử lại.", "Upload failed, please try again.")
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (attachmentId: string) => {
      await apiClient.delete(
        `/api/v1/jobs/${jobId}/attachments/${attachmentId}`
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["attachments", jobId] });
    },
  });

  const handleFile = useCallback(
    (file: File) => {
      setUploadError(null);
      const ext = "." + file.name.split(".").pop()?.toLowerCase();
      if (!ALLOWED_TYPES.includes(ext)) {
        setUploadError(
          pick(`Chỉ hỗ trợ: ${ALLOWED_TYPES.join(", ")}`, `Supported formats: ${ALLOWED_TYPES.join(", ")}`)
        );
        return;
      }
      if (file.size > MAX_SIZE_MB * 1024 * 1024) {
        setUploadError(
          pick(`Tệp không được vượt quá ${MAX_SIZE_MB} MB.`, `File must not exceed ${MAX_SIZE_MB} MB.`)
        );
        return;
      }
      uploadMutation.mutate(file);
    },
    [uploadMutation, pick]
  );

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };
  const onDragLeave = () => setIsDragging(false);
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };
  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = "";
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Paperclip className="w-4 h-4 text-[var(--color-text-muted)]" />
        <span className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide">
          {pick("Tệp đính kèm", "Attachments")}
        </span>
        <span className="ml-auto text-[11px] text-[var(--color-text-muted)]">
          {attachments.length} {pick("tệp", "files")}
        </span>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onClick={() => !uploadMutation.isPending && fileInputRef.current?.click()}
        className={`
          relative border-2 border-dashed rounded-xl p-4 text-center cursor-pointer
          transition-all duration-200
          ${isDragging
            ? "border-indigo-400 bg-indigo-500/10"
            : "border-[var(--color-border)] hover:border-indigo-500/50 hover:bg-indigo-500/5"
          }
          ${uploadMutation.isPending ? "opacity-60 cursor-wait" : ""}
        `}
      >
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          accept=".pdf,.doc,.docx"
          onChange={onFileChange}
        />
        {uploadMutation.isPending ? (
          <div className="flex flex-col items-center gap-2 py-1">
            <Loader2 className="w-6 h-6 text-indigo-700 animate-spin" />
            <p className="text-xs text-[var(--color-text-muted)]">
              {pick("Đang tải lên...", "Uploading...")}
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1.5 py-1">
            <Upload className="w-6 h-6 text-[var(--color-text-muted)]" />
            <p className="text-xs text-[var(--color-text-secondary)]">
              <span className="text-indigo-700 font-medium">
                {pick("Chọn tệp", "Choose file")}
              </span>{" "}
              {pick("hoặc kéo thả vào đây", "or drag and drop here")}
            </p>
            <p className="text-[10px] text-[var(--color-text-muted)]">
              PDF, DOC, DOCX · {pick(`Tối đa ${MAX_SIZE_MB} MB`, `Max ${MAX_SIZE_MB} MB`)}
            </p>
          </div>
        )}
      </div>

      {uploadError && (
        <div className="flex items-center gap-2 p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20">
          <AlertCircle className="w-3.5 h-3.5 text-rose-700 shrink-0" />
          <p className="text-[11px] text-rose-700">{uploadError}</p>
        </div>
      )}

      {isLoading ? (
        <div className="flex items-center gap-2 py-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--color-text-muted)]" />
          <span className="text-xs text-[var(--color-text-muted)]">
            {pick("Đang tải danh sách...", "Loading attachments...")}
          </span>
        </div>
      ) : attachments.length > 0 ? (
        <ul className="space-y-1.5">
          {attachments.map((att) => (
            <li
              key={att.id}
              className="flex items-center gap-3 p-2.5 rounded-lg bg-[var(--color-surface-hover)] border border-[var(--color-border)] group hover:border-indigo-500/30 transition-colors"
            >
              <FileIcon fileType={att.file_type} />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-[var(--color-text-primary)] truncate">
                  {att.filename}
                </p>
                <p className="text-[10px] text-[var(--color-text-muted)]">
                  {att.file_type.toUpperCase()} · {formatFileSize(att.file_size)}
                </p>
              </div>

              <div className="flex items-center gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                <a
                  href={getFileUrl(att.file_url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={att.filename}
                  className="p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-indigo-700 hover:bg-indigo-500/10 transition-colors"
                  title={pick("Tải xuống", "Download")}
                  aria-label={pick(`Tải xuống ${att.filename}`, `Download ${att.filename}`)}
                >
                  <Download className="w-3.5 h-3.5" />
                </a>
                <button
                  onClick={() => deleteMutation.mutate(att.id)}
                  disabled={deleteMutation.isPending}
                  className="p-1.5 rounded-md text-[var(--color-text-muted)] hover:text-rose-700 hover:bg-rose-500/10 transition-colors"
                  title={pick("Xóa tệp", "Delete file")}
                  aria-label={pick(`Xóa ${att.filename}`, `Delete ${att.filename}`)}
                >
                  {deleteMutation.isPending ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
