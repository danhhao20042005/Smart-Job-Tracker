"use client";

import { useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { useLanguage } from "@/context/language-context";

interface DeleteConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  title: string;
  description: string;
}

export function DeleteConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
}: DeleteConfirmModalProps) {
  const { pick } = useLanguage();
  const [isDeleting, setIsDeleting] = useState(false);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    setIsDeleting(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal-content max-w-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-full bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-rose-700" />
          </div>
          <div>
            <h4 className="text-base font-bold text-[var(--color-text-primary)] leading-tight">
              {title}
            </h4>
            <p className="text-xs text-[var(--color-text-secondary)] mt-1">
              {pick("Hành động này không thể hoàn tác.", "This action cannot be undone.")}
            </p>
          </div>
        </div>

        <p className="text-xs text-[var(--color-text-secondary)] mb-6 bg-[var(--color-surface-hover)] p-3 rounded-lg border border-[var(--color-border)]">
          {description}
        </p>

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="btn btn-ghost text-xs py-2 px-3.5"
          >
            {pick("Hủy", "Cancel")}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isDeleting}
            className="btn btn-danger text-xs py-2 px-3.5"
          >
            {isDeleting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {pick("Đang xóa...", "Deleting...")}
              </>
            ) : (
              pick("Xác nhận xóa", "Confirm delete")
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
