import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-xl',
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onBack = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('nexus:back', onBack);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('nexus:back', onBack);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#332823]/45 dark:bg-black/65 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[90vh] flex flex-col bg-[#FFFDF9] dark:bg-[#1F1816] border border-[#E9D9C7] dark:border-[#352925] rounded-xl shadow-xl overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#E9D9C7] dark:border-[#352925]">
          <div className="min-w-0">
            <h2
              id="modal-title"
              className="text-lg font-semibold text-[#332823] dark:text-[#F7F1E8] truncate"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-[#88776E] dark:text-[#B5A49B] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-2 -mr-1 rounded-lg text-[#88776E] hover:text-[#332823] dark:hover:text-[#F7F1E8] hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};
