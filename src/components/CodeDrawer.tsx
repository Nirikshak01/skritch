import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Plus, RotateCcw, X } from 'lucide-react';
import { CanvasTheme } from '../themes/themes';
import { ParseWarning, TelemetryStats } from '../engine/types';

interface CodeDrawerProps {
  open: boolean;
  theme: CanvasTheme;
  frameLabel: string | null;
  hasActiveFrame: boolean;
  code: string;
  isStreaming: boolean;
  warnings: ParseWarning[];
  telemetry: TelemetryStats;
  onClose: () => void;
  onCodeChange: (nextCode: string) => void;
  onCreateNewFrame: () => void;
  onReplaySketch: () => void;
}

export const CodeDrawer: React.FC<CodeDrawerProps> = ({
  open,
  theme,
  frameLabel,
  hasActiveFrame,
  code,
  isStreaming,
  warnings,
  telemetry,
  onClose,
  onCodeChange,
  onCreateNewFrame,
  onReplaySketch,
}) => {
  const [localText, setLocalText] = useState(code);
  const [copied, setCopied] = useState(false);
  const debounceRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setLocalText(code);
  }, [code]);

  useEffect(() => {
    if (isStreaming && textareaRef.current) {
      textareaRef.current.scrollTop = textareaRef.current.scrollHeight;
      if (gutterRef.current) {
        gutterRef.current.scrollTop = textareaRef.current.scrollHeight;
      }
    }
  }, [code, isStreaming]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setLocalText(val);
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }
    debounceRef.current = window.setTimeout(() => {
      onCodeChange(val);
    }, 100);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(localText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleScroll = () => {
    if (textareaRef.current && gutterRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const lineCount = Math.max(1, localText.split(/\r?\n/).length);

  return (
    <aside
      aria-label="OpenUI Lang live code editor"
      className={`fixed top-[60px] right-3 bottom-16 z-20 w-[390px] max-w-[calc(100vw-1.5rem)] rounded-xl flex flex-col overflow-hidden transition-transform duration-200 ease-out ${
        open ? 'translate-x-0 pointer-events-auto' : 'translate-x-[calc(100%+2rem)] pointer-events-none'
      }`}
      style={{
        backgroundColor: theme.chrome.islandBg,
        color: theme.chrome.text,
        boxShadow: theme.chrome.islandShadow,
      }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-3.5 py-2.5 border-b shrink-0 gap-2"
        style={{ borderColor: theme.chrome.divider }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[13px] font-semibold truncate">
            {frameLabel ? `OpenUI · ${frameLabel}` : 'OpenUI Lang Source'}
          </span>
          {isStreaming && (
            <span
              className="text-[11px] font-semibold px-1.5 py-0.5 rounded shrink-0"
              style={{
                backgroundColor: theme.chrome.activeBg,
                color: theme.chrome.activeText,
                border: `1px solid ${theme.chrome.activeBorder}`,
              }}
            >
              Streaming...
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!hasActiveFrame && (
            <button
              type="button"
              onClick={onCreateNewFrame}
              className="h-7 px-2 rounded-md flex items-center gap-1 text-[11px] font-semibold cursor-pointer transition-all hover:brightness-95"
              style={{
                backgroundColor: theme.chrome.primaryBg,
                color: theme.chrome.primaryText,
                border: `1.5px solid ${theme.chrome.primaryBorder}`,
              }}
            >
              <Plus className="w-3 h-3" />
              <span>New Frame</span>
            </button>
          )}
          <button
            type="button"
            onClick={onReplaySketch}
            title="Replay sketch animation"
            className="w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer hover:opacity-80"
            style={{ color: theme.chrome.mutedText }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleCopy}
            title="Copy OpenUI source"
            className="h-7 px-2 rounded-md flex items-center gap-1 text-[11px] font-medium transition-colors cursor-pointer"
            style={{
              backgroundColor: theme.chrome.pillBg,
              color: theme.chrome.text,
            }}
          >
            {copied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close code drawer"
            aria-label="Close code drawer"
            className="w-7 h-7 rounded-md flex items-center justify-center transition-colors cursor-pointer hover:opacity-80"
            style={{ color: theme.chrome.mutedText }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Editor Body with Line Numbers */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        <div
          ref={gutterRef}
          aria-hidden="true"
          className="w-10 py-3 pr-2 text-right font-mono-code text-[12px] leading-[1.6] select-none overflow-hidden shrink-0 border-r"
          style={{
            backgroundColor: theme.chrome.inputBg,
            color: theme.chrome.mutedText,
            borderColor: theme.chrome.divider,
            opacity: 0.72,
          }}
        >
          {Array.from({ length: lineCount }, (_, idx) => (
            <div key={idx + 1}>{idx + 1}</div>
          ))}
        </div>

        <textarea
          ref={textareaRef}
          value={localText}
          onChange={handleChange}
          onScroll={handleScroll}
          spellCheck={false}
          wrap="off"
          placeholder="state count = 0&#10;root = Stack(width=820, gap=14, children=[...])"
          className="flex-1 py-3 px-3 font-mono-code text-[12px] leading-[1.6] resize-none outline-none sketch-scroll overflow-auto select-text"
          style={{
            backgroundColor: theme.chrome.inputBg,
            color: theme.chrome.text,
          }}
        />
      </div>

      {/* Footer Status */}
      <div
        className="px-3.5 py-2 border-t flex items-center justify-between text-[11px] font-mono-code shrink-0"
        style={{
          borderColor: theme.chrome.divider,
          color: theme.chrome.mutedText,
        }}
      >
        <span>
          {telemetry.componentCount} nodes · {telemetry.openuiTokens} tok (vs ~
          {telemetry.jsonAstTokens} JSON)
        </span>
        <span
          style={{
            color: warnings.length > 0 ? '#E67700' : theme.chrome.mutedText,
          }}
        >
          {warnings.length > 0 ? `${warnings.length} skipped` : 'Live sync'}
        </span>
      </div>
    </aside>
  );
};
