import React, { useEffect, useRef, useState } from 'react';
import {
  Code2,
  Download,
  FileCode2,
  FolderOpen,
  Image as ImageIcon,
  Upload,
  Workflow,
} from 'lucide-react';
import { CanvasTheme } from '../themes/themes';

interface TopRightBarProps {
  theme: CanvasTheme;
  codeDrawerOpen: boolean;
  onToggleCodeDrawer: () => void;
  onImportOpenUIFile: (content: string) => void;
  onImportImage: () => void;
  onOpenMermaidModal: () => void;
  onExportPng: () => void;
  onExportSvg: () => void;
  onExportOpenUI: () => void;
}

export const TopRightBar: React.FC<TopRightBarProps> = ({
  theme,
  codeDrawerOpen,
  onToggleCodeDrawer,
  onImportOpenUIFile,
  onImportImage,
  onOpenMermaidModal,
  onExportPng,
  onExportSvg,
  onExportOpenUI,
}) => {
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const importRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!importOpen && !exportOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (importRef.current && !importRef.current.contains(e.target as Node)) {
        setImportOpen(false);
      }
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setImportOpen(false);
        setExportOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [importOpen, exportOpen]);

  const handleOpenUIFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportOpenUIFile(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
    setImportOpen(false);
  };

  return (
    <div className="relative shrink-0 pointer-events-auto flex items-center gap-1.5 sm:gap-2">
      <input
        ref={fileInputRef}
        type="file"
        accept=".openui,.txt"
        className="hidden"
        onChange={handleOpenUIFileChange}
      />

      {/* Import Dropdown Button */}
      <div ref={importRef} className="relative">
        <button
          type="button"
          onClick={() => {
            setExportOpen(false);
            setImportOpen((v) => !v);
          }}
          title="Import .openui file, image, or Mermaid diagram"
          className="h-9 px-2.5 sm:px-3 rounded-lg text-[12.5px] sm:text-[13px] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          style={{
            backgroundColor: importOpen ? theme.chrome.activeBg : theme.chrome.islandBg,
            color: importOpen ? theme.chrome.activeText : theme.chrome.text,
            boxShadow: theme.chrome.islandShadow,
            border: importOpen ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
          }}
        >
          <Upload className="w-3.5 h-3.5" strokeWidth={2} />
          <span className="hidden sm:inline">Import</span>
        </button>

        {importOpen && (
          <div
            className="absolute right-0 mt-2 w-56 rounded-xl py-1.5 px-1.5 text-[13px] z-40"
            style={{
              backgroundColor: theme.chrome.islandBg,
              color: theme.chrome.text,
              boxShadow: theme.chrome.islandShadow,
            }}
          >
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer hover:opacity-80"
            >
              <span className="flex items-center gap-2">
                <FolderOpen className="w-3.5 h-3.5 opacity-75" />
                <span>OpenUI File</span>
              </span>
              <span className="text-[11px] font-mono-code opacity-60">.openui</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setImportOpen(false);
                onImportImage();
              }}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer hover:opacity-80"
            >
              <span className="flex items-center gap-2">
                <ImageIcon className="w-3.5 h-3.5 opacity-75" />
                <span>Insert Image</span>
              </span>
              <span className="text-[11px] font-mono-code opacity-60">PNG/SVG</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setImportOpen(false);
                onOpenMermaidModal();
              }}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer hover:opacity-80"
            >
              <span className="flex items-center gap-2">
                <Workflow className="w-3.5 h-3.5 opacity-75" />
                <span>Mermaid Diagram</span>
              </span>
              <span className="text-[11px] font-mono-code opacity-60">.mmd</span>
            </button>
          </div>
        )}
      </div>

      {/* Primary Skritch Yellow Export Button */}
      <div ref={exportRef} className="relative">
        <button
          type="button"
          onClick={() => {
            setImportOpen(false);
            setExportOpen((v) => !v);
          }}
          className="h-9 px-2.5 sm:px-3 rounded-lg text-[12.5px] sm:text-[13px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all cursor-pointer hover:brightness-95"
          style={{
            backgroundColor: theme.chrome.primaryBg,
            color: theme.chrome.primaryText,
            border: `1.5px solid ${theme.chrome.primaryBorder}`,
            boxShadow: '0 1px 2px rgba(27, 27, 31, 0.12)',
          }}
        >
          <Download className="w-3.5 h-3.5" strokeWidth={2.2} />
          <span className="hidden sm:inline">Export</span>
        </button>

        {exportOpen && (
          <div
            className="absolute right-0 mt-2 w-52 rounded-xl py-1.5 px-1.5 text-[13px] z-40"
            style={{
              backgroundColor: theme.chrome.islandBg,
              color: theme.chrome.text,
              boxShadow: theme.chrome.islandShadow,
            }}
          >
            <button
              type="button"
              onClick={() => {
                onExportPng();
                setExportOpen(false);
              }}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer hover:opacity-80"
            >
              <span className="flex items-center gap-2">
                <ImageIcon className="w-3.5 h-3.5 opacity-75" />
                <span>High-DPI PNG</span>
              </span>
              <span className="text-[11px] font-mono-code opacity-60">2x</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onExportSvg();
                setExportOpen(false);
              }}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer hover:opacity-80"
            >
              <span className="flex items-center gap-2">
                <Download className="w-3.5 h-3.5 opacity-75" />
                <span>Rough Vector SVG</span>
              </span>
              <span className="text-[11px] font-mono-code opacity-60">.svg</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onExportOpenUI();
                setExportOpen(false);
              }}
              className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer hover:opacity-80"
            >
              <span className="flex items-center gap-2">
                <FileCode2 className="w-3.5 h-3.5 opacity-75" />
                <span>OpenUI Lang Source</span>
              </span>
              <span className="text-[11px] font-mono-code opacity-60">.openui</span>
            </button>
          </div>
        )}
      </div>

      {/* OpenUI Code Drawer Toggle */}
      <button
        type="button"
        onClick={onToggleCodeDrawer}
        title="Toggle live OpenUI Lang code drawer"
        aria-label="Toggle OpenUI Lang code drawer"
        className="h-9 px-2.5 sm:px-3 rounded-lg text-[12.5px] sm:text-[13px] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        style={{
          backgroundColor: codeDrawerOpen ? theme.chrome.activeBg : theme.chrome.islandBg,
          color: codeDrawerOpen ? theme.chrome.activeText : theme.chrome.text,
          boxShadow: theme.chrome.islandShadow,
          border: codeDrawerOpen ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
        }}
      >
        <Code2 className="w-4 h-4" strokeWidth={1.9} />
        <span className="hidden sm:inline">Code</span>
      </button>
    </div>
  );
};
