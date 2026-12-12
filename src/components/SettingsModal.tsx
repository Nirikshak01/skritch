import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { CanvasTheme } from '../themes/themes';
import {
  ApiSettings,
  fetchAvailableModels,
  PROVIDER_PRESETS,
  testApiConnection,
  TestConnectionResult,
} from '../ai/streamClient';

interface SettingsModalProps {
  open: boolean;
  theme: CanvasTheme;
  settings: ApiSettings;
  onSave: (next: ApiSettings) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  theme,
  settings,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState<ApiSettings>(settings);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestConnectionResult | null>(null);

  const [fetchingModels, setFetchingModels] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [fetchCountBadge, setFetchCountBadge] = useState<number | null>(null);
  const [modelDropdownOpen, setModelDropdownOpen] = useState(false);
  const [modelSearch, setModelSearch] = useState('');
  const comboRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setDraft(settings);
      setTestResult(null);
      setFetchError(null);
      setFetchCountBadge(
        settings.fetchedModels && settings.fetchedModels.length > 0
          ? settings.fetchedModels.length
          : null
      );
      setModelDropdownOpen(false);
      setModelSearch('');
    }
  }, [open, settings]);

  useEffect(() => {
    if (!modelDropdownOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (comboRef.current && !comboRef.current.contains(e.target as Node)) {
        setModelDropdownOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [modelDropdownOpen]);

  const fetchedList = draft.fetchedModels ?? [];
  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return fetchedList;
    return fetchedList.filter((m) => m.toLowerCase().includes(q));
  }, [fetchedList, modelSearch]);

  if (!open) return null;

  const applyPreset = (presetId: string) => {
    const p = PROVIDER_PRESETS.find((item) => item.id === presetId);
    if (!p) return;
    setDraft((prev) => ({
      ...prev,
      providerId: p.id,
      baseUrl: p.baseUrl,
      model: p.defaultModel,
      apiKey: p.defaultKey ?? (prev.apiKey === 'ollama' ? '' : prev.apiKey),
    }));
    setTestResult(null);
    setFetchError(null);
  };

  const handleFetchModels = async () => {
    setFetchingModels(true);
    setFetchError(null);
    const res = await fetchAvailableModels(draft);
    setFetchingModels(false);

    if (!res.ok) {
      setFetchError(res.message);
      return;
    }

    setDraft((prev) => ({
      ...prev,
      fetchedModels: res.models,
      model: prev.model.trim() || res.models[0] || prev.model,
    }));
    setFetchCountBadge(res.models.length);
    setModelSearch('');
    setModelDropdownOpen(true);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await testApiConnection(draft);
    setTesting(false);
    setTestResult(res);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
    onClose();
  };

  const activePreset = PROVIDER_PRESETS.find((p) => p.id === draft.providerId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-xl rounded-2xl p-6 max-h-[90vh] overflow-y-auto sketch-scroll"
        style={{
          backgroundColor: theme.chrome.islandBg,
          color: theme.chrome.text,
          boxShadow: theme.chrome.islandShadow,
        }}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-[17px] font-semibold">Universal BYOK API Settings</h2>
            <p className="text-[12px] mt-0.5" style={{ color: theme.chrome.mutedText }}>
              Stored locally in your browser. Streams directly via OpenAI-compatible SSE.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close API settings"
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
            style={{ backgroundColor: theme.chrome.pillBg, color: theme.chrome.text }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 5 One-Click Provider Presets */}
        <div className="mb-4">
          <div className="text-[12px] font-medium mb-2" style={{ color: theme.chrome.mutedText }}>
            Provider Presets
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PROVIDER_PRESETS.map((p) => {
              const selected = draft.providerId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className="px-2.5 py-1.5 rounded-lg text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: selected ? theme.chrome.activeBg : theme.chrome.pillBg,
                    color: selected ? theme.chrome.activeText : theme.chrome.text,
                    border: selected ? `1px solid ${theme.chrome.activeBorder}` : '1px solid transparent',
                  }}
                >
                  {p.name}
                </button>
              );
            })}
          </div>
          {activePreset && (
            <p className="text-[11.5px] mt-1.5" style={{ color: theme.chrome.mutedText }}>
              {activePreset.hint}
            </p>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-3.5 text-[13px]">
          <div>
            <label className="block text-[12px] font-medium mb-1">Base URL</label>
            <input
              type="text"
              value={draft.baseUrl}
              onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
              placeholder="https://api.openai.com/v1"
              className="w-full h-9 px-3 rounded-lg font-mono-code text-[12.5px] outline-none select-text"
              style={{
                backgroundColor: theme.chrome.inputBg,
                border: `1px solid ${theme.chrome.inputBorder}`,
                color: theme.chrome.text,
              }}
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium mb-1">API Key</label>
            <div className="relative flex items-center">
              <input
                type={showKey ? 'text' : 'password'}
                value={draft.apiKey}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                placeholder="sk-... or AIza... or ollama"
                className="w-full h-9 pl-3 pr-9 rounded-lg font-mono-code text-[12.5px] outline-none select-text"
                style={{
                  backgroundColor: theme.chrome.inputBg,
                  border: `1px solid ${theme.chrome.inputBorder}`,
                  color: theme.chrome.text,
                }}
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                aria-label={showKey ? 'Hide API key' : 'Show API key'}
                className="absolute right-2.5 cursor-pointer opacity-70 hover:opacity-100"
                style={{ color: theme.chrome.mutedText }}
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Model Name + Fetch Models + Searchable Combobox */}
          <div ref={comboRef} className="relative">
            <div className="flex items-center justify-between mb-1">
              <label className="text-[12px] font-medium">Model Name</label>
              {fetchCountBadge !== null && (
                <span
                  className="px-2 py-0.5 rounded-md text-[11px] font-medium"
                  style={{
                    backgroundColor: 'rgba(47, 158, 68, 0.14)',
                    color: '#2F9E44',
                  }}
                >
                  Fetched {fetchCountBadge} models
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1 flex items-center">
                <input
                  type="text"
                  value={draft.model}
                  onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                  onFocus={() => {
                    if (fetchedList.length > 0) setModelDropdownOpen(true);
                  }}
                  placeholder="gemini-2.5-flash"
                  className="w-full h-9 pl-3 pr-8 rounded-lg font-mono-code text-[12.5px] outline-none select-text"
                  style={{
                    backgroundColor: theme.chrome.inputBg,
                    border: `1px solid ${theme.chrome.inputBorder}`,
                    color: theme.chrome.text,
                  }}
                />
                {fetchedList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setModelDropdownOpen((v) => !v)}
                    aria-label="Toggle fetched models dropdown"
                    className="absolute right-2 cursor-pointer opacity-75 hover:opacity-100"
                    style={{ color: theme.chrome.mutedText }}
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleFetchModels}
                disabled={fetchingModels}
                className="h-9 px-3 rounded-lg text-[12px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 transition-all hover:brightness-95"
                style={{
                  backgroundColor: theme.chrome.activeBg,
                  color: theme.chrome.activeText,
                  border: `1px solid ${theme.chrome.activeBorder}`,
                }}
              >
                {fetchingModels ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Fetching...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Fetch Models</span>
                  </>
                )}
              </button>
            </div>

            {/* Inline Fetch Error Banner */}
            {fetchError && (
              <div
                className="mt-2 px-3 py-2 rounded-lg text-[11.5px] flex items-center gap-2"
                style={{
                  backgroundColor: theme.chrome.inputBg,
                  border: '1px solid #E03131',
                  color: '#E03131',
                }}
              >
                <XCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="break-words">{fetchError}</span>
              </div>
            )}

            {/* Searchable Fetched Models Dropdown */}
            {modelDropdownOpen && fetchedList.length > 0 && (
              <div
                className="absolute left-0 right-0 mt-1.5 rounded-xl overflow-hidden z-30"
                style={{
                  backgroundColor: theme.chrome.islandBg,
                  border: `1px solid ${theme.chrome.inputBorder}`,
                  boxShadow: theme.chrome.islandShadow,
                }}
              >
                <div
                  className="flex items-center gap-2 px-2.5 py-2 border-b"
                  style={{ borderColor: theme.chrome.divider }}
                >
                  <Search className="w-3.5 h-3.5 opacity-60 shrink-0" />
                  <input
                    type="text"
                    value={modelSearch}
                    onChange={(e) => setModelSearch(e.target.value)}
                    placeholder={`Filter ${fetchedList.length} models...`}
                    className="flex-1 bg-transparent text-[12px] outline-none select-text"
                    style={{ color: theme.chrome.text }}
                  />
                  {modelSearch && (
                    <button
                      type="button"
                      onClick={() => setModelSearch('')}
                      className="text-[11px] opacity-60 hover:opacity-100 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="max-h-48 overflow-y-auto sketch-scroll p-1">
                  {filteredModels.length === 0 ? (
                    <div
                      className="px-2.5 py-3 text-[12px] text-center"
                      style={{ color: theme.chrome.mutedText }}
                    >
                      No matching models — you can still type any custom model ID above.
                    </div>
                  ) : (
                    filteredModels.map((modelId) => {
                      const isSelected = draft.model === modelId;
                      return (
                        <button
                          key={modelId}
                          type="button"
                          onClick={() => {
                            setDraft((prev) => ({ ...prev, model: modelId }));
                            setModelDropdownOpen(false);
                          }}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg font-mono-code text-[12px] truncate transition-colors cursor-pointer"
                          style={{
                            backgroundColor: isSelected
                              ? theme.chrome.activeBg
                              : 'transparent',
                            color: isSelected
                              ? theme.chrome.activeText
                              : theme.chrome.text,
                            border: isSelected
                              ? `1px solid ${theme.chrome.activeBorder}`
                              : '1px solid transparent',
                          }}
                        >
                          {modelId}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Temperature */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[12px] font-medium">Temperature</label>
              <span className="font-mono-code text-[11.5px]" style={{ color: theme.chrome.mutedText }}>
                {draft.temperature.toFixed(1)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1.2}
              step={0.1}
              value={draft.temperature}
              onChange={(e) =>
                setDraft({ ...draft, temperature: parseFloat(e.target.value) })
              }
              className="w-full excali-slider"
              style={{ backgroundColor: theme.chrome.pillBg }}
            />
          </div>

          {/* Connection Test Feedback */}
          {testResult && (
            <div
              className="px-3 py-2 rounded-lg text-[12px] flex items-center gap-2"
              style={{
                backgroundColor: theme.chrome.inputBg,
                border: `1px solid ${testResult.ok ? '#2F9E44' : '#E03131'}`,
                color: testResult.ok ? '#2F9E44' : '#E03131',
              }}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 shrink-0" />
              )}
              <span className="break-all">{testResult.message}</span>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="pt-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="h-9 px-3.5 rounded-lg text-[12.5px] font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              style={{
                backgroundColor: theme.chrome.pillBg,
                color: theme.chrome.text,
              }}
            >
              {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{testing ? 'Testing...' : 'Test Connection'}</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-3.5 rounded-lg text-[12.5px] font-medium cursor-pointer"
                style={{
                  backgroundColor: theme.chrome.pillBg,
                  color: theme.chrome.text,
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-lg text-[12.5px] font-semibold cursor-pointer transition-all hover:brightness-95"
                style={{
                  backgroundColor: theme.chrome.primaryBg,
                  color: theme.chrome.primaryText,
                  border: `1.5px solid ${theme.chrome.primaryBorder}`,
                }}
              >
                Save Settings
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
