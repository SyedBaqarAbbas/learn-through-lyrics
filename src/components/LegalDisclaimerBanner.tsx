import React from 'react';
import { AlertCircleIcon } from './icons';

interface LegalDisclaimerBannerProps {
  onOpenNoticeModal?: () => void;
  compact?: boolean;
}

export const LegalDisclaimerBanner: React.FC<LegalDisclaimerBannerProps> = ({
  onOpenNoticeModal,
  compact = false,
}) => {
  if (compact) {
    return (
      <div className="p-3 bg-slate-900/80 border border-slate-800 rounded-xl text-slate-400 text-xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AlertCircleIcon className="w-4 h-4 text-amber-400 shrink-0" />
          <span>
            <strong>Educational Purpose Only:</strong> Non-commercial practice. Copyright infringement results in legal action.
          </span>
        </div>
        {onOpenNoticeModal && (
          <button
            onClick={onOpenNoticeModal}
            className="text-indigo-400 hover:text-indigo-300 underline font-medium cursor-pointer"
          >
            Copyright & Takedown Policy
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="p-4 bg-slate-900/90 border border-amber-500/20 rounded-2xl text-xs text-slate-300 shadow-lg space-y-2">
      <div className="flex items-center gap-2 text-amber-400 font-semibold">
        <AlertCircleIcon className="w-4 h-4 shrink-0" />
        <span>Educational Purpose & Copyright Notice</span>
      </div>
      <p className="text-slate-400 leading-relaxed">
        LTL is strictly for non-commercial educational purposes. Any copyright infringement results in legal action. If anyone feels their copyrights are violated, please <strong>contact me directly through my profile</strong> so I can take the app or content down immediately.
      </p>
      {onOpenNoticeModal && (
        <button
          onClick={onOpenNoticeModal}
          className="text-xs text-indigo-400 hover:text-indigo-300 underline font-semibold cursor-pointer inline-block pt-1"
        >
          View Full Legal & Takedown Notice &rarr;
        </button>
      )}
    </div>
  );
};
