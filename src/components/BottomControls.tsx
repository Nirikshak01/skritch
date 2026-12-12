import React from 'react';
import {
  HelpCircle,
  KeyRound,
  Maximize2,
  Minus,
  Plus,
  Redo2,
  RotateCcw,
  Undo2,
} from 'lucide-react';
import { CanvasTheme } from '../themes/themes';
import { CanvasElement, TelemetryStats } from '../engine/types';

interface BottomControlsProps {
  theme: CanvasTheme;
  zoom: number;
  canUndo: boolean;
  canRedo: boolean;
  apiConfigured: boolean;
  telemetry: TelemetryStats;
  fps: number;
  openUIFrames: CanvasElement[];
  activeOpenUIFrameId: string | null;
  centerSlot?: React.ReactNode;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onFitToContent: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onReplaySketch: () => void;
  onFocusFrame: (frameId: string) => void;
  onOpenShortcuts: () => void;
  onOpenSettings: () => void;
}

export const BottomControls: React.FC<BottomControlsProps> = ({
  theme,
  zoom,
  canUndo,
  canRedo,
  apiConfigured,
  telemetry,
  fps,
  openUIFrames,
  activeOpenUIFrameId,
  centerSlot,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onFitToContent,
  onUndo,
  onRedo,
  onReplaySketch,
  onFocusFrame,
  onOpenShortcuts,
  onOpenSettings,
}) => {
  return (
    <div className="fixed bottom-3 inset-x-3 z-20 flex items-end justify-between gap-2 pointer-events-none">
      {/* Bottom-Left: Zoom + Undo/Redo + Compact Frame Switcher */}
      <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
        <div
          className="h-9 rounded-lg flex items-center overflow-hidden"
          style={{
            backgroundColor: theme.chrome.islandBg,
            color: theme.chrome.text,
            boxShadow: theme.chrome.islandShadow,
          }}
        >
          <button
            type="button"
            onClick={onZoomOut}
            title="Zoom out"
            aria-label="Zoom out"
            className="w-7 sm:w-8 h-full flex items-center justify-center transition-colors cursor-pointer hover:opacity-75"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onResetZoom}
            title="Reset zoom to 100%"
            className="px-1.5 sm:px-2 h-full text-[11.5px] sm:text-[12px] font-mono-code font-medium cursor-pointer hover:opacity-75 min-w-[42px] sm:min-w-[46px] text-center"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={onZoomIn}
            title="Zoom in"
            aria-label="Zoom in"
            className="w-7 sm:w-8 h-full flex items-center justify-center transition-colors cursor-pointer hover:opacity-75"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4" style={{ backgroundColor: theme.chrome.divider }} />
          <button
            type="button"
            onClick={onFitToContent}
            title="Zoom to fit all frames & shapes (Shift+1)"
            aria-label="Zoom to fit all"
            className="w-7 sm:w-8 h-full flex items-center justify-center transition-colors cursor-pointer hover:opacity-75"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div
          className="hidden md:flex h-9 rounded-lg items-center overflow-hidden"
          style={{
            backgroundColor: theme.chrome.islandBg,
            color: theme.chrome.text,
            boxShadow: theme.chrome.islandShadow,
          }}
        >
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="w-8 h-full flex items-center justify-center transition-opacity cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
            className="w-8 h-full flex items-center justify-center transition-opacity cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4" style={{ backgroundColor: theme.chrome.divider }} />
          <button
            type="button"
            onClick={onReplaySketch}
            title="Replay rough ink animation"
            aria-label="Replay sketch animation"
            className="w-8 h-full flex items-center justify-center transition-opacity cursor-pointer hover:opacity-75"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Compact OpenUI Frame Switcher Pill */}
        {openUIFrames.length > 0 && (
          <div
            className="hidden 2xl:flex h-9 rounded-lg items-center px-1 gap-0.5"
            style={{
              backgroundColor: theme.chrome.islandBg,
              color: theme.chrome.text,
              boxShadow: theme.chrome.islandShadow,
            }}
          >
            {openUIFrames.slice(0, 5).map((frame, idx) => {
              const active = frame.id === activeOpenUIFrameId;
              return (
                <button
                  key={frame.id}
                  type="button"
                  onClick={() => onFocusFrame(frame.id)}
                  title={`Jump to ${frame.label || `Frame ${idx + 1}`}`}
                  className="h-7 px-2 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: active ? theme.chrome.activeBg : 'transparent',
                    color: active ? theme.chrome.activeText : theme.chrome.mutedText,
                    border: active ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
                  }}
                >
                  {frame.label || `App ${idx + 1}`}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom-Center: Prompt Dock (fluidly shares space, zero overlap) */}
      <div className="flex-1 flex justify-center min-w-0 px-1 pointer-events-none">
        {centerSlot}
      </div>

      {/* Bottom-Right: Compact Stats + BYOK API Settings & Shortcuts */}
      <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
        <div
          className="hidden xl:flex items-center gap-1.5 h-9 px-2.5 rounded-lg text-[11px] font-mono-code whitespace-nowrap"
          style={{
            backgroundColor: theme.chrome.islandBg,
            color: theme.chrome.mutedText,
            boxShadow: theme.chrome.islandShadow,
          }}
          title="Canvas AST node count, token savings vs JSON AST, and active render FPS"
        >
          <span style={{ color: theme.chrome.text }}>{telemetry.componentCount}</span>
          <span>nodes</span>
          <span aria-hidden="true">·</span>
          <span className="font-semibold" style={{ color: theme.canvas.accent }}>
            ~{telemetry.tokensSavedPct}%
          </span>
          <span>saved</span>
          <span aria-hidden="true">·</span>
          <span>{fps} fps</span>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          title={
            apiConfigured
              ? 'BYOK API configured — click to edit provider or fetch models'
              : 'Configure BYOK API key for live AI generation'
          }
          className="h-9 px-2.5 rounded-lg flex items-center gap-1.5 text-[12px] font-semibold transition-colors cursor-pointer"
          style={{
            backgroundColor: apiConfigured ? theme.chrome.activeBg : theme.chrome.islandBg,
            color: apiConfigured ? theme.chrome.activeText : theme.chrome.mutedText,
            border: apiConfigured ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
            boxShadow: theme.chrome.islandShadow,
          }}
        >
          <KeyRound className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">API</span>
        </button>

        <button
          type="button"
          onClick={onOpenShortcuts}
          title="Keyboard shortcuts & OpenUI reference (?)"
          aria-label="Keyboard shortcuts"
          className="w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
          style={{
            backgroundColor: theme.chrome.islandBg,
            color: theme.chrome.text,
            boxShadow: theme.chrome.islandShadow,
          }}
        >
          <HelpCircle className="w-4 h-4" strokeWidth={1.9} />
        </button>
      </div>
    </div>
  );
};
