import React, { useEffect, useMemo, useRef, useState } from 'react';
import rough from 'roughjs';
import { Layers, Plus, Workflow, X } from 'lucide-react';
import { CanvasTheme } from '../themes/themes';
import { StyleConfig } from '../engine/types';
import { MERMAID_TEMPLATES, parseMermaid } from '../engine/mermaid';
import { RoughCanvasRenderer } from '../engine/renderer';

interface MermaidModalProps {
  open: boolean;
  theme: CanvasTheme;
  styleConfig: StyleConfig;
  initialCode?: string;
  onInsertShapes: (mermaidCode: string) => void;
  onInsertAsOpenUIFrame: (mermaidCode: string) => void;
  onClose: () => void;
}

export const MermaidModal: React.FC<MermaidModalProps> = ({
  open,
  theme,
  styleConfig,
  initialCode,
  onInsertShapes,
  onInsertAsOpenUIFrame,
  onClose,
}) => {
  const [code, setCode] = useState(initialCode || MERMAID_TEMPLATES[0].code);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<RoughCanvasRenderer>(new RoughCanvasRenderer());

  useEffect(() => {
    if (open && initialCode) {
      setCode(initialCode);
    }
  }, [open, initialCode]);

  const parsedScene = useMemo(() => parseMermaid(code), [code]);

  // Live rough.js preview render
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const width = Math.max(320, parent.clientWidth);
    const height = Math.max(300, parent.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = theme.canvas.background;
    ctx.fillRect(0, 0, width, height);

    // Subtle preview dots
    ctx.fillStyle = theme.canvas.gridDot;
    const step = 20;
    for (let x = 10; x < width; x += step) {
      for (let y = 10; y < height; y += step) {
        ctx.fillRect(x, y, 1, 1);
      }
    }

    if (parsedScene.nodes.length === 0) return;

    const pad = 24;
    const scale = Math.min(
      1,
      (width - pad * 2) / Math.max(1, parsedScene.width),
      (height - pad * 2) / Math.max(1, parsedScene.height)
    );
    const offsetX = (width - parsedScene.width * scale) / 2;
    const offsetY = (height - parsedScene.height * scale) / 2;

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    const rc = rough.canvas(canvas);
    const gen = rough.generator();
    rendererRef.current.clearCache();
    rendererRef.current.drawMermaidSceneDirect(
      ctx,
      rc,
      gen,
      parsedScene,
      'mermaid-preview',
      styleConfig,
      theme,
      styleConfig.seed
    );
    ctx.restore();
  }, [open, parsedScene, styleConfig, theme]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-4xl rounded-2xl p-5 flex flex-col max-h-[88vh]"
        style={{
          backgroundColor: theme.chrome.islandBg,
          color: theme.chrome.text,
          boxShadow: theme.chrome.islandShadow,
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-3.5 shrink-0">
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center"
              style={{
                backgroundColor: theme.chrome.activeBg,
                color: theme.chrome.activeText,
                border: `1px solid ${theme.chrome.activeBorder}`,
              }}
            >
              <Workflow className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold">Mermaid to Sketch</h2>
              <p className="text-[12px]" style={{ color: theme.chrome.mutedText }}>
                Flowcharts (`TD`/`LR`) & Sequence Diagrams compiled client-side into editable Rough.js shapes.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Mermaid modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: theme.chrome.pillBg, color: theme.chrome.text }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Template Selector */}
        <div className="flex flex-wrap items-center gap-1.5 mb-3 shrink-0">
          <span className="text-[11.5px] font-medium mr-1" style={{ color: theme.chrome.mutedText }}>
            Templates:
          </span>
          {MERMAID_TEMPLATES.map((tpl) => {
            const active = code.trim() === tpl.code.trim();
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setCode(tpl.code)}
                className="px-2.5 py-1 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? theme.chrome.activeBg : theme.chrome.pillBg,
                  color: active ? theme.chrome.activeText : theme.chrome.text,
                  border: active ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
                }}
              >
                {tpl.name}
              </button>
            );
          })}
        </div>

        {/* Split Editor + Live Canvas Preview */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 flex-1 min-h-[340px] overflow-hidden">
          <div className="flex flex-col min-h-0">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11.5px] font-medium" style={{ color: theme.chrome.mutedText }}>
                Mermaid Syntax
              </span>
              <span className="text-[11px] font-mono-code" style={{ color: theme.chrome.mutedText }}>
                {parsedScene.nodes.length} nodes · {parsedScene.edges.length} edges
              </span>
            </div>
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              className="flex-1 w-full p-3 rounded-xl font-mono-code text-[12.5px] leading-relaxed resize-none outline-none sketch-scroll select-text"
              style={{
                backgroundColor: theme.chrome.inputBg,
                border: `1px solid ${theme.chrome.inputBorder}`,
                color: theme.chrome.text,
              }}
              placeholder="flowchart TD&#10;  A[Start] --> B{Decision}&#10;  B -->|Yes| C[Done]"
            />
          </div>

          <div className="flex flex-col min-h-0">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11.5px] font-medium" style={{ color: theme.chrome.mutedText }}>
                Live Rough.js Preview
              </span>
              <span className="text-[11px] font-mono-code" style={{ color: theme.chrome.mutedText }}>
                {parsedScene.kind === 'sequence' ? 'Sequence' : `Flowchart ${parsedScene.direction}`}
              </span>
            </div>
            <div
              className="flex-1 rounded-xl overflow-hidden relative min-h-[300px]"
              style={{
                border: `1px solid ${theme.chrome.inputBorder}`,
                backgroundColor: theme.canvas.background,
              }}
            >
              <canvas ref={canvasRef} className="block w-full h-full" />
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="pt-4 mt-3 border-t flex flex-wrap items-center justify-between gap-2 shrink-0" style={{ borderColor: theme.chrome.divider }}>
          <span className="text-[11.5px]" style={{ color: theme.chrome.mutedText }}>
            Tip: &ldquo;Insert onto Canvas&rdquo; creates editable shapes & bound arrows you can drag, recolor, or delete.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!code.trim()) return;
                onInsertAsOpenUIFrame(code.trim());
                onClose();
              }}
              className="h-9 px-3.5 rounded-lg text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: theme.chrome.pillBg,
                color: theme.chrome.text,
              }}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Insert as OpenUI Frame</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!code.trim()) return;
                onInsertShapes(code.trim());
                onClose();
              }}
              className="h-9 px-4 rounded-lg text-[12.5px] font-semibold flex items-center gap-1.5 cursor-pointer transition-all hover:brightness-95"
              style={{
                backgroundColor: theme.chrome.primaryBg,
                color: theme.chrome.primaryText,
                border: `1.5px solid ${theme.chrome.primaryBorder}`,
              }}
            >
              <Plus className="w-4 h-4" />
              <span>Insert onto Canvas</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
