import React from 'react';
import { Eraser, Layers, Sparkles, Workflow, X } from 'lucide-react';
import { CanvasTheme } from '../themes/themes';
import { CanvasElement } from '../engine/types';
import { SkritchWordmark } from './SkritchLogo';

interface WelcomeHintsProps {
  theme: CanvasTheme;
  isEmptyCanvas: boolean;
  welcomeVisible: boolean;
  inspectorCollapsed: boolean;
  openUIFrames: CanvasElement[];
  activeOpenUIFrameId: string | null;
  onDismissWelcome: () => void;
  onBlankCanvas: () => void;
  onLoadAllShowcaseFrames: () => void;
  onFocusFrame: (frameId: string) => void;
  onFitAll: () => void;
  onOpenMermaidModal: () => void;
  onFocusPrompt: () => void;
  onOpenSettings: () => void;
}

export const WelcomeHints: React.FC<WelcomeHintsProps> = ({
  theme,
  isEmptyCanvas,
  welcomeVisible,
  inspectorCollapsed,
  openUIFrames,
  activeOpenUIFrameId,
  onDismissWelcome,
  onBlankCanvas,
  onLoadAllShowcaseFrames,
  onFocusFrame,
  onFitAll,
  onOpenMermaidModal,
  onFocusPrompt,
  onOpenSettings,
}) => {
  // 1. Blank Infinite Canvas State — Excalidraw-style handwritten hints with curved arrows
  if (isEmptyCanvas) {
    return (
      <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
        {/* Top-left hint positioned cleanly outside Properties Inspector so it never hides behind it */}
        <div
          className={`hidden xl:flex items-start gap-1.5 absolute transition-all duration-150 ${
            inspectorCollapsed ? 'top-[54px] left-[98px]' : 'top-[56px] left-[236px]'
          }`}
          style={{ color: theme.chrome.mutedText, opacity: 0.72 }}
        >
          <svg width="46" height="36" viewBox="0 0 52 44" fill="none" className="-mt-1 shrink-0">
            <path
              d="M46 34 C 24 34, 14 22, 8 7"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path
              d="M4 13 L 8 5 L 15 11"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <div className="font-hand text-[14px] leading-snug max-w-[160px] pt-1">
            Presets, export, themes &amp; files live here
          </div>
        </div>

        {/* Top-center arrow pointing to drawing toolbar */}
        <div
          className="hidden lg:flex flex-col items-center absolute top-[62px] left-1/2 -translate-x-1/2"
          style={{ color: theme.chrome.mutedText, opacity: 0.72 }}
        >
          <svg width="32" height="28" viewBox="0 0 36 32" fill="none">
            <path
              d="M18 28 C 19 18, 17 12, 18 4"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path
              d="M12 10 L 18 3 L 24 10"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <div className="font-hand text-[14.5px] whitespace-nowrap">
            Pick any tool to sketch, or open ⋮ for Mermaid &amp; AI tools
          </div>
        </div>

        {/* Center Empty Canvas Quick-Start Card */}
        <div className="absolute inset-0 flex items-center justify-center p-4">
          <div
            className="pointer-events-auto max-w-md w-full rounded-2xl p-6 text-center space-y-4"
            style={{
              backgroundColor: theme.chrome.islandBg,
              color: theme.chrome.text,
              boxShadow: theme.chrome.islandShadow,
            }}
          >
            <div className="space-y-2 flex flex-col items-center">
              <SkritchWordmark size="lg" textColor={theme.chrome.text} />
              <p className="text-[13px]" style={{ color: theme.chrome.mutedText }}>
                Blank infinite canvas — sketch freely with hand-drawn tools, drop a Mermaid diagram, or prompt AI to stream an interactive OpenUI app.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={onLoadAllShowcaseFrames}
                className="h-9 px-3.5 rounded-lg text-[12.5px] font-semibold flex items-center gap-1.5 cursor-pointer transition-all hover:brightness-95"
                style={{
                  backgroundColor: theme.chrome.primaryBg,
                  color: theme.chrome.primaryText,
                  border: `1.5px solid ${theme.chrome.primaryBorder}`,
                }}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Load 4 Showcase Apps</span>
              </button>

              <button
                type="button"
                onClick={onOpenMermaidModal}
                className="h-9 px-3.5 rounded-lg text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: theme.chrome.pillBg,
                  color: theme.chrome.text,
                }}
              >
                <Workflow className="w-3.5 h-3.5" />
                <span>Mermaid Diagram</span>
              </button>

              <button
                type="button"
                onClick={onFocusPrompt}
                className="h-9 px-3.5 rounded-lg text-[12.5px] font-semibold flex items-center gap-1.5 cursor-pointer transition-all hover:brightness-95"
                style={{
                  backgroundColor: theme.chrome.activeBg,
                  color: theme.chrome.activeText,
                  border: `1px solid ${theme.chrome.activeBorder}`,
                }}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Ask AI to Build</span>
              </button>
            </div>

            <div className="pt-1 text-[11.5px]" style={{ color: theme.chrome.mutedText }}>
              Or press <span className="font-mono-code font-semibold">R</span>,{' '}
              <span className="font-mono-code font-semibold">O</span>,{' '}
              <span className="font-mono-code font-semibold">P</span>,{' '}
              <span className="font-mono-code font-semibold">T</span> to draw right on the canvas ·{' '}
              <button
                type="button"
                onClick={onOpenSettings}
                className="underline font-medium cursor-pointer"
                style={{ color: theme.canvas.accent }}
              >
                BYOK API Settings
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. Dismissible Welcome & Quick-Start Card at Top-Center (below Toolbar, above Frame 1)
  if (!welcomeVisible) return null;

  return (
    <div className="fixed top-[62px] left-1/2 -translate-x-1/2 z-20 pointer-events-none w-[620px] max-w-[calc(100vw-2rem)] lg:max-w-[calc(100vw-28rem)] hidden md:flex justify-center">
      <div
        className="pointer-events-auto relative w-full rounded-xl px-5 py-3 flex flex-col items-center text-center gap-2.5"
        style={{
          backgroundColor: theme.chrome.islandBg,
          color: theme.chrome.text,
          boxShadow: theme.chrome.islandShadow,
        }}
      >
        <button
          type="button"
          onClick={onDismissWelcome}
          title="Dismiss welcome bar"
          aria-label="Dismiss welcome bar"
          className="absolute top-2.5 right-2.5 w-6 h-6 rounded-md flex items-center justify-center cursor-pointer hover:opacity-80"
          style={{ backgroundColor: theme.chrome.pillBg, color: theme.chrome.mutedText }}
        >
          <X className="w-3.5 h-3.5" />
        </button>

        <div className="flex items-center justify-center gap-2 px-6">
          <span className="font-hand text-[18px] font-semibold tracking-tight">
            Welcome to
          </span>
          <SkritchWordmark size="sm" textColor={theme.chrome.text} />
        </div>

        {/* Centered Quick-Jump Preset Buttons */}
        <div className="flex items-center justify-center gap-1.5 flex-wrap">
          {openUIFrames.slice(0, 4).map((frame) => {
            const active = frame.id === activeOpenUIFrameId;
            return (
              <button
                key={frame.id}
                type="button"
                onClick={() => onFocusFrame(frame.id)}
                className="h-7 px-2.5 rounded-lg text-[11.5px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: active ? theme.chrome.activeBg : theme.chrome.pillBg,
                  color: active ? theme.chrome.activeText : theme.chrome.text,
                  border: active ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
                }}
              >
                {frame.label || 'OpenUI Frame'}
              </button>
            );
          })}
          {openUIFrames.length > 1 && (
            <button
              type="button"
              onClick={onFitAll}
              className="h-7 px-2.5 rounded-lg text-[11.5px] font-medium cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: 'transparent',
                color: theme.chrome.mutedText,
                border: `1px solid ${theme.chrome.inputBorder}`,
              }}
            >
              Overview (2×2)
            </button>
          )}
        </div>

        {/* Centered Quick Action Buttons */}
        <div className="flex items-center justify-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={onBlankCanvas}
            className="h-7 px-2.5 rounded-lg text-[11.5px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: theme.chrome.pillBg,
              color: theme.chrome.text,
            }}
          >
            <Eraser className="w-3 h-3 opacity-80" />
            <span>Blank Canvas</span>
          </button>
          <button
            type="button"
            onClick={onOpenMermaidModal}
            className="h-7 px-2.5 rounded-lg text-[11.5px] font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: theme.chrome.pillBg,
              color: theme.chrome.text,
            }}
          >
            <Workflow className="w-3 h-3 opacity-80" />
            <span>Mermaid Diagram</span>
          </button>
          <button
            type="button"
            onClick={onFocusPrompt}
            className="h-7 px-2.5 rounded-lg text-[11.5px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-all hover:brightness-95"
            style={{
              backgroundColor: theme.chrome.primaryBg,
              color: theme.chrome.primaryText,
              border: `1.5px solid ${theme.chrome.primaryBorder}`,
            }}
          >
            <Sparkles className="w-3 h-3" />
            <span>Ask AI to Build</span>
          </button>
        </div>
      </div>
    </div>
  );
};
