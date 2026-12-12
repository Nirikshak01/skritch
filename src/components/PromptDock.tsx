import React, { useState } from 'react';
import { KeyRound, PenTool, Square, X } from 'lucide-react';
import { CanvasTheme } from '../themes/themes';

interface PromptDockProps {
  theme: CanvasTheme;
  isStreaming: boolean;
  apiConfigured: boolean;
  activeFrameLabel: string | null;
  errorMessage: string | null;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onSubmitPrompt: (prompt: string) => void;
  onStopStreaming: () => void;
  onOpenSettings: () => void;
  onDismissError: () => void;
}

export const PromptDock: React.FC<PromptDockProps> = ({
  theme,
  isStreaming,
  apiConfigured,
  activeFrameLabel,
  errorMessage,
  inputRef,
  onSubmitPrompt,
  onStopStreaming,
  onOpenSettings,
  onDismissError,
}) => {
  const [prompt, setPrompt] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isStreaming) {
      onStopStreaming();
      return;
    }
    const clean = prompt.trim();
    if (!clean) return;
    if (!apiConfigured) {
      onOpenSettings();
      return;
    }
    onSubmitPrompt(clean);
    setPrompt('');
  };

  return (
    <div className="relative pointer-events-auto w-full max-w-[500px] hidden sm:flex flex-col items-center gap-2 min-w-0">
      {errorMessage && (
        <div
          className="w-full px-3 py-2 rounded-lg text-[12px] flex items-center justify-between gap-2"
          style={{
            backgroundColor: theme.chrome.islandBg,
            color: '#E03131',
            boxShadow: theme.chrome.islandShadow,
          }}
        >
          <span className="truncate">{errorMessage}</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenSettings}
              className="px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer"
              style={{
                backgroundColor: theme.chrome.pillBg,
                color: theme.chrome.text,
              }}
            >
              API Settings
            </button>
            <button
              type="button"
              onClick={onDismissError}
              className="p-0.5 cursor-pointer opacity-70 hover:opacity-100"
              aria-label="Dismiss error"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="w-full h-10 sm:h-11 rounded-xl pl-3 pr-1.5 flex items-center gap-2"
        style={{
          backgroundColor: theme.chrome.islandBg,
          boxShadow: theme.chrome.islandShadow,
        }}
      >
        <PenTool
          className="w-4 h-4 shrink-0"
          style={{ color: theme.chrome.mutedText }}
          strokeWidth={1.85}
        />
        <input
          ref={inputRef}
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          disabled={isStreaming}
          placeholder={
            activeFrameLabel
              ? `Modify "${activeFrameLabel}" or sketch a new app...`
              : 'Sketch an interactive OpenUI app with AI...'
          }
          className="flex-1 bg-transparent text-[12.5px] sm:text-[13px] outline-none select-text min-w-0"
          style={{ color: theme.chrome.text }}
        />

        {!apiConfigured && !isStreaming && (
          <button
            type="button"
            onClick={onOpenSettings}
            title="Add your BYOK API key to generate custom UIs"
            className="h-7 px-2 rounded-lg text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor: theme.chrome.pillBg,
              color: theme.chrome.mutedText,
            }}
          >
            <KeyRound className="w-3 h-3" />
            <span>Add Key</span>
          </button>
        )}

        <button
          type="submit"
          className="h-8 px-3.5 rounded-lg text-[12.5px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer hover:brightness-95"
          style={{
            backgroundColor: isStreaming ? '#E03131' : theme.chrome.primaryBg,
            color: isStreaming ? '#FFFFFF' : theme.chrome.primaryText,
            border: isStreaming
              ? '1.5px solid #B91C1C'
              : `1.5px solid ${theme.chrome.primaryBorder}`,
          }}
        >
          {isStreaming ? (
            <>
              <Square className="w-3 h-3 fill-current" />
              <span>Stop</span>
            </>
          ) : (
            <span>Sketch</span>
          )}
        </button>
      </form>
    </div>
  );
};
