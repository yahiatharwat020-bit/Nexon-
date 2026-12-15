import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { useNexus } from '../../context/NexusContext';

export const ConfirmDialog: React.FC = () => {
  const { confirmState, closeConfirm } = useNexus();

  if (!confirmState) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#332823]/50 dark:bg-black/70 backdrop-blur-[2px]"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
    >
      <div className="w-full max-w-md bg-[#FFFDF9] dark:bg-[#1F1816] border border-[#E9D9C7] dark:border-[#352925] rounded-xl shadow-2xl p-6">
        <div className="flex items-start gap-3.5">
          <div
            className={`p-2.5 rounded-lg shrink-0 ${
              confirmState.destructive
                ? 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                : 'bg-[#F7F1E8] text-[#641F35] dark:bg-[#2C221E] dark:text-[#E9D9C7]'
            }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3
              id="confirm-title"
              className="text-base font-semibold text-[#332823] dark:text-[#F7F1E8]"
            >
              {confirmState.title}
            </h3>
            <p className="mt-1.5 text-sm text-[#88776E] dark:text-[#B5A49B] leading-relaxed">
              {confirmState.message}
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => closeConfirm(false)}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-[#E9D9C7] dark:border-[#352925] text-[#332823] dark:text-[#F7F1E8] hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E] transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => closeConfirm(true)}
            className={`px-4 py-2 text-sm font-medium rounded-lg text-white transition-colors ${
              confirmState.destructive
                ? 'bg-red-700 hover:bg-red-800'
                : 'bg-[var(--nexus-accent)] hover:bg-[var(--nexus-accent-hover)]'
            }`}
          >
            {confirmState.confirmLabel || 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
};
