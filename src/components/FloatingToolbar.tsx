import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Circle,
  Diamond,
  Eraser,
  Frame,
  Hand,
  Image as ImageIcon,
  Lasso,
  Lock,
  Minus,
  MoreVertical,
  MousePointer2,
  PaintBucket,
  Pencil,
  Shapes,
  Sparkles,
  Square,
  StickyNote,
  Type,
  Unlock,
  Wand2,
  Workflow,
} from 'lucide-react';
import { CanvasTheme } from '../themes/themes';
import { ToolMode } from '../engine/types';

interface FloatingToolbarProps {
  theme: CanvasTheme;
  tool: ToolMode;
  toolLocked: boolean;
  showHint: boolean;
  onSelectTool: (tool: ToolMode) => void;
  onToggleLock: () => void;
  onInsertImage: () => void;
  onOpenMermaidModal: () => void;
  onOpenTextToDiagram: () => void;
  onWireframeToOpenUI: () => void;
}

interface PrimaryToolDef {
  id: ToolMode;
  label: string;
  shortcut: string;
  icon: React.ReactNode;
}

const EXTRA_TOOLS: Set<ToolMode> = new Set([
  'frame',
  'draw2shape',
  'laser',
  'bucket',
  'lasso',
]);

export const FloatingToolbar: React.FC<FloatingToolbarProps> = ({
  theme,
  tool,
  toolLocked,
  showHint,
  onSelectTool,
  onToggleLock,
  onInsertImage,
  onOpenMermaidModal,
  onOpenTextToDiagram,
  onWireframeToOpenUI,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [moreOpen]);

  const tools: PrimaryToolDef[] = [
    {
      id: 'pan',
      label: 'Hand — pan canvas (H or Space)',
      shortcut: 'H',
      icon: <Hand className="w-[15px] h-[15px]" strokeWidth={1.85} />,
    },
    {
      id: 'select',
      label: 'Select & Interact with OpenUI controls (V)',
      shortcut: 'V',
      icon: <MousePointer2 className="w-[15px] h-[15px]" strokeWidth={1.85} />,
    },
    {
      id: 'rectangle',
      label: 'Rectangle (R)',
      shortcut: 'R',
      icon: <Square className="w-[15px] h-[15px]" strokeWidth={1.85} />,
    },
    {
      id: 'diamond',
      label: 'Diamond (D)',
      shortcut: 'D',
      icon: <Diamond className="w-[15px] h-[15px]" strokeWidth={1.85} />,
    },
    {
      id: 'ellipse',
      label: 'Ellipse (O)',
      shortcut: 'O',
      icon: <Circle className="w-[15px] h-[15px]" strokeWidth={1.85} />,
    },
    {
      id: 'arrow',
      label: 'Arrow (A)',
      shortcut: 'A',
      icon: <ArrowRight className="w-[15px] h-[15px]" strokeWidth={1.85} />,
    },
    {
      id: 'line',
      label: 'Line (L)',
      shortcut: 'L',
      icon: <Minus className="w-[15px] h-[15px]" strokeWidth={1.9} />,
    },
    {
      id: 'pen',
      label: 'Freedraw / Pen (P)',
      shortcut: 'P',
      icon: <Pencil className="w-[15px] h-[15px]" strokeWidth={1.85} />,
    },
    {
      id: 'text',
      label: 'Text — click canvas to type Excalifont (T)',
      shortcut: 'T',
      icon: <Type className="w-[15px] h-[15px]" strokeWidth={1.85} />,
    },
    {
      id: 'sticky',
      label: 'Sticky Note / Card (N)',
      shortcut: 'N',
      icon: <StickyNote className="w-[15px] h-[15px]" strokeWidth={1.85} />,
    },
    {
      id: 'eraser',
      label: 'Eraser — click or swipe to remove shapes (E)',
      shortcut: 'E',
      icon: <Eraser className="w-[15px] h-[15px]" strokeWidth={1.85} />,
    },
  ];

  const isExtraToolActive = EXTRA_TOOLS.has(tool);

  return (
    <div className="relative flex flex-col items-center gap-1.5 pointer-events-none min-w-0 max-w-full">
      <div
        className="pointer-events-auto flex items-center gap-0.5 px-1 sm:px-1.5 py-1 rounded-xl max-w-full"
        style={{
          backgroundColor: theme.chrome.islandBg,
          boxShadow: theme.chrome.islandShadow,
        }}
      >
        {/* Scrollable inner tool strip on tiny viewports; keeps More Tools dropdown unclipped */}
        <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar min-w-0">
          {/* Lock Active Tool */}
          <button
            type="button"
            onClick={onToggleLock}
            title={toolLocked ? 'Unlock tool (return to Select after drawing)' : 'Keep selected tool active after drawing'}
            aria-label="Keep selected tool active"
            aria-pressed={toolLocked}
            className="w-7 h-7 lg:w-8 lg:h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0"
            style={{
              backgroundColor: toolLocked ? theme.chrome.activeBg : 'transparent',
              color: toolLocked ? theme.chrome.activeText : theme.chrome.mutedText,
              border: toolLocked ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
            }}
          >
            {toolLocked ? (
              <Lock className="w-[14px] h-[14px]" strokeWidth={1.9} />
            ) : (
              <Unlock className="w-[14px] h-[14px]" strokeWidth={1.85} />
            )}
          </button>

          <div
            className="w-px h-5 mx-0.5 lg:mx-1 shrink-0"
            style={{ backgroundColor: theme.chrome.divider }}
          />

          {/* Core Excalidraw Drawing Tools */}
          {tools.map((t) => {
            const active = tool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTool(t.id)}
                title={t.label}
                aria-label={t.label}
                aria-pressed={active}
                className="relative w-7 h-7 lg:w-8 lg:h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer shrink-0 hover:opacity-90"
                style={{
                  backgroundColor: active ? theme.chrome.activeBg : 'transparent',
                  color: active ? theme.chrome.activeText : theme.chrome.text,
                  border: active ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
                }}
              >
                {t.icon}
                <span
                  className="absolute bottom-[1px] right-[2px] lg:right-[3px] text-[8px] lg:text-[8.5px] font-medium leading-none pointer-events-none select-none"
                  style={{
                    color: active ? theme.chrome.activeText : theme.chrome.mutedText,
                    opacity: active ? 0.95 : 0.72,
                  }}
                >
                  {t.shortcut}
                </span>
              </button>
            );
          })}
        </div>

        <div
          className="w-px h-5 mx-0.5 lg:mx-1 shrink-0"
          style={{ backgroundColor: theme.chrome.divider }}
        />

        {/* More Tools Dropdown (kept outside overflow-x-auto so menu never clips) */}
        <div ref={moreRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            title="More tools & AI generators"
            aria-label="More tools"
            aria-expanded={moreOpen}
            className="w-7 h-7 lg:w-8 lg:h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
            style={{
              backgroundColor:
                moreOpen || isExtraToolActive ? theme.chrome.activeBg : 'transparent',
              color:
                moreOpen || isExtraToolActive ? theme.chrome.activeText : theme.chrome.text,
              border:
                moreOpen || isExtraToolActive
                  ? `1px solid ${theme.chrome.activeBorder}`
                  : '1px solid transparent',
            }}
          >
            <MoreVertical className="w-[15px] h-[15px]" strokeWidth={1.9} />
          </button>

          {moreOpen && (
            <div
              className="absolute right-0 mt-2.5 w-60 rounded-xl py-1.5 px-1.5 text-[13px] z-40"
              style={{
                backgroundColor: theme.chrome.islandBg,
                color: theme.chrome.text,
                boxShadow: theme.chrome.islandShadow,
              }}
            >
              {/* Insert Image */}
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onInsertImage();
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer hover:opacity-85"
              >
                <span className="flex items-center gap-2.5">
                  <ImageIcon className="w-4 h-4 opacity-80" strokeWidth={1.8} />
                  <span>Insert image</span>
                </span>
                <span
                  className="text-[11px] font-mono-code"
                  style={{ color: theme.chrome.mutedText }}
                >
                  9
                </span>
              </button>

              {/* Frame Tool */}
              <button
                type="button"
                onClick={() => {
                  onSelectTool('frame');
                  setMoreOpen(false);
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer"
                style={{
                  backgroundColor: tool === 'frame' ? theme.chrome.activeBg : 'transparent',
                  color: tool === 'frame' ? theme.chrome.activeText : theme.chrome.text,
                  border: tool === 'frame' ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
                }}
              >
                <span className="flex items-center gap-2.5">
                  <Frame className="w-4 h-4 opacity-80" strokeWidth={1.8} />
                  <span>Frame tool</span>
                </span>
                <span
                  className="text-[11px] font-mono-code"
                  style={{ color: theme.chrome.mutedText }}
                >
                  F
                </span>
              </button>

              {/* Draw to Shape */}
              <button
                type="button"
                onClick={() => {
                  onSelectTool('draw2shape');
                  setMoreOpen(false);
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer"
                style={{
                  backgroundColor: tool === 'draw2shape' ? theme.chrome.activeBg : 'transparent',
                  color: tool === 'draw2shape' ? theme.chrome.activeText : theme.chrome.text,
                  border: tool === 'draw2shape' ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
                }}
              >
                <span className="flex items-center gap-2.5">
                  <Shapes className="w-4 h-4 opacity-80" strokeWidth={1.8} />
                  <span>Draw to shape</span>
                </span>
                <span
                  className="text-[11px] font-mono-code"
                  style={{ color: theme.chrome.mutedText }}
                >
                  Shift+X
                </span>
              </button>

              {/* Laser Pointer */}
              <button
                type="button"
                onClick={() => {
                  onSelectTool('laser');
                  setMoreOpen(false);
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer"
                style={{
                  backgroundColor: tool === 'laser' ? theme.chrome.activeBg : 'transparent',
                  color: tool === 'laser' ? theme.chrome.activeText : theme.chrome.text,
                  border: tool === 'laser' ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
                }}
              >
                <span className="flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 opacity-80" strokeWidth={1.8} />
                  <span>Laser pointer</span>
                </span>
                <span
                  className="text-[11px] font-mono-code"
                  style={{ color: theme.chrome.mutedText }}
                >
                  K
                </span>
              </button>

              {/* Bucket Fill */}
              <button
                type="button"
                onClick={() => {
                  onSelectTool('bucket');
                  setMoreOpen(false);
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer"
                style={{
                  backgroundColor: tool === 'bucket' ? theme.chrome.activeBg : 'transparent',
                  color: tool === 'bucket' ? theme.chrome.activeText : theme.chrome.text,
                  border: tool === 'bucket' ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
                }}
              >
                <span className="flex items-center gap-2.5">
                  <PaintBucket className="w-4 h-4 opacity-80" strokeWidth={1.8} />
                  <span>Bucket fill</span>
                </span>
                <span
                  className="text-[11px] font-mono-code"
                  style={{ color: theme.chrome.mutedText }}
                >
                  B
                </span>
              </button>

              {/* Lasso Selection */}
              <button
                type="button"
                onClick={() => {
                  onSelectTool('lasso');
                  setMoreOpen(false);
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer"
                style={{
                  backgroundColor: tool === 'lasso' ? theme.chrome.activeBg : 'transparent',
                  color: tool === 'lasso' ? theme.chrome.activeText : theme.chrome.text,
                  border: tool === 'lasso' ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
                }}
              >
                <span className="flex items-center gap-2.5">
                  <Lasso className="w-4 h-4 opacity-80" strokeWidth={1.8} />
                  <span>Lasso selection</span>
                </span>
              </button>

              <div
                className="my-1.5 h-px"
                style={{ backgroundColor: theme.chrome.divider }}
              />

              {/* Generate Section */}
              <div
                className="px-2.5 pt-1 pb-1 text-[11px] font-semibold tracking-wide"
                style={{ color: theme.chrome.mutedText }}
              >
                Generate
              </div>

              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenTextToDiagram();
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer hover:opacity-85"
              >
                <span className="flex items-center gap-2.5">
                  <Workflow className="w-4 h-4 opacity-80" strokeWidth={1.8} />
                  <span>Text to diagram</span>
                </span>
                <span
                  className="px-1.5 py-0.5 rounded text-[10px] font-bold leading-none"
                  style={{
                    backgroundColor: theme.chrome.primaryBg,
                    color: theme.chrome.primaryText,
                    border: `1px solid ${theme.chrome.primaryBorder}`,
                  }}
                >
                  AI
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenMermaidModal();
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer hover:opacity-85"
              >
                <span className="flex items-center gap-2.5">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 16 16"
                    fill="none"
                    className="opacity-85 shrink-0"
                  >
                    <path
                      d="M2.5 3.5L8 12.5L13.5 3.5"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M5.5 3.5L8 7.6L10.5 3.5"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>Mermaid to Sketch</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onWireframeToOpenUI();
                }}
                className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer hover:opacity-85"
              >
                <span className="flex items-center gap-2.5">
                  <Wand2 className="w-4 h-4 opacity-80" strokeWidth={1.8} />
                  <span>Wireframe to OpenUI</span>
                </span>
                <span
                  className="px-1.5 py-0.5 rounded text-[10px] font-bold leading-none"
                  style={{
                    backgroundColor: theme.chrome.primaryBg,
                    color: theme.chrome.primaryText,
                    border: `1px solid ${theme.chrome.primaryBorder}`,
                  }}
                >
                  AI
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Subtle Excalidraw Canvas Navigation Hint */}
      {showHint && (
        <div
          className="hidden lg:flex items-center gap-1.5 text-[11.5px] select-none transition-opacity"
          style={{ color: theme.chrome.mutedText }}
        >
          <span>To move canvas, hold</span>
          <kbd
            className="px-1.5 py-0.5 rounded text-[10.5px] font-medium"
            style={{
              backgroundColor: theme.chrome.kbdBg,
              border: `1px solid ${theme.chrome.kbdBorder}`,
              color: theme.chrome.text,
            }}
          >
            Space
          </kbd>
          <span>while dragging, or use Hand</span>
          <kbd
            className="px-1.5 py-0.5 rounded text-[10.5px] font-medium"
            style={{
              backgroundColor: theme.chrome.kbdBg,
              border: `1px solid ${theme.chrome.kbdBorder}`,
              color: theme.chrome.text,
            }}
          >
            H
          </kbd>
        </div>
      )}
    </div>
  );
};
