import React, { useState } from 'react';
import type { SubtitleTrack } from '../../types/transcript';
import { parseSubtitleFile, MAX_SUBTITLE_FILE_SIZE } from './subtitleParser';
import {
  ExternalLinkIcon,
  CopyIcon,
  CheckIcon,
  UploadIcon,
  AlertCircleIcon,
  SubtitlesIcon,
} from '../../components/icons';

interface SubtitleImportPanelProps {
  youtubeUrl: string;
  getRecordingDurationMs?: () => number | undefined;
  onTrackImported: (track: SubtitleTrack, title: string) => void | Promise<void>;
  onFileSelected?: () => void;
  onCancel?: () => void;
}

const COMMON_LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'ko', name: 'Korean' },
  { code: 'ja', name: 'Japanese' },
  { code: 'zh', name: 'Chinese' },
  { code: 'ar', name: 'Arabic' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'it', name: 'Italian' },
  { code: 'ru', name: 'Russian' },
  { code: 'hi', name: 'Hindi' },
];

export const SubtitleImportPanel: React.FC<SubtitleImportPanelProps> = ({
  youtubeUrl,
  getRecordingDurationMs,
  onTrackImported,
  onFileSelected,
  onCancel,
}) => {
  const [title, setTitle] = useState('');
  const [copied, setCopied] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState('en');
  const [customLanguage, setCustomLanguage] = useState('');
  const subtitleInput = React.useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(youtubeUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
    }
  };

  const handleOpenDownloader = () => {
    window.open('https://www.vidscript.co', '_blank', 'noopener,noreferrer');
  };

  const processFile = async (file: File) => {
    onFileSelected?.();
    setError(null);
    setIsProcessing(true);

    try {
      if (file.size > MAX_SUBTITLE_FILE_SIZE) {
        throw new Error('File size exceeds the 5MB maximum limit.');
      }

      const lowerName = file.name.toLowerCase();
      if (!lowerName.endsWith('.csv') && !lowerName.endsWith('.srt') && !lowerName.endsWith('.vtt')) {
        throw new Error('Please upload a CSV, SRT or VTT subtitle file.');
      }

      const text = await file.text();
      const cues = parseSubtitleFile(text, file.name, getRecordingDurationMs?.());

      const langObj = COMMON_LANGUAGES.find((l) => l.code === selectedLanguage);
      const languageName = selectedLanguage === 'other' && customLanguage.trim()
        ? customLanguage.trim()
        : langObj ? langObj.name : 'Unknown';

      const format = lowerName.endsWith('.csv') ? 'csv' : lowerName.endsWith('.vtt') ? 'vtt' : 'srt';

      const track: SubtitleTrack = {
        id: `track-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
        languageCode: selectedLanguage,
        languageName,
        filename: file.name,
        format,
        cues,
      };

      await onTrackImported(track, title.trim());
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to import subtitle file.';
      setError(msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Let the learner fix and reselect the same file after a validation error.
    e.currentTarget.value = '';
    if (file) {
      processFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  return (
    <div className="import-form w-full max-w-3xl mx-auto bg-slate-900/90 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <SubtitlesIcon className="w-6 h-6 text-indigo-400" />
            <span>Import Subtitles for Learning</span>
          </h2>
          <p className="text-sm text-slate-400 mt-1">
            Choose a CSV, SRT or VTT subtitle file for this video. Files up to 5 MB are supported.
          </p>
        </div>
        {onCancel && (
          <button
            onClick={onCancel}
            className="text-xs text-slate-400 hover:text-slate-200 underline cursor-pointer self-start sm:self-auto"
          >
            Cancel
          </button>
        )}
      </div>

      {/* Guided steps */}
      <div className="import-steps grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Step 1 */}
        <div className="p-4 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-3">
          <div className="flex items-center gap-2 text-indigo-400 font-semibold text-sm">
            <span className="flex items-center justify-center w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-300 text-xs">1</span>
            <span>Prepare your subtitles</span>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            Already have a file? Choose the language and upload it below. To get a CSV, paste this link into <strong className="text-indigo-300">vidscript.co</strong> and export the Start, Duration and Text columns.
          </p>

          <div className="space-y-2">
            <div className="flex items-center gap-2 p-2 bg-slate-900 rounded-lg border border-slate-800 text-xs text-slate-300 overflow-hidden">
              <span className="truncate flex-1 font-mono">{youtubeUrl}</span>
              <button
                onClick={handleCopyUrl}
                className="inline-flex items-center gap-1 px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-xs transition cursor-pointer shrink-0"
                title="Copy URL"
              >
                {copied ? <CheckIcon className="w-3.5 h-3.5 text-emerald-400" /> : <CopyIcon className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied!' : 'Copy'}</span>
              </button>
            </div>

            <button
              onClick={handleOpenDownloader}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-600/90 hover:bg-indigo-500 text-white text-xs font-semibold rounded-lg transition shadow-md cursor-pointer"
            >
              <span>Open Downloader (vidscript.co)</span>
              <ExternalLinkIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Step 2 */}
        <div className="p-4 bg-slate-950/60 rounded-xl border border-slate-800/80 space-y-3 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-indigo-400 font-semibold text-sm mb-3">
              <span className="flex items-center justify-center w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-300 text-xs">2</span>
              <span>Select Subtitle Language</span>
            </div>

            <div className="space-y-2">
              <label htmlFor="lesson-name" className="text-xs text-slate-400 block">Lesson name (optional)</label>
              <input id="lesson-name" type="text" maxLength={100} value={title}
                onChange={event => setTitle(event.target.value)}
                className="w-full bg-slate-900 border border-slate-700 text-slate-200 rounded-lg px-3 py-2 text-xs" />
              <label htmlFor="subtitle-language" className="text-xs text-slate-400 block">Target language</label>
              <select
                id="subtitle-language"
                value={selectedLanguage}
                onChange={(e) => setSelectedLanguage(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 text-slate-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-indigo-500"
              >
                <option value="">Language unknown</option>
                {COMMON_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name}
                  </option>
                ))}
                <option value="other">Other language...</option>
              </select>

              {selectedLanguage === 'other' && (
                <input
                  type="text"
                  placeholder="Enter language name (e.g. Swedish)"
                  value={customLanguage}
                  onChange={(e) => setCustomLanguage(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 text-slate-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-indigo-500 mt-2"
                />
              )}
            </div>
          </div>

          <div className="text-[11px] text-slate-500 italic">
            Note: Subtitles are processed 100% locally in your browser.
          </div>
        </div>
      </div>

      {/* Upload Zone */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`drop-subtitles relative border-2 border-dashed rounded-xl focus-within:ring-2 focus-within:ring-indigo-400 p-8 text-center cursor-pointer transition-all ${
          isDragging
            ? 'border-indigo-500 bg-indigo-500/10'
            : 'border-slate-700 hover:border-indigo-500/60 bg-slate-950/40 hover:bg-slate-950/80'
        }`}
      >
        <input
          ref={subtitleInput}
          type="file"
          accept=".csv,.srt,.vtt"
          onChange={handleFileChange}
          aria-label="Choose a CSV, SRT or VTT subtitle file"
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />

        <div className="flex flex-col items-center justify-center gap-3">
          <div className="p-3 bg-indigo-500/10 text-indigo-400 rounded-full border border-indigo-500/20">
            <UploadIcon className="w-8 h-8" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-200">
              Drag & drop your CSV, SRT or VTT file here
            </p>
            <p className="text-xs text-amber-300/90 font-mono mt-1">
              CSV columns should include Start, Duration and Text.
            </p>
            <p className="text-[11px] text-slate-400 mt-1">or click to browse from your device (Max 5MB)</p>
          </div>
        </div>

        {isProcessing && (
          <div className="absolute inset-0 bg-slate-950/90 rounded-xl flex items-center justify-center text-indigo-400 text-sm font-medium">
            Processing subtitle file…
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-xs">
          <AlertCircleIcon className="w-4 h-4 shrink-0" />
          <span className="whitespace-pre-line">{error}</span>
          <button
            type="button"
            onClick={() => subtitleInput.current?.click()}
            className="rounded-lg bg-slate-800 px-3 py-2 font-semibold text-indigo-200 hover:bg-slate-700 focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer"
          >
            Choose another subtitle file
          </button>
        </div>
      )}
    </div>
  );
};
