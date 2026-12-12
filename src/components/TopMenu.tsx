import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  FileCode2,
  FolderOpen,
  Grid,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Menu,
  PlusSquare,
  Trash2,
  Workflow,
} from 'lucide-react';
import { CanvasTheme, THEME_LIST, ThemeId } from '../themes/themes';
import { PRESETS } from '../presets/presets';
import { SkritchWordmark } from './SkritchLogo';

interface TopMenuProps {
  theme: CanvasTheme;
  themeId: ThemeId;
  showGrid: boolean;
  onSelectTheme: (id: ThemeId) => void;
  onToggleGrid: () => void;
  onJumpToPreset: (presetId: string) => void;
  onLoadAllShowcaseFrames: () => void;
  onNewBlankOpenUIFrame: () => void;
  onOpenMermaidModal: () => void;
  onInsertImage: () => void;
  onOpenFile: (content: string) => void;
  onExportPng: () => void;
  onExportSvg: () => void;
  onExportOpenUI: () => void;
  onOpenSettings: () => void;
  onClearCanvas: () => void;
}

export const TopMenu: React.FC<TopMenuProps> = ({
  theme,
  themeId,
  showGrid,
  onSelectTheme,
  onToggleGrid,
  onJumpToPreset,
  onLoadAllShowcaseFrames,
  onNewBlankOpenUIFrame,
  onOpenMermaidModal,
  onInsertImage,
  onOpenFile,
  onExportPng,
  onExportSvg,
  onExportOpenUI,
  onOpenSettings,
  onClearCanvas,
}) => {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onOpenFile(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
    setOpen(false);
  };

  return (
    <div ref={menuRef} className="relative shrink-0 pointer-events-auto">
      <input
        ref={fileInputRef}
        type="file"
        accept=".openui,.txt"
        className="hidden"
        onChange={handleFileChange}
      />

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Open canvas menu"
        title="Canvas menu & presets"
        className="w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
        style={{
          backgroundColor: open ? theme.chrome.activeBg : theme.chrome.islandBg,
          color: open ? theme.chrome.activeText : theme.chrome.text,
          boxShadow: theme.chrome.islandShadow,
          border: open ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
        }}
      >
        <Menu className="w-4 h-4" strokeWidth={2} />
      </button>

      {open && (
        <div
          className="absolute left-0 top-full mt-2 w-64 max-h-[calc(100vh-5rem)] overflow-y-auto sketch-scroll rounded-xl py-2 px-1.5 text-[13px] z-40"
          style={{
            backgroundColor: theme.chrome.islandBg,
            color: theme.chrome.text,
            boxShadow: theme.chrome.islandShadow,
          }}
        >
          {/* Skritch Brand Header */}
          <div
            className="flex items-center justify-between px-2.5 pt-1 pb-2 mb-1.5 border-b"
            style={{ borderColor: theme.chrome.divider }}
          >
            <SkritchWordmark size="sm" textColor={theme.chrome.text} />
            <span
              className="text-[10px] font-mono-code font-semibold px-1.5 py-0.5 rounded"
              style={{
                backgroundColor: theme.chrome.activeBg,
                color: theme.chrome.activeText,
                border: `1px solid ${theme.chrome.activeBorder}`,
              }}
            >
              Studio
            </span>
          </div>

          {/* OpenUI Interactive Frames */}
          <div className="px-2.5 pt-0.5 pb-1">
            <div
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: theme.chrome.mutedText }}
            >
              OpenUI Presets
            </div>
          </div>

          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                onJumpToPreset(preset.id);
                setOpen(false);
              }}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer hover:opacity-80"
            >
              <span className="truncate font-medium">{preset.name}</span>
              <span
                className="text-[10.5px] font-mono-code shrink-0 ml-2"
                style={{ color: theme.chrome.mutedText }}
              >
                {preset.shortName}
              </span>
            </button>
          ))}

          <button
            type="button"
            onClick={() => {
              onLoadAllShowcaseFrames();
              setOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer hover:opacity-80"
          >
            <Layers className="w-3.5 h-3.5 opacity-75" />
            <span>Reset 4 Showcase Frames</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onNewBlankOpenUIFrame();
              setOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer hover:opacity-80"
          >
            <PlusSquare className="w-3.5 h-3.5 opacity-75" />
            <span>New OpenUI Frame</span>
          </button>

          <div
            className="my-1.5 h-px"
            style={{ backgroundColor: theme.chrome.divider }}
          />

          {/* Diagrams & Assets */}
          <button
            type="button"
            onClick={() => {
              onOpenMermaidModal();
              setOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer hover:opacity-80"
          >
            <Workflow className="w-3.5 h-3.5 opacity-75" />
            <span>Mermaid to Sketch...</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onInsertImage();
              setOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer hover:opacity-80"
          >
            <ImageIcon className="w-3.5 h-3.5 opacity-75" />
            <span>Insert Image...</span>
          </button>

          <div
            className="my-1.5 h-px"
            style={{ backgroundColor: theme.chrome.divider }}
          />

          {/* File & Export */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer hover:opacity-80"
          >
            <FolderOpen className="w-3.5 h-3.5 opacity-75" />
            <span>Open .openui file...</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onExportPng();
              setOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer hover:opacity-80"
          >
            <ImageIcon className="w-3.5 h-3.5 opacity-75" />
            <span>Export Scene PNG (2x)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onExportSvg();
              setOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer hover:opacity-80"
          >
            <Download className="w-3.5 h-3.5 opacity-75" />
            <span>Export Scene SVG</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onExportOpenUI();
              setOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer hover:opacity-80"
          >
            <FileCode2 className="w-3.5 h-3.5 opacity-75" />
            <span>Save .openui source</span>
          </button>

          <div
            className="my-1.5 h-px"
            style={{ backgroundColor: theme.chrome.divider }}
          />

          <button
            type="button"
            onClick={onToggleGrid}
            className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer hover:opacity-80"
          >
            <span className="flex items-center gap-2.5">
              <Grid className="w-3.5 h-3.5 opacity-75" />
              <span>Drafting Grid</span>
            </span>
            <span
              className="text-[11px] font-semibold px-1.5 py-0.5 rounded"
              style={{
                backgroundColor: showGrid ? theme.chrome.activeBg : theme.chrome.pillBg,
                color: showGrid ? theme.chrome.activeText : theme.chrome.mutedText,
                border: showGrid ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
              }}
            >
              {showGrid ? 'On' : 'Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenSettings();
              setOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer hover:opacity-80"
          >
            <KeyRound className="w-3.5 h-3.5 opacity-75" />
            <span>BYOK API Settings...</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClearCanvas();
              setOpen(false);
            }}
            className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-left transition-colors cursor-pointer hover:opacity-80"
            style={{ color: '#E03131' }}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Canvas</span>
          </button>

          <div
            className="my-1.5 h-px"
            style={{ backgroundColor: theme.chrome.divider }}
          />

          {/* Theme Switcher */}
          <div className="px-2.5 py-1">
            <div
              className="text-[11px] font-medium mb-2"
              style={{ color: theme.chrome.mutedText }}
            >
              Drafting Theme
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {THEME_LIST.map((t) => {
                const active = t.id === themeId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTheme(t.id)}
                    className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? theme.chrome.activeBg : theme.chrome.pillBg,
                      color: active ? theme.chrome.activeText : theme.chrome.text,
                      border: active ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
                    }}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border shrink-0"
                      style={{
                        backgroundColor: t.swatchBg,
                        borderColor: t.swatchAccent,
                      }}
                    />
                    <span className="truncate">{t.shortName}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
