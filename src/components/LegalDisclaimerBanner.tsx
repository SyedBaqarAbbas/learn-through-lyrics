import React from 'react';
import { AlertCircleIcon } from './icons';

interface LegalDisclaimerBannerProps {
  onOpenNoticeModal: () => void;
}

export const LegalDisclaimerBanner: React.FC<LegalDisclaimerBannerProps> = ({ onOpenNoticeModal }) => {
  return (
    <div className="p-3 bg-slate-900/80 border border-slate-800 rounded-xl text-slate-400 text-xs flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <AlertCircleIcon className="w-4 h-4 text-amber-400 shrink-0" />
        <span>
          <strong>Educational Purpose Only:</strong> Non-commercial practice. Copyright infringement results in legal action.
        </span>
      </div>
      <button
        onClick={onOpenNoticeModal}
        className="text-indigo-400 hover:text-indigo-300 underline font-medium cursor-pointer"
      >
        Copyright & Takedown Policy
      </button>
    </div>
  );
};
