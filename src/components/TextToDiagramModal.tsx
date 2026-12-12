import React, { useState } from 'react';
import { KeyRound, Loader2, Sparkles, Workflow, X } from 'lucide-react';
import { CanvasTheme } from '../themes/themes';
import {
  ApiSettings,
  generateMermaidDiagramWithAI,
  isApiConfigured,
} from '../ai/streamClient';
import { MERMAID_TEMPLATES } from '../engine/mermaid';

interface TextToDiagramModalProps {
  open: boolean;
  theme: CanvasTheme;
  apiSettings: ApiSettings;
  onInsertMermaid: (mermaidCode: string) => void;
  onOpenMermaidEditor: (mermaidCode: string) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

const EXAMPLE_PROMPTS = [
  'User authentication flow with JWT and refresh tokens',
  'CI/CD deployment pipeline from Git push to production',
  'OAuth2 sequence diagram between browser, API, and auth server',
  'Microservices checkout order processing architecture',
];

function buildLocalFallbackMermaid(prompt: string): string {
  const lower = prompt.toLowerCase();
  if (lower.includes('sequence') || lower.includes('oauth') || lower.includes('sse') || lower.includes('chat')) {
    return MERMAID_TEMPLATES[2].code;
  }
  if (lower.includes('ci') || lower.includes('cd') || lower.includes('deploy') || lower.includes('pipeline')) {
    return `graph LR
  Git([Git Push]) --> Build[Run Tests & Build]
  Build --> Check{Checks Pass?}
  Check -->|Yes| Stage[Deploy Staging]
  Check -.->|No| Alert((Notify Team))
  Stage --> Prod([Release Production])`;
  }
  if (lower.includes('checkout') || lower.includes('order') || lower.includes('micro') || lower.includes('arch')) {
    return `graph LR
  Web([Client App]) --> GW[API Gateway]
  GW --> Order[Order Service]
  Order --> Pay{Payment OK?}
  Pay -->|Yes| Fulfill[Inventory & Ship]
  Pay -.->|Declined| Retry((Retry Payment))`;
  }
  return MERMAID_TEMPLATES[0].code;
}

export const TextToDiagramModal: React.FC<TextToDiagramModalProps> = ({
  open,
  theme,
  apiSettings,
  onInsertMermaid,
  onOpenMermaidEditor,
  onOpenSettings,
  onClose,
}) => {
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const configured = isApiConfigured(apiSettings);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = prompt.trim();
    if (!clean) return;
    setError(null);

    if (!configured) {
      // Zero-API local smart diagram fallback so the tool always works immediately
      const fallback = buildLocalFallbackMermaid(clean);
      onInsertMermaid(fallback);
      setPrompt('');
      onClose();
      return;
    }

    setLoading(true);
    const res = await generateMermaidDiagramWithAI(clean, apiSettings);
    setLoading(false);

    if (!res.ok) {
      setError(res.error || 'Could not generate diagram.');
      return;
    }

    onInsertMermaid(res.code);
    setPrompt('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-lg rounded-2xl p-6"
        style={{
          backgroundColor: theme.chrome.islandBg,
          color: theme.chrome.text,
          boxShadow: theme.chrome.islandShadow,
        }}
      >
        <div className="flex items-center justify-between mb-4">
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
              <div className="flex items-center gap-2">
                <h2 className="text-[16px] font-semibold">Text to Diagram</h2>
                <span
                  className="px-1.5 py-0.5 rounded text-[10px] font-bold"
                  style={{
                    backgroundColor: theme.chrome.primaryBg,
                    color: theme.chrome.primaryText,
                    border: `1px solid ${theme.chrome.primaryBorder}`,
                  }}
                >
                  AI
                </span>
              </div>
              <p className="text-[12px]" style={{ color: theme.chrome.mutedText }}>
                Describe a flowchart, architecture, or sequence diagram to place editable shapes onto the canvas.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Text to Diagram modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: theme.chrome.pillBg, color: theme.chrome.text }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleGenerate} className="space-y-3.5">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={4}
            placeholder="e.g., User signs up, verifies email, chooses a plan, and lands on the dashboard..."
            className="w-full p-3 rounded-xl text-[13px] outline-none resize-none select-text"
            style={{
              backgroundColor: theme.chrome.inputBg,
              border: `1px solid ${theme.chrome.inputBorder}`,
              color: theme.chrome.text,
            }}
          />

          <div>
            <div className="text-[11.5px] font-medium mb-1.5" style={{ color: theme.chrome.mutedText }}>
              Quick examples
            </div>
            <div className="flex flex-wrap gap-1.5">
              {EXAMPLE_PROMPTS.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => setPrompt(ex)}
                  className="px-2.5 py-1 rounded-lg text-[11.5px] text-left cursor-pointer transition-opacity hover:opacity-85"
                  style={{
                    backgroundColor: theme.chrome.pillBg,
                    color: theme.chrome.text,
                  }}
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>

          {!configured && (
            <div
              className="px-3 py-2 rounded-lg text-[12px] flex items-center justify-between gap-2"
              style={{
                backgroundColor: theme.chrome.inputBg,
                border: `1px solid ${theme.chrome.inputBorder}`,
                color: theme.chrome.mutedText,
              }}
            >
              <span>No BYOK key set — will use instant local diagram builder, or add your key for custom AI.</span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSettings();
                }}
                className="px-2 py-1 rounded-md text-[11.5px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                style={{
                  backgroundColor: theme.chrome.activeBg,
                  color: theme.chrome.activeText,
                  border: `1px solid ${theme.chrome.activeBorder}`,
                }}
              >
                <KeyRound className="w-3 h-3" />
                <span>API Key</span>
              </button>
            </div>
          )}

          {error && (
            <div
              className="px-3 py-2 rounded-lg text-[12px]"
              style={{
                backgroundColor: theme.chrome.inputBg,
                border: '1px solid #E03131',
                color: '#E03131',
              }}
            >
              {error}
            </div>
          )}

          <div className="pt-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                const seedCode = prompt.trim()
                  ? buildLocalFallbackMermaid(prompt)
                  : MERMAID_TEMPLATES[0].code;
                onClose();
                onOpenMermaidEditor(seedCode);
              }}
              className="h-9 px-3 rounded-lg text-[12px] font-medium cursor-pointer"
              style={{
                backgroundColor: theme.chrome.pillBg,
                color: theme.chrome.text,
              }}
            >
              Open Mermaid Editor
            </button>

            <button
              type="submit"
              disabled={loading || !prompt.trim()}
              className="h-9 px-4 rounded-lg text-[12.5px] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-all hover:brightness-95"
              style={{
                backgroundColor: theme.chrome.primaryBg,
                color: theme.chrome.primaryText,
                border: `1.5px solid ${theme.chrome.primaryBorder}`,
              }}
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{configured ? 'Generate & Insert' : 'Insert Diagram'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
