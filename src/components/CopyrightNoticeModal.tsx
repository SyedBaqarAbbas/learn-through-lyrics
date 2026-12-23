import React, { useEffectEvent, useLayoutEffect, useRef } from 'react';
import { AlertTriangleIcon } from './icons';

interface CopyrightNoticeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const CopyrightNoticeModal: React.FC<CopyrightNoticeModalProps> = ({ isOpen, onClose }) => {
  const dismissRef = useRef<HTMLButtonElement>(null);
  const close = useEffectEvent(onClose);

  useLayoutEffect(() => {
    if (!isOpen) return;
    const opener = document.activeElement;
    dismissRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Tab') {
        // The dismissal button is the only action in either direction.
        event.preventDefault();
        dismissRef.current?.focus();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        close();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="copyright-title" className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl space-y-6 text-left relative">
        <div className="flex items-center gap-3 pb-3 border-b border-slate-800">
          <div className="p-2.5 bg-amber-500/10 text-amber-400 rounded-xl border border-amber-500/20">
            <AlertTriangleIcon className="w-6 h-6" />
          </div>
          <div>
            <h3 id="copyright-title" className="text-lg font-bold text-slate-100">
              Educational & Copyright Notice
            </h3>
            <p className="text-xs text-slate-400">Legal disclaimer & takedown policy</p>
          </div>
        </div>

        <div className="space-y-3.5 text-xs text-slate-300 leading-relaxed max-h-[60vh] overflow-y-auto pr-1">
          <div className="p-3 bg-indigo-950/40 border border-indigo-500/20 rounded-2xl text-indigo-200 space-y-1">
            <strong className="block text-indigo-300 font-semibold">Educational Purpose Only</strong>
            <p>
              LTL (Learning Through Lyrics) is created solely for non-commercial, educational language learning. It provides client-side listening exercises to help users practice foreign language comprehension.
            </p>
          </div>

          <div className="p-3 bg-red-950/30 border border-red-500/20 rounded-2xl text-red-200 space-y-1">
            <strong className="block text-red-300 font-semibold">Copyright Infringement & Legal Action</strong>
            <p>
              Any unauthorized commercial reproduction or copyright infringement is strictly prohibited and results in legal action under applicable intellectual property laws.
            </p>
          </div>

          <div className="p-3 bg-amber-950/30 border border-amber-500/20 rounded-2xl text-amber-200 space-y-1">
            <strong className="block text-amber-300 font-semibold">Direct Profile Takedown Contact</strong>
            <p>
              If anyone feels their copyrights are violated or featured without authorization, please contact me directly through my profile so I can take the app or content down immediately.
            </p>
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            ref={dismissRef}
            onClick={onClose}
            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold transition cursor-pointer shadow-lg"
          >
            I Understand
          </button>
        </div>
      </div>
    </div>
  );
};
