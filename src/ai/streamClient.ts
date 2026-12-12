import { MERMAID_DIAGRAM_SYSTEM_PROMPT, OPENUI_SYSTEM_PROMPT } from './systemPrompt';

export interface ApiSettings {
  providerId: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  fetchedModels?: string[];
}

export interface ProviderPreset {
  id: string;
  name: string;
  baseUrl: string;
  defaultModel: string;
  defaultKey?: string;
  hint: string;
}

export const PROVIDER_PRESETS: ProviderPreset[] = [
  {
    id: 'openui-gateway',
    name: 'OpenUI Gateway',
    baseUrl: 'https://api.thesys.dev/v1',
    defaultModel: 'google/gemini-3.6-flash-free',
    hint: 'Thesys OpenUI Gateway (sk-th-... key; use {author}/{model-slug})',
  },
  {
    id: 'google-ai-studio',
    name: 'Google AI Studio (OpenAI Compat)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    hint: 'Use your Gemini API key from aistudio.google.com',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'google/gemini-2.5-flash',
    hint: 'Multi-model routing via openrouter.ai',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    hint: 'Direct OpenAI Chat Completions endpoint',
  },
  {
    id: 'ollama',
    name: 'Local Ollama',
    baseUrl: 'http://localhost:11434/v1',
    defaultModel: 'llama3.2',
    defaultKey: 'ollama',
    hint: 'Local private inference (requires OLLAMA_ORIGINS=*)',
  },
];

const STORAGE_KEY = 'openui_sketch_byok_settings_v1';

export const DEFAULT_API_SETTINGS: ApiSettings = {
  providerId: 'google-ai-studio',
  baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
  apiKey: '',
  model: 'gemini-2.5-flash',
  temperature: 0.3,
  fetchedModels: [],
};

export function loadApiSettings(): ApiSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_API_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ApiSettings>;
    const migratedBaseUrl =
      parsed.baseUrl?.trim().replace(/\/+$/, '') === 'https://api.openui.dev/v1'
        ? 'https://api.thesys.dev/v1'
        : parsed.baseUrl ?? DEFAULT_API_SETTINGS.baseUrl;
    const providerId = parsed.providerId ?? DEFAULT_API_SETTINGS.providerId;
    const migratedModel =
      providerId === 'openui-gateway' && parsed.model === 'gemini-2.5-flash'
        ? 'google/gemini-3.6-flash-free'
        : parsed.model ?? DEFAULT_API_SETTINGS.model;
    return {
      providerId,
      baseUrl: migratedBaseUrl,
      apiKey: parsed.apiKey ?? '',
      model: migratedModel,
      temperature:
        typeof parsed.temperature === 'number'
          ? Math.max(0, Math.min(1.2, parsed.temperature))
          : DEFAULT_API_SETTINGS.temperature,
      fetchedModels: Array.isArray(parsed.fetchedModels)
        ? parsed.fetchedModels.filter((m): m is string => typeof m === 'string')
        : [],
    };
  } catch {
    return { ...DEFAULT_API_SETTINGS };
  }
}

export function saveApiSettings(settings: ApiSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota issues
  }
}

export function isOllamaEndpoint(baseUrl: string, providerId?: string): boolean {
  const lower = baseUrl.trim().toLowerCase();
  return (
    providerId === 'ollama' ||
    lower.includes('localhost:11434') ||
    lower.includes('127.0.0.1:11434')
  );
}

export function isApiConfigured(settings: ApiSettings): boolean {
  if (!settings.baseUrl.trim() || !settings.model.trim()) return false;
  if (isOllamaEndpoint(settings.baseUrl, settings.providerId)) return true;
  return Boolean(settings.apiKey.trim());
}

function normalizeCompletionsUrl(baseUrl: string, providerId?: string): string {
  let clean = baseUrl.trim().replace(/\/+$/, '').replace(/\/models$/, '');
  if (clean.endsWith('/chat/completions')) return clean;
  if (isOllamaEndpoint(clean, providerId) && !clean.endsWith('/v1') && !clean.endsWith('/api/chat')) {
    clean = `${clean}/v1`;
  }
  return `${clean}/chat/completions`;
}

function normalizeModelsUrl(baseUrl: string, providerId?: string): string {
  let clean = baseUrl.trim().replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
  if (clean.endsWith('/models')) return clean;
  if (isOllamaEndpoint(clean, providerId) && !clean.endsWith('/v1')) {
    clean = `${clean}/v1`;
  }
  return `${clean}/models`;
}

async function extractErrorDetail(res: Response): Promise<string> {
  let detail = `HTTP ${res.status}`;
  try {
    const errJson = await res.json();
    const first = Array.isArray(errJson) ? errJson[0] : errJson;
    const rawMsg =
      first?.error?.message ??
      first?.message ??
      (typeof first?.error === 'string' ? first.error : null);
    const msg = Array.isArray(rawMsg)
      ? rawMsg.filter((item): item is string => typeof item === 'string').join('; ')
      : rawMsg;
    if (msg) {
      detail = `${res.status}: ${msg}`;
    } else {
      const serialized = JSON.stringify(errJson).slice(0, 140);
      if (serialized && serialized !== '{}') detail = `${res.status}: ${serialized}`;
    }
  } catch {
    // Fallback to HTTP status
  }
  return detail;
}

export interface FetchModelsResult {
  ok: boolean;
  models: string[];
  message: string;
}

/**
 * Fetches available model IDs from GET <Base URL>/models with Bearer auth.
 * Gracefully falls back to GET http://localhost:11434/api/tags for Local Ollama.
 */
export async function fetchAvailableModels(settings: ApiSettings): Promise<FetchModelsResult> {
  const baseUrl = settings.baseUrl.trim();
  if (!baseUrl) {
    return { ok: false, models: [], message: 'Enter a Base URL before fetching models.' };
  }

  const headers: Record<string, string> = {};
  if (settings.apiKey.trim()) {
    headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
  }

  const modelsUrl = normalizeModelsUrl(baseUrl, settings.providerId);
  const isOllama = isOllamaEndpoint(baseUrl, settings.providerId);
  const isThesysGateway = baseUrl.toLowerCase().includes('api.thesys.dev');
  const THESYS_RECOMMENDED_MODELS = [
    'google/gemini-3.6-flash-free',
    'google/gemini-3.5-flash-free',
    'google/gemini-4-neon-free',
    'google/gemini-3.1-pro-free',
  ];

  const extractModelIds = (payload: unknown): string[] => {
    if (!payload || typeof payload !== 'object') return [];
    const obj = payload as Record<string, unknown>;
    const rawList = Array.isArray(obj.data)
      ? obj.data
      : Array.isArray(obj.models)
      ? obj.models
      : Array.isArray(payload)
      ? payload
      : [];

    const ids: string[] = [];
    for (const item of rawList) {
      if (typeof item === 'string') {
        ids.push(item);
      } else if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        const rawId =
          typeof rec.id === 'string'
            ? rec.id
            : typeof rec.name === 'string'
            ? rec.name
            : null;
        if (rawId) {
          // Strip leading "models/" prefix returned by some Google endpoints for cleaner display
          ids.push(rawId.replace(/^models\//, ''));
        }
      }
    }
    return Array.from(new Set(ids)).sort((a, b) => a.localeCompare(b));
  };

  try {
    const res = await fetch(modelsUrl, { method: 'GET', headers });
    if (res.ok) {
      const json = await res.json();
      const models = extractModelIds(json);
      if (isThesysGateway) {
        const merged = Array.from(new Set([...THESYS_RECOMMENDED_MODELS, ...models]));
        return { ok: true, models: merged, message: `Fetched ${merged.length} models` };
      }
      if (models.length > 0) {
        return { ok: true, models, message: `Fetched ${models.length} models` };
      }
    } else if (!isOllama) {
      const detail = await extractErrorDetail(res);
      return { ok: false, models: [], message: `Failed to fetch models (${detail})` };
    }
  } catch (err) {
    if (!isOllama) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Network/CORS error while fetching models.';
      return {
        ok: false,
        models: [],
        message: `Could not fetch models: ${msg} (check CORS / Base URL / API Key)`,
      };
    }
  }

  // Graceful fallback for Local Ollama (/api/tags)
  if (isOllama) {
    try {
      const ollamaHost =
        baseUrl
          .replace(/\/chat\/completions\/?$/, '')
          .replace(/\/models\/?$/, '')
          .replace(/\/v1\/?$/, '')
          .replace(/\/+$/, '') || 'http://localhost:11434';
      const tagsRes = await fetch(`${ollamaHost}/api/tags`, { method: 'GET' });
      if (tagsRes.ok) {
        const json = await tagsRes.json();
        const models = extractModelIds(json);
        if (models.length > 0) {
          return { ok: true, models, message: `Fetched ${models.length} local Ollama models` };
        }
        return {
          ok: false,
          models: [],
          message: 'Connected to Ollama, but no local models are pulled yet (run `ollama pull llama3.2`).',
        };
      }
      return {
        ok: false,
        models: [],
        message: `Ollama returned HTTP ${tagsRes.status}. Ensure Ollama is running with OLLAMA_ORIGINS=*.`,
      };
    } catch {
      return {
        ok: false,
        models: [],
        message: 'Could not reach Local Ollama at localhost:11434 (ensure OLLAMA_ORIGINS=* is set).',
      };
    }
  }

  return { ok: false, models: [], message: 'No models returned by this endpoint.' };
}

export interface TestConnectionResult {
  ok: boolean;
  latencyMs: number;
  message: string;
}

function buildJsonHeaders(settings: ApiSettings): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (settings.apiKey.trim()) {
    headers.Authorization = `Bearer ${settings.apiKey.trim()}`;
  }
  return headers;
}

export async function testApiConnection(settings: ApiSettings): Promise<TestConnectionResult> {
  const start = performance.now();
  if (!settings.baseUrl.trim()) {
    return { ok: false, latencyMs: 0, message: 'Base URL is required.' };
  }
  if (!isOllamaEndpoint(settings.baseUrl, settings.providerId) && !settings.apiKey.trim()) {
    return { ok: false, latencyMs: 0, message: 'API Key is required.' };
  }
  if (!settings.model.trim()) {
    return { ok: false, latencyMs: 0, message: 'Model name is required.' };
  }

  try {
    const url = normalizeCompletionsUrl(settings.baseUrl, settings.providerId);
    const res = await fetch(url, {
      method: 'POST',
      headers: buildJsonHeaders(settings),
      body: JSON.stringify({
        model: settings.model.trim(),
        max_tokens: 12,
        temperature: 0,
        messages: [{ role: 'user', content: 'Reply with OK' }],
      }),
    });

    const latencyMs = Math.round(performance.now() - start);
    if (!res.ok) {
      const detail = await extractErrorDetail(res);
      return { ok: false, latencyMs, message: detail };
    }

    return {
      ok: true,
      latencyMs,
      message: `Connected to ${settings.model} (${latencyMs} ms)`,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - start);
    const message = err instanceof Error ? err.message : 'Network error (check CORS / Base URL)';
    return { ok: false, latencyMs, message };
  }
}

export function stripMarkdownFences(raw: string): string {
  const lines = raw.split(/\r?\n/);
  const firstFenceIdx = lines.findIndex((line) => line.trim().startsWith('```'));

  if (firstFenceIdx !== -1) {
    const beforeFence = lines.slice(0, firstFenceIdx).join('\n');
    const looksLikeOpenUIBefore = /^\s*(state\s+\w+\s*=|\w+\s*=\s*\w+\s*\()/m.test(beforeFence);

    if (!looksLikeOpenUIBefore) {
      const afterOpen = lines.slice(firstFenceIdx + 1);
      const closeIdx = afterOpen.findIndex((line) => line.trim().startsWith('```'));
      const body = closeIdx !== -1 ? afterOpen.slice(0, closeIdx) : afterOpen;
      if (closeIdx === -1 && body.length > 0 && /^`{1,2}$/.test(body[body.length - 1].trim())) {
        body.pop();
      }
      return body.join('\n');
    }
  }

  const cleaned = lines.filter((line) => !line.trim().startsWith('```'));
  if (cleaned.length > 0 && /^`{1,2}$/.test(cleaned[cleaned.length - 1].trim())) {
    cleaned.pop();
  }
  return cleaned.join('\n');
}

export interface StreamCallbacks {
  onUpdate: (cleanCode: string) => void;
  onComplete: (finalCode: string) => void;
  onError: (message: string) => void;
}

export async function streamOpenUIGeneration(
  prompt: string,
  currentCode: string,
  settings: ApiSettings,
  signal: AbortSignal,
  callbacks: StreamCallbacks
): Promise<void> {
  const url = normalizeCompletionsUrl(settings.baseUrl, settings.providerId);

  const userContent = currentCode.trim()
    ? `Current OpenUI Lang UI:\n${currentCode.trim()}\n\nUser request: ${prompt.trim()}\n\nReturn the complete updated OpenUI Lang lines only.`
    : `Build an interactive OpenUI Lang app for: ${prompt.trim()}\n\nOutput raw OpenUI Lang lines only.`;

  try {
    const res = await fetch(url, {
      method: 'POST',
      signal,
      headers: buildJsonHeaders(settings),
      body: JSON.stringify({
        model: settings.model.trim(),
        temperature: settings.temperature,
        stream: true,
        messages: [
          { role: 'system', content: OPENUI_SYSTEM_PROMPT },
          { role: 'user', content: userContent },
        ],
      }),
    });

    if (!res.ok) {
      const detail = await extractErrorDetail(res);
      callbacks.onError(detail);
      return;
    }

    const contentType = res.headers.get('content-type') ?? '';
    const reader = res.body?.getReader();

    if (!reader || contentType.includes('application/json')) {
      const data = await res.json();
      const content =
        data?.choices?.[0]?.message?.content ??
        data?.message?.content ??
        '';
      const clean = stripMarkdownFences(content).trim();
      if (!clean) {
        callbacks.onError('Model returned an empty OpenUI response.');
        return;
      }
      callbacks.onUpdate(clean);
      callbacks.onComplete(clean);
      return;
    }

    const decoder = new TextDecoder('utf-8');
    let sseBuffer = '';
    let accumulated = '';
    let rawNonSseBuffer = '';

    const processLine = (rawLine: string) => {
      const line = rawLine.trim();
      if (!line) return;
      if (!line.startsWith('data:')) {
        rawNonSseBuffer += rawLine + '\n';
        return;
      }
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') return;

      try {
        const parsed = JSON.parse(payload);
        const delta =
          parsed?.choices?.[0]?.delta?.content ??
          parsed?.choices?.[0]?.message?.content ??
          parsed?.message?.content;
        if (typeof delta === 'string' && delta.length > 0) {
          accumulated += delta;
          const clean = stripMarkdownFences(accumulated);
          if (clean.trim()) {
            callbacks.onUpdate(clean);
          }
        }
      } catch {
        // Partial JSON chunk; continue safely
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      sseBuffer += decoder.decode(value, { stream: true });
      const lines = sseBuffer.split(/\r?\n/);
      sseBuffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        processLine(rawLine);
      }
    }

    // Flush any remaining decoder / SSE buffer when stream closes without trailing newline
    sseBuffer += decoder.decode();
    if (sseBuffer.trim()) {
      for (const rawLine of sseBuffer.split(/\r?\n/)) {
        processLine(rawLine);
      }
    }

    // Fallback if server returned a single JSON payload without SSE data: prefix
    if (!accumulated && rawNonSseBuffer.trim()) {
      try {
        const parsed = JSON.parse(rawNonSseBuffer.trim());
        const content =
          parsed?.choices?.[0]?.message?.content ??
          parsed?.message?.content ??
          '';
        if (typeof content === 'string') {
          accumulated = content;
        }
      } catch {
        // Not JSON; ignore
      }
    }

    const finalClean = stripMarkdownFences(accumulated).trim();
    if (!finalClean) {
      callbacks.onError('Model returned an empty OpenUI response.');
      return;
    }
    callbacks.onComplete(finalClean);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return;
    }
    const msg = err instanceof Error ? err.message : 'Streaming connection failed';
    callbacks.onError(msg);
  }
}

/**
 * Generates Mermaid diagram code via the user's BYOK endpoint for Text-to-Diagram (AI).
 */
export async function generateMermaidDiagramWithAI(
  prompt: string,
  settings: ApiSettings
): Promise<{ ok: boolean; code: string; error?: string }> {
  if (!isApiConfigured(settings)) {
    return {
      ok: false,
      code: '',
      error: 'Configure your BYOK API key first to generate custom AI diagrams.',
    };
  }
  try {
    const url = normalizeCompletionsUrl(settings.baseUrl, settings.providerId);
    const res = await fetch(url, {
      method: 'POST',
      headers: buildJsonHeaders(settings),
      body: JSON.stringify({
        model: settings.model.trim(),
        temperature: 0.2,
        messages: [
          { role: 'system', content: MERMAID_DIAGRAM_SYSTEM_PROMPT },
          { role: 'user', content: `Create a clean Mermaid diagram for: ${prompt.trim()}` },
        ],
      }),
    });

    if (!res.ok) {
      const detail = await extractErrorDetail(res);
      return { ok: false, code: '', error: detail };
    }

    const data = await res.json();
    const raw = data?.choices?.[0]?.message?.content ?? data?.message?.content ?? '';
    const clean = stripMarkdownFences(raw).trim();
    if (!clean) {
      return { ok: false, code: '', error: 'Model returned an empty diagram.' };
    }
    return { ok: true, code: clean };
  } catch (err) {
    return {
      ok: false,
      code: '',
      error: err instanceof Error ? err.message : 'Diagram generation failed.',
    };
  }
}
