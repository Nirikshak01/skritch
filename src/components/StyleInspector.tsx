import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  ChevronLeft,
  ChevronRight,
  Copy,
  Shuffle,
  Trash2,
} from 'lucide-react';
import { CanvasTheme, THEME_LIST, ThemeId } from '../themes/themes';
import {
  CanvasElement,
  CanvasFontFamily,
  EdgeStyle,
  FillStyle,
  StrokeStyle,
  StyleConfig,
} from '../engine/types';

export type LayerAction = 'back' | 'backward' | 'forward' | 'front';

interface StyleInspectorProps {
  theme: CanvasTheme;
  themeId: ThemeId;
  styleConfig: StyleConfig;
  selectedElements: CanvasElement[];
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onChangeStyle: (patch: Partial<StyleConfig>) => void;
  onChangeTheme: (id: ThemeId) => void;
  onLayerAction: (action: LayerAction) => void;
  onDuplicateSelected: () => void;
  onDeleteSelected: () => void;
  onRandomizeSeed: () => void;
}

const STROKE_QUICK = ['#1e1e1e', '#e03131', '#2f9e44', '#1971c2', '#f08c00'];
const BG_QUICK = ['transparent', '#ffc9c9', '#b2f2bb', '#a5d8ff', '#ffec99'];

const COLOR_PALETTE_GRID = [
  'transparent',
  '#ffffff',
  '#ced4da',
  '#1e1e1e',
  '#846358',
  '#66d9e8',
  '#74c0fc',
  '#ffe599',
  '#e5a92e',
  '#fcc2d7',
  '#b2f2bb',
  '#d8f5a2',
  '#ffec99',
  '#ffd8a8',
  '#ffc9c9',
];

const SHADE_ROWS: Record<string, string[]> = {
  '#1e1e1e': ['#f8f9fa', '#ced4da', '#868e96', '#343a40', '#1e1e1e'],
  '#ffffff': ['#ffffff', '#f1f3f5', '#dee2e6', '#adb5bd', '#495057'],
  '#ced4da': ['#f1f3f5', '#dee2e6', '#ced4da', '#868e96', '#495057'],
  '#846358': ['#eaddd7', '#d2bab0', '#a18072', '#846358', '#43302b'],
  '#66d9e8': ['#e3fafc', '#99e9f2', '#66d9e8', '#22b8cf', '#0c8599'],
  '#74c0fc': ['#e7f5ff', '#a5d8ff', '#74c0fc', '#339af0', '#1971c2'],
  '#1971c2': ['#e7f5ff', '#a5d8ff', '#4dabf7', '#1971c2', '#1864ab'],
  '#ffe599': ['#fff9db', '#fff4d2', '#ffe599', '#f7d774', '#e5a92e'],
  '#e5a92e': ['#fff9db', '#ffe599', '#f7d774', '#e5a92e', '#b88212'],
  '#fcc2d7': ['#fff0f6', '#fcc2d7', '#f783ac', '#e64980', '#a61e4d'],
  '#b2f2bb': ['#ebfbee', '#b2f2bb', '#69db7c', '#2f9e44', '#2b8a3e'],
  '#2f9e44': ['#ebfbee', '#b2f2bb', '#51cf66', '#2f9e44', '#2b8a3e'],
  '#d8f5a2': ['#f4fce3', '#d8f5a2', '#a9e34b', '#74b816', '#5c940d'],
  '#ffec99': ['#fff9db', '#ffec99', '#ffd43b', '#fab005', '#e67700'],
  '#ffd8a8': ['#fff4e6', '#ffd8a8', '#ffa94d', '#f08c00', '#d9480f'],
  '#f08c00': ['#fff4e6', '#ffd8a8', '#ffa94d', '#f08c00', '#d9480f'],
  '#ffc9c9': ['#fff5f5', '#ffc9c9', '#ff8787', '#fa5252', '#e03131'],
  '#e03131': ['#fff5f5', '#ffc9c9', '#ff6b6b', '#e03131', '#c92a2a'],
  '#a5d8ff': ['#e7f5ff', '#a5d8ff', '#74c0fc', '#339af0', '#1971c2'],
};

function getShadesForColor(hex: string): string[] {
  const key = hex.toLowerCase();
  if (SHADE_ROWS[key]) return SHADE_ROWS[key];
  return ['#fff9db', '#fff4d2', '#ffe599', '#f7d774', '#e5a92e'];
}

const CHECKER_STYLE: React.CSSProperties = {
  backgroundImage:
    'linear-gradient(45deg, #d4d4dc 25%, transparent 25%), linear-gradient(-45deg, #d4d4dc 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #d4d4dc 75%), linear-gradient(-45deg, transparent 75%, #d4d4dc 75%)',
  backgroundSize: '8px 8px',
  backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0',
  backgroundColor: '#ffffff',
};

export const StyleInspector: React.FC<StyleInspectorProps> = ({
  theme,
  themeId,
  styleConfig,
  selectedElements,
  collapsed,
  onToggleCollapsed,
  onChangeStyle,
  onChangeTheme,
  onLayerAction,
  onDuplicateSelected,
  onDeleteSelected,
  onRandomizeSeed,
}) => {
  const [openPicker, setOpenPicker] = useState<'stroke' | 'background' | null>(null);
  const [hexDraft, setHexDraft] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);

  const primarySelected = selectedElements.length > 0 ? selectedElements[0] : null;
  const hasSelection = selectedElements.length > 0;

  // Displayed values reflect first selected element or global defaults
  const activeStroke = primarySelected?.strokeColor ?? styleConfig.strokeColor;
  const activeBg = primarySelected?.backgroundColor ?? styleConfig.backgroundColor;
  const activeFill = primarySelected?.fillStyle ?? styleConfig.fillStyle;
  const activeWidth = primarySelected?.strokeWidth ?? styleConfig.strokeWidth;
  const activeStrokeStyle = primarySelected?.strokeStyle ?? styleConfig.strokeStyle;
  const activeRoughness = primarySelected?.roughness ?? styleConfig.roughness;
  const activeEdge = primarySelected?.edgeStyle ?? styleConfig.edgeStyle;
  const activeOpacity = primarySelected?.opacity ?? styleConfig.opacity;
  const activeFont = primarySelected?.fontFamily ?? styleConfig.fontFamily;

  useEffect(() => {
    if (openPicker === 'stroke') {
      setHexDraft(activeStroke === 'transparent' ? '' : activeStroke.replace(/^#/, ''));
    } else if (openPicker === 'background') {
      setHexDraft(activeBg === 'transparent' ? '' : activeBg.replace(/^#/, ''));
    }
  }, [openPicker, activeStroke, activeBg]);

  useEffect(() => {
    if (!openPicker) return;
    const onOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpenPicker(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPicker(null);
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [openPicker]);

  const applyColor = (target: 'stroke' | 'background', color: string) => {
    if (target === 'stroke') {
      onChangeStyle({ strokeColor: color === 'transparent' ? theme.canvas.ink : color });
    } else {
      onChangeStyle({ backgroundColor: color });
    }
  };

  const handleHexChange = (val: string) => {
    const clean = val.replace(/[^0-9a-fA-F]/g, '').slice(0, 6);
    setHexDraft(clean);
    if (clean.length === 6 && openPicker) {
      applyColor(openPicker, `#${clean}`);
    }
  };

  const activePickerColor = openPicker === 'stroke' ? activeStroke : activeBg;
  const shades = getShadesForColor(activePickerColor);

  const sloppinessPresets = [
    {
      label: 'Architect',
      value: 0.4,
      svg: (
        <svg width="20" height="14" viewBox="0 0 20 14" fill="none">
          <path d="M2 7H18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      ),
    },
    {
      label: 'Artist',
      value: 1.5,
      svg: (
        <svg width="20" height="14" viewBox="0 0 20 14" fill="none">
          <path
            d="M2 8.5C5 5.2 9 5.2 12 7.5C14.5 9.2 16.5 7.5 18 6"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      ),
    },
    {
      label: 'Cartoonist',
      value: 2.6,
      svg: (
        <svg width="20" height="14" viewBox="0 0 20 14" fill="none">
          <path
            d="M2 9.5C4.5 3.5 7 3.5 9.5 8.5C12 13 15 3 18 7.5"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      ),
    },
  ];

  const fillOptions: { id: FillStyle; label: string; icon: React.ReactNode }[] = [
    {
      id: 'hachure',
      label: 'Hachure',
      icon: (
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
          <rect x="2" y="2" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.4" />
          <path d="M4 11.5L11.5 4M7.5 12L12 7.5M4 8L8 4" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      ),
    },
    {
      id: 'cross-hatch',
      label: 'Cross-hatch',
      icon: (
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
          <rect x="2" y="2" width="12" height="12" rx="2" stroke="currentColor" strokeWidth="1.4" />
          <path d="M4 12L12 4M4 4L12 12" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      ),
    },
    {
      id: 'solid',
      label: 'Solid',
      icon: (
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
          <rect x="2.5" y="2.5" width="11" height="11" rx="2" fill="currentColor" />
        </svg>
      ),
    },
  ];

  const widthOptions = [
    { val: 1, label: 'Thin', barH: 1.5 },
    { val: 2, label: 'Bold', barH: 2.8 },
    { val: 4, label: 'Extra bold', barH: 4.5 },
  ];

  const strokeStyleOptions: { id: StrokeStyle; label: string; dash: string }[] = [
    { id: 'solid', label: 'Solid', dash: '' },
    { id: 'dashed', label: 'Dashed', dash: '4 3' },
    { id: 'dotted', label: 'Dotted', dash: '1.5 2.5' },
  ];

  const edgeOptions: { id: EdgeStyle; label: string; icon: React.ReactNode }[] = [
    {
      id: 'sharp',
      label: 'Sharp',
      icon: (
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
          <path d="M3 13V3H13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
        </svg>
      ),
    },
    {
      id: 'round',
      label: 'Round',
      icon: (
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none">
          <path d="M3 13V7C3 4.8 4.8 3 7 3H13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      ),
    },
  ];

  const fontOptions: { id: CanvasFontFamily; label: string; sample: string; cls: string }[] = [
    { id: 'hand', label: 'Hand-drawn (Excalifont)', sample: 'Aa', cls: 'font-hand text-[14px]' },
    { id: 'normal', label: 'Normal (Inter)', sample: 'Aa', cls: 'font-sans text-[13px]' },
    { id: 'code', label: 'Code (JetBrains Mono)', sample: '</>', cls: 'font-mono-code text-[11.5px]' },
  ];

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={onToggleCollapsed}
        title="Expand Properties Inspector"
        aria-label="Expand Properties Inspector"
        className="fixed top-[60px] left-3 z-20 h-9 px-2.5 rounded-lg flex items-center gap-1.5 text-[12px] font-medium cursor-pointer"
        style={{
          backgroundColor: theme.chrome.islandBg,
          color: theme.chrome.text,
          boxShadow: theme.chrome.islandShadow,
        }}
      >
        <span
          className="w-3 h-3 rounded-full"
          style={{ backgroundColor: activeStroke }}
        />
        <span>Style</span>
        <ChevronRight className="w-3.5 h-3.5 opacity-70" />
      </button>
    );
  }

  return (
    <div ref={panelRef} className="fixed top-[60px] left-3 z-20">
      <aside
        aria-label="Excalidraw properties inspector"
        className="w-[210px] max-h-[calc(100vh-8.25rem)] overflow-y-auto sketch-scroll rounded-xl p-2.5 space-y-2.5"
        style={{
          backgroundColor: theme.chrome.islandBg,
          color: theme.chrome.text,
          boxShadow: theme.chrome.islandShadow,
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <span className="text-[11.5px] font-semibold tracking-tight truncate">
            {hasSelection
              ? selectedElements.length > 1
                ? `${selectedElements.length} selected`
                : primarySelected?.type === 'openui-frame'
                ? primarySelected.label || 'OpenUI Frame'
                : `${primarySelected?.type.replace('-', ' ')}`
              : 'Properties'}
          </span>
          <button
            type="button"
            onClick={() => {
              setOpenPicker(null);
              onToggleCollapsed();
            }}
            title="Collapse inspector"
            aria-label="Collapse inspector"
            className="w-6 h-6 rounded-md flex items-center justify-center transition-colors cursor-pointer hover:opacity-80"
            style={{ color: theme.chrome.mutedText }}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Stroke Color */}
        <div>
          <div className="text-[11px] font-medium mb-1.5" style={{ color: theme.chrome.mutedText }}>
            Stroke
          </div>
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1">
              {STROKE_QUICK.map((c) => {
                const active = activeStroke.toLowerCase() === c.toLowerCase();
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => applyColor('stroke', c)}
                    title={c}
                    className="w-[22px] h-[22px] rounded-[5px] cursor-pointer transition-transform hover:scale-105"
                    style={{
                      backgroundColor: c,
                      boxShadow: active
                        ? `0 0 0 1.5px ${theme.chrome.islandBg}, 0 0 0 3px ${theme.chrome.activeBorder}`
                        : `inset 0 0 0 1px rgba(0,0,0,0.14)`,
                    }}
                  />
                );
              })}
            </div>
            <div className="w-px h-4" style={{ backgroundColor: theme.chrome.divider }} />
            <button
              type="button"
              onClick={() => setOpenPicker((p) => (p === 'stroke' ? null : 'stroke'))}
              title="Open stroke color picker"
              className="w-6 h-6 rounded-[6px] cursor-pointer shrink-0"
              style={{
                backgroundColor: activeStroke,
                boxShadow:
                  openPicker === 'stroke'
                    ? `0 0 0 1.5px ${theme.chrome.islandBg}, 0 0 0 3px ${theme.chrome.activeBorder}`
                    : `inset 0 0 0 1px rgba(0,0,0,0.18)`,
              }}
            />
          </div>
        </div>

        {/* Background Color */}
        <div>
          <div className="text-[11px] font-medium mb-1.5" style={{ color: theme.chrome.mutedText }}>
            Background
          </div>
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1">
              {BG_QUICK.map((c) => {
                const active = activeBg.toLowerCase() === c.toLowerCase();
                const isTrans = c === 'transparent';
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => applyColor('background', c)}
                    title={isTrans ? 'Transparent' : c}
                    className="w-[22px] h-[22px] rounded-[5px] cursor-pointer transition-transform hover:scale-105"
                    style={{
                      ...(isTrans ? CHECKER_STYLE : { backgroundColor: c }),
                      boxShadow: active
                        ? `0 0 0 1.5px ${theme.chrome.islandBg}, 0 0 0 3px ${theme.chrome.activeBorder}`
                        : `inset 0 0 0 1px rgba(0,0,0,0.14)`,
                    }}
                  />
                );
              })}
            </div>
            <div className="w-px h-4" style={{ backgroundColor: theme.chrome.divider }} />
            <button
              type="button"
              onClick={() => setOpenPicker((p) => (p === 'background' ? null : 'background'))}
              title="Open background color picker"
              className="w-6 h-6 rounded-[6px] cursor-pointer shrink-0"
              style={{
                ...(activeBg === 'transparent' ? CHECKER_STYLE : { backgroundColor: activeBg }),
                boxShadow:
                  openPicker === 'background'
                    ? `0 0 0 1.5px ${theme.chrome.islandBg}, 0 0 0 3px ${theme.chrome.activeBorder}`
                    : `inset 0 0 0 1px rgba(0,0,0,0.18)`,
              }}
            />
          </div>
        </div>

        {/* Fill Style */}
        <div>
          <div className="text-[11px] font-medium mb-1.5" style={{ color: theme.chrome.mutedText }}>
            Fill
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {fillOptions.map((opt) => {
              const active = activeFill === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeStyle({ fillStyle: opt.id })}
                  title={opt.label}
                  className="h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? theme.chrome.activeBg : theme.chrome.pillBg,
                    color: active ? theme.chrome.activeText : theme.chrome.text,
                    border: active ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
                  }}
                >
                  {opt.icon}
                </button>
              );
            })}
          </div>
        </div>

        {/* Stroke Width */}
        <div>
          <div className="text-[11px] font-medium mb-1.5" style={{ color: theme.chrome.mutedText }}>
            Stroke width
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {widthOptions.map((opt) => {
              const active = activeWidth === opt.val;
              return (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => onChangeStyle({ strokeWidth: opt.val })}
                  title={opt.label}
                  className="h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? theme.chrome.activeBg : theme.chrome.pillBg,
                    color: active ? theme.chrome.activeText : theme.chrome.text,
                    border: active ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
                  }}
                >
                  <span
                    className="w-4 rounded-full"
                    style={{ height: `${opt.barH}px`, backgroundColor: 'currentColor' }}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Stroke Style */}
        <div>
          <div className="text-[11px] font-medium mb-1.5" style={{ color: theme.chrome.mutedText }}>
            Stroke style
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {strokeStyleOptions.map((opt) => {
              const active = activeStrokeStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeStyle({ strokeStyle: opt.id })}
                  title={opt.label}
                  className="h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? theme.chrome.activeBg : theme.chrome.pillBg,
                    color: active ? theme.chrome.activeText : theme.chrome.text,
                    border: active ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
                  }}
                >
                  <svg width="22" height="8" viewBox="0 0 22 8" fill="none">
                    <line
                      x1="2"
                      y1="4"
                      x2="20"
                      y2="4"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeDasharray={opt.dash}
                    />
                  </svg>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sloppiness */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-medium" style={{ color: theme.chrome.mutedText }}>
              Sloppiness
            </span>
            <span className="text-[10.5px] font-mono-code" style={{ color: theme.chrome.mutedText }}>
              {activeRoughness.toFixed(1)}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 mb-1.5">
            {sloppinessPresets.map((preset) => {
              const active = Math.abs(activeRoughness - preset.value) < 0.35;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => onChangeStyle({ roughness: preset.value })}
                  title={`${preset.label} (${preset.value})`}
                  className="h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? theme.chrome.activeBg : theme.chrome.pillBg,
                    color: active ? theme.chrome.activeText : theme.chrome.text,
                    border: active ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
                  }}
                >
                  {preset.svg}
                </button>
              );
            })}
          </div>
          <input
            type="range"
            min={0}
            max={3}
            step={0.1}
            value={activeRoughness}
            onChange={(e) => onChangeStyle({ roughness: parseFloat(e.target.value) })}
            aria-label="Roughness slider"
            className="w-full excali-slider"
            style={{ backgroundColor: theme.chrome.pillBg }}
          />
        </div>

        {/* Edges */}
        <div>
          <div className="text-[11px] font-medium mb-1.5" style={{ color: theme.chrome.mutedText }}>
            Edges
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {edgeOptions.map((opt) => {
              const active = activeEdge === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeStyle({ edgeStyle: opt.id })}
                  className="h-7 rounded-lg flex items-center justify-center gap-1.5 text-[11.5px] font-medium transition-colors cursor-pointer"
                  style={{
                    backgroundColor: active ? theme.chrome.activeBg : theme.chrome.pillBg,
                    color: active ? theme.chrome.activeText : theme.chrome.text,
                    border: active ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
                  }}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Opacity */}
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-medium" style={{ color: theme.chrome.mutedText }}>
              Opacity
            </span>
            <span className="text-[10.5px] font-mono-code" style={{ color: theme.chrome.mutedText }}>
              {Math.round(activeOpacity)}
            </span>
          </div>
          <input
            type="range"
            min={10}
            max={100}
            step={5}
            value={activeOpacity}
            onChange={(e) => onChangeStyle({ opacity: parseInt(e.target.value, 10) })}
            aria-label="Opacity slider"
            className="w-full excali-slider"
            style={{ backgroundColor: theme.chrome.pillBg }}
          />
          <div
            className="flex justify-between text-[9.5px] font-mono-code mt-0.5"
            style={{ color: theme.chrome.mutedText }}
          >
            <span>0</span>
            <span>100</span>
          </div>
        </div>

        {/* Font Family */}
        <div>
          <div className="text-[11px] font-medium mb-1.5" style={{ color: theme.chrome.mutedText }}>
            Font family
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {fontOptions.map((opt) => {
              const active = activeFont === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeStyle({ fontFamily: opt.id })}
                  title={opt.label}
                  className={`h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${opt.cls}`}
                  style={{
                    backgroundColor: active ? theme.chrome.activeBg : theme.chrome.pillBg,
                    color: active ? theme.chrome.activeText : theme.chrome.text,
                    border: active ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
                  }}
                >
                  {opt.sample}
                </button>
              );
            })}
          </div>
        </div>

        {/* Layers */}
        <div>
          <div className="text-[11px] font-medium mb-1.5" style={{ color: theme.chrome.mutedText }}>
            Layers
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { id: 'back' as LayerAction, title: 'Send to back', icon: <ArrowDownToLine className="w-3.5 h-3.5" /> },
              { id: 'backward' as LayerAction, title: 'Send backward', icon: <ArrowDown className="w-3.5 h-3.5" /> },
              { id: 'forward' as LayerAction, title: 'Bring forward', icon: <ArrowUp className="w-3.5 h-3.5" /> },
              { id: 'front' as LayerAction, title: 'Bring to front', icon: <ArrowUpToLine className="w-3.5 h-3.5" /> },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={!hasSelection}
                onClick={() => onLayerAction(item.id)}
                title={item.title}
                className="h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: theme.chrome.pillBg,
                  color: theme.chrome.text,
                }}
              >
                {item.icon}
              </button>
            ))}
          </div>
        </div>

        {/* Actions */}
        <div>
          <div className="text-[11px] font-medium mb-1.5" style={{ color: theme.chrome.mutedText }}>
            Actions
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              disabled={!hasSelection}
              onClick={onDuplicateSelected}
              title="Duplicate selected (Ctrl+D)"
              className="h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              style={{
                backgroundColor: theme.chrome.pillBg,
                color: theme.chrome.text,
              }}
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!hasSelection}
              onClick={onDeleteSelected}
              title="Delete selected (Del)"
              className="h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
              style={{
                backgroundColor: theme.chrome.pillBg,
                color: hasSelection ? '#E03131' : theme.chrome.text,
              }}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRandomizeSeed}
              title="Randomize hand-drawn ink seed"
              className="h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
              style={{
                backgroundColor: theme.chrome.pillBg,
                color: theme.chrome.text,
              }}
            >
              <Shuffle className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Canvas Theme Swatches */}
        <div
          className="pt-2 border-t"
          style={{ borderColor: theme.chrome.divider }}
        >
          <div className="text-[11px] font-medium mb-1.5" style={{ color: theme.chrome.mutedText }}>
            Canvas theme
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {THEME_LIST.map((t) => {
              const active = t.id === themeId;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onChangeTheme(t.id)}
                  title={t.name}
                  aria-label={t.name}
                  className="h-7 rounded-lg flex items-center justify-center transition-transform cursor-pointer"
                  style={{
                    backgroundColor: t.swatchBg,
                    border: active
                      ? `2px solid ${theme.chrome.activeBorder}`
                      : `1px solid ${theme.chrome.inputBorder}`,
                  }}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: t.swatchAccent }}
                  />
                </button>
              );
            })}
          </div>
        </div>
      </aside>

      {/* Floating Excalidraw Color Popover (to the right of the left panel) */}
      {openPicker && (
        <div
          className="absolute left-full ml-2.5 w-[212px] rounded-xl p-3 space-y-2.5 z-40"
          style={{
            top: openPicker === 'stroke' ? 32 : 84,
            backgroundColor: theme.chrome.islandBg,
            color: theme.chrome.text,
            boxShadow: theme.chrome.islandShadow,
          }}
        >
          <div className="text-[11px] font-medium" style={{ color: theme.chrome.mutedText }}>
            Colors
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {COLOR_PALETTE_GRID.map((c) => {
              const isTrans = c === 'transparent';
              if (isTrans && openPicker === 'stroke') {
                return (
                  <button
                    key="skritch-gold-stroke"
                    type="button"
                    onClick={() => applyColor('stroke', '#e5a92e')}
                    title="#e5a92e"
                    className="w-7 h-7 rounded-md cursor-pointer transition-transform hover:scale-105"
                    style={{
                      backgroundColor: '#e5a92e',
                      boxShadow:
                        activeStroke.toLowerCase() === '#e5a92e'
                          ? `0 0 0 1.5px ${theme.chrome.islandBg}, 0 0 0 3px ${theme.chrome.activeBorder}`
                          : 'inset 0 0 0 1px rgba(0,0,0,0.12)',
                    }}
                  />
                );
              }
              const active = activePickerColor.toLowerCase() === c.toLowerCase();
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => applyColor(openPicker, c)}
                  title={isTrans ? 'Transparent' : c}
                  className="w-7 h-7 rounded-md cursor-pointer transition-transform hover:scale-105"
                  style={{
                    ...(isTrans ? CHECKER_STYLE : { backgroundColor: c }),
                    boxShadow: active
                      ? `0 0 0 1.5px ${theme.chrome.islandBg}, 0 0 0 3px ${theme.chrome.activeBorder}`
                      : 'inset 0 0 0 1px rgba(0,0,0,0.12)',
                  }}
                />
              );
            })}
          </div>

          {/* 5 Shades Row */}
          <div>
            <div className="text-[11px] font-medium mb-1.5" style={{ color: theme.chrome.mutedText }}>
              Shades
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {shades.map((sh) => {
                const active = activePickerColor.toLowerCase() === sh.toLowerCase();
                return (
                  <button
                    key={sh}
                    type="button"
                    onClick={() => applyColor(openPicker, sh)}
                    title={sh}
                    className="w-7 h-7 rounded-md cursor-pointer transition-transform hover:scale-105"
                    style={{
                      backgroundColor: sh,
                      boxShadow: active
                        ? `0 0 0 1.5px ${theme.chrome.islandBg}, 0 0 0 3px ${theme.chrome.activeBorder}`
                        : 'inset 0 0 0 1px rgba(0,0,0,0.12)',
                    }}
                  />
                );
              })}
            </div>
          </div>

          {/* Hex Code Input */}
          <div>
            <div className="text-[11px] font-medium mb-1" style={{ color: theme.chrome.mutedText }}>
              Hex code
            </div>
            <div
              className="flex items-center h-8 px-2 rounded-lg font-mono-code text-[12px]"
              style={{
                backgroundColor: theme.chrome.inputBg,
                border: `1px solid ${theme.chrome.inputBorder}`,
              }}
            >
              <span className="opacity-60 mr-1">#</span>
              <input
                type="text"
                value={hexDraft}
                onChange={(e) => handleHexChange(e.target.value)}
                placeholder="ffe599"
                className="flex-1 bg-transparent outline-none min-w-0 select-text"
                style={{ color: theme.chrome.text }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
