import React from 'react';
import { X } from 'lucide-react';
import { CanvasTheme } from '../themes/themes';
import { SkritchIcon } from './SkritchLogo';

interface ShortcutsModalProps {
  open: boolean;
  theme: CanvasTheme;
  onClose: () => void;
}

const SHORTCUTS: Array<[string, string]> = [
  ['V', 'Select shapes & interact with OpenUI controls'],
  ['H / Space + Drag', 'Hand tool — pan infinite canvas'],
  ['R / D / O', 'Rectangle, Diamond, Ellipse'],
  ['A / L / P', 'Arrow, Line, Freedraw Pen'],
  ['T / N / E', 'Text, Sticky Note, Eraser'],
  ['F / 9', 'Frame tool / Insert Image (or Ctrl+V paste)'],
  ['Shift + X', 'Draw to Shape (auto-snap rough strokes)'],
  ['K / B', 'Laser pointer / Bucket fill'],
  ['Ctrl + D', 'Duplicate selected shapes or OpenUI frames'],
  ['Del / Backspace', 'Delete selected shapes or OpenUI frames'],
  ['Ctrl + Z / Ctrl + Y', 'Undo / Redo canvas changes'],
  ['Shift + 1', 'Zoom to fit all frames & shapes'],
  ['Wheel / Pinch', 'Zoom around cursor'],
  ['?', 'Open this shortcuts dialog'],
];

const OPENUI_COMPONENTS = [
  'Stack', 'Row', 'Grid', 'Card', 'Text', 'Button', 'Toggle', 'Slider',
  'Checkbox', 'Tabs', 'Input', 'Select', 'Stepper', 'Table', 'Diagram',
  'StatRing', 'Metric', 'Progress', 'BarChart', 'Sparkline', 'Badge', 'Divider',
];

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ open, theme, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-2xl p-6 max-h-[86vh] overflow-y-auto sketch-scroll"
        style={{
          backgroundColor: theme.chrome.islandBg,
          color: theme.chrome.text,
          boxShadow: theme.chrome.islandShadow,
        }}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <SkritchIcon size={28} className="shrink-0" />
            <div>
              <h2 className="text-[17px] font-semibold">Keyboard Shortcuts &amp; Skritch Studio</h2>
              <p className="text-[12px] mt-0.5" style={{ color: theme.chrome.mutedText }}>
                Full hand-drawn canvas toolset + 22 non-DOM HTML5 Canvas OpenUI Lang primitives.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shortcuts modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: theme.chrome.pillBg, color: theme.chrome.text }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-1.5 text-[12.5px]">
          {SHORTCUTS.map(([keys, desc]) => (
            <div
              key={keys}
              className="flex items-center justify-between py-1.5 border-b last:border-b-0 gap-3"
              style={{ borderColor: theme.chrome.divider }}
            >
              <span style={{ color: theme.chrome.text }}>{desc}</span>
              <kbd
                className="px-2 py-0.5 rounded font-mono-code text-[11px] shrink-0"
                style={{
                  backgroundColor: theme.chrome.kbdBg,
                  border: `1px solid ${theme.chrome.kbdBorder}`,
                  color: theme.chrome.text,
                }}
              >
                {keys}
              </kbd>
            </div>
          ))}
        </div>

        <div
          className="mt-4 pt-3 border-t text-[12px]"
          style={{ borderColor: theme.chrome.divider, color: theme.chrome.mutedText }}
        >
          <div className="font-medium mb-1.5" style={{ color: theme.chrome.text }}>
            Supported OpenUI Lang Primitives ({OPENUI_COMPONENTS.length})
          </div>
          <p className="leading-relaxed font-mono-code text-[11px]">
            {OPENUI_COMPONENTS.join(', ')}
          </p>
        </div>
      </div>
    </div>
  );
};
