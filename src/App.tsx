import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { THEMES, ThemeId } from './themes/themes';
import {
  Camera,
  CanvasElement,
  StyleConfig,
  TelemetryStats,
  ToolMode,
} from './engine/types';
import { parseOpenUI } from './engine/parser';
import {
  exportSceneToPng,
  exportSceneToSvg,
  exportToOpenUI,
} from './engine/exporter';
import { mermaidToCanvasElements, parseMermaid } from './engine/mermaid';
import {
  buildLocalWireframeOpenUI,
  describeWireframeForPrompt,
} from './engine/wireframeMapper';
import { PRESETS } from './presets/presets';
import {
  ApiSettings,
  isApiConfigured,
  loadApiSettings,
  saveApiSettings,
  streamOpenUIGeneration,
} from './ai/streamClient';
import { CanvasViewport, CanvasViewportHandle } from './components/CanvasViewport';
import { TopMenu } from './components/TopMenu';
import { FloatingToolbar } from './components/FloatingToolbar';
import { TopRightBar } from './components/TopRightBar';
import { LayerAction, StyleInspector } from './components/StyleInspector';
import { CodeDrawer } from './components/CodeDrawer';
import { BottomControls } from './components/BottomControls';
import { PromptDock } from './components/PromptDock';
import { WelcomeHints } from './components/WelcomeHints';
import { ShortcutsModal } from './components/ShortcutsModal';
import { SettingsModal } from './components/SettingsModal';
import { MermaidModal } from './components/MermaidModal';
import { TextToDiagramModal } from './components/TextToDiagramModal';

const FRAME_LAYOUTS: Array<{ x: number; y: number; width: number; height: number }> = [
  { x: 0, y: 0, width: 884, height: 640 },
  { x: 980, y: 0, width: 904, height: 680 },
  { x: 0, y: 760, width: 884, height: 680 },
  { x: 980, y: 760, width: 924, height: 680 },
];

const BLANK_OPENUI_TEMPLATE = `state title = "Custom Sketch App"
state count = 3
state intensity = 60
state enabled = true

root = Stack(width=820, gap=14, children=[hdr, row1, card1])
hdr = Row(align="between", children=[t1, b1])
t1 = Text(content="@title", size="xl", weight="bold")
b1 = Badge(label="Live Canvas", tone="accent")
row1 = Grid(cols=2, gap=12, children=[m1, m2])
m1 = Metric(label="Counter", value=@count, tone="accent")
m2 = Metric(label="Intensity", value=@intensity, suffix="%", tone="positive")
card1 = Card(title="Interactive Controls", children=[s1, tg1, actions])
s1 = Slider(label="Intensity", bind=@intensity, min=0, max=100, step=5, unit="%")
tg1 = Toggle(label="Active Mode", bind=@enabled)
actions = Row(gap=10, children=[btnInc, btnReset])
btnInc = Button(label="Increment (+1)", variant="primary", onClick=inc(count, 1))
btnReset = Button(label="Reset", variant="secondary", onClick=reset())`;

function createDefaultStyle(): StyleConfig {
  return {
    strokeColor: '#1e1e1e',
    backgroundColor: 'transparent',
    fillStyle: 'hachure',
    strokeWidth: 2,
    strokeStyle: 'solid',
    roughness: 1.5,
    edgeStyle: 'round',
    opacity: 100,
    fontFamily: 'hand',
    seed: 42,
    showGrid: true,
  };
}

function buildShowcaseElements(style: StyleConfig): CanvasElement[] {
  return PRESETS.map((preset, idx) => {
    const pos = FRAME_LAYOUTS[idx] ?? {
      x: (idx % 2) * 980,
      y: Math.floor(idx / 2) * 760,
      width: 884,
      height: 660,
    };
    return {
      id: `frame_${preset.id}`,
      type: 'openui-frame',
      x: pos.x,
      y: pos.y,
      width: pos.width,
      height: pos.height,
      rotation: 0,
      strokeColor: style.strokeColor,
      backgroundColor: 'transparent',
      fillStyle: style.fillStyle,
      strokeWidth: 2,
      strokeStyle: 'solid',
      roughness: style.roughness,
      edgeStyle: style.edgeStyle,
      opacity: 100,
      fontFamily: style.fontFamily,
      seed: style.seed + idx * 97,
      label: preset.shortName,
      presetId: preset.id,
      code: preset.code,
      isStreaming: false,
    };
  });
}

function escapeOpenUIString(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\n');
}

export default function App() {
  const viewportRef = useRef<CanvasViewportHandle | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const promptInputRef = useRef<HTMLInputElement | null>(null);

  const [themeId, setThemeId] = useState<ThemeId>('light');
  const [styleConfig, setStyleConfig] = useState<StyleConfig>(() => createDefaultStyle());
  const [elements, setElements] = useState<CanvasElement[]>(() =>
    buildShowcaseElements(createDefaultStyle())
  );
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [activeOpenUIFrameId, setActiveOpenUIFrameId] = useState<string | null>(
    `frame_${PRESETS[0].id}`
  );

  const [tool, setTool] = useState<ToolMode>('select');
  const [toolLocked, setToolLocked] = useState(false);
  const [camera, setCamera] = useState<Camera>({ x: 0, y: 0, zoom: 0.92 });
  const [fps, setFps] = useState(60);

  const [welcomeVisible, setWelcomeVisible] = useState(true);
  const [inspectorCollapsed, setInspectorCollapsed] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth < 1080
  );
  const [hasInteracted, setHasInteracted] = useState(false);
  const [codeDrawerOpen, setCodeDrawerOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mermaidOpen, setMermaidOpen] = useState(false);
  const [mermaidInitialCode, setMermaidInitialCode] = useState<string | undefined>(undefined);
  const [textToDiagramOpen, setTextToDiagramOpen] = useState(false);

  const [apiSettings, setApiSettings] = useState<ApiSettings>(() => loadApiSettings());
  const [streamingFrameId, setStreamingFrameId] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  const [history, setHistory] = useState<CanvasElement[][]>(() => [
    buildShowcaseElements(createDefaultStyle()),
  ]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const historyIndexRef = useRef(0);
  historyIndexRef.current = historyIndex;
  const elementsRef = useRef<CanvasElement[]>(elements);
  elementsRef.current = elements;

  const theme = THEMES[themeId];
  const apiConfigured = useMemo(() => isApiConfigured(apiSettings), [apiSettings]);

  const showToast = useCallback((msg: string) => {
    setStatusToast(msg);
  }, []);

  useEffect(() => {
    if (!statusToast) return;
    const t = window.setTimeout(() => setStatusToast(null), 3200);
    return () => window.clearTimeout(t);
  }, [statusToast]);

  const openUIFrames = useMemo(
    () => elements.filter((el) => el.type === 'openui-frame'),
    [elements]
  );

  const selectedElements = useMemo(
    () => elements.filter((el) => selectedIds.has(el.id)),
    [elements, selectedIds]
  );

  // Active OpenUI frame (explicitly active or first available)
  const activeFrame = useMemo(() => {
    if (activeOpenUIFrameId) {
      const found = openUIFrames.find((f) => f.id === activeOpenUIFrameId);
      if (found) return found;
    }
    return openUIFrames[0] ?? null;
  }, [openUIFrames, activeOpenUIFrameId]);

  const activeParsed = useMemo(
    () => parseOpenUI(activeFrame?.code ?? ''),
    [activeFrame?.code]
  );

  // Aggregated telemetry across active frame (or all OpenUI frames if multiple)
  const aggregatedTelemetry: TelemetryStats = useMemo(() => {
    if (activeFrame) return activeParsed.telemetry;
    if (openUIFrames.length === 0) {
      return {
        componentCount: elements.length,
        stateCount: 0,
        openuiTokens: 0,
        jsonAstTokens: 0,
        tokensSavedPct: 0,
      };
    }
    return activeParsed.telemetry;
  }, [activeFrame, activeParsed.telemetry, openUIFrames.length, elements.length]);

  const pushHistorySnapshot = useCallback((next: CanvasElement[]) => {
    setHistory((prev) => {
      const sliced = prev.slice(0, historyIndexRef.current + 1);
      const updated = [...sliced, next];
      if (updated.length > 60) updated.shift();
      const nextIdx = updated.length - 1;
      historyIndexRef.current = nextIdx;
      setHistoryIndex(nextIdx);
      return updated;
    });
  }, []);

  const commitElements = useCallback(
    (next: CanvasElement[], recordHistory = true) => {
      elementsRef.current = next;
      setElements(next);
      if (!recordHistory) return;
      pushHistorySnapshot(next);
    },
    [pushHistorySnapshot]
  );

  const handleFrameHeightsChange = useCallback((updates: Record<string, number>) => {
    setElements((prev) => {
      let changed = false;
      const next = prev.map((el) => {
        const nextH = updates[el.id];
        if (nextH !== undefined && Math.abs(nextH - el.height) > 4) {
          changed = true;
          return { ...el, height: nextH };
        }
        return el;
      });
      return changed ? next : prev;
    });
  }, []);

  const getViewportWorldCenter = useCallback(() => {
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    return {
      x: cx / camera.zoom - camera.x,
      y: cy / camera.zoom - camera.y,
    };
  }, [camera]);

  // Center cleanly on Frame 1 + Welcome Card at startup
  useEffect(() => {
    const timer = window.setTimeout(() => {
      viewportRef.current?.focusElement(`frame_${PRESETS[0].id}`, 128);
      viewportRef.current?.replaySketch(`frame_${PRESETS[0].id}`);
    }, 60);
    return () => window.clearTimeout(timer);
  }, []);

  const stopStreaming = useCallback(() => {
    if (aiAbortRef.current) {
      aiAbortRef.current.abort();
      aiAbortRef.current = null;
    }
    if (streamingFrameId) {
      setElements((prev) =>
        prev.map((el) =>
          el.id === streamingFrameId ? { ...el, isStreaming: false } : el
        )
      );
      setStreamingFrameId(null);
    }
  }, [streamingFrameId]);

  const handleSelectTheme = useCallback(
    (nextThemeId: ThemeId) => {
      const prevInk = THEMES[themeId].canvas.ink.toLowerCase();
      const nextInk = THEMES[nextThemeId].canvas.ink;
      setThemeId(nextThemeId);
      setStyleConfig((prev) => ({
        ...prev,
        strokeColor:
          prev.strokeColor.toLowerCase() === prevInk ||
          prev.strokeColor.toLowerCase() === '#1e1e1e'
            ? nextInk
            : prev.strokeColor,
      }));
    },
    [themeId]
  );

  // Apply style changes ONLY to selected elements when a selection exists;
  // when nothing is selected, update default styleConfig for future shapes.
  const handleChangeStyle = useCallback(
    (patch: Partial<StyleConfig>) => {
      if (selectedIds.size > 0) {
        const next = elements.map((el) => {
          if (!selectedIds.has(el.id)) return el;
          return {
            ...el,
            ...(patch.strokeColor !== undefined ? { strokeColor: patch.strokeColor } : {}),
            ...(patch.backgroundColor !== undefined
              ? { backgroundColor: patch.backgroundColor }
              : {}),
            ...(patch.fillStyle !== undefined ? { fillStyle: patch.fillStyle } : {}),
            ...(patch.strokeWidth !== undefined ? { strokeWidth: patch.strokeWidth } : {}),
            ...(patch.strokeStyle !== undefined ? { strokeStyle: patch.strokeStyle } : {}),
            ...(patch.roughness !== undefined ? { roughness: patch.roughness } : {}),
            ...(patch.edgeStyle !== undefined ? { edgeStyle: patch.edgeStyle } : {}),
            ...(patch.opacity !== undefined ? { opacity: patch.opacity } : {}),
            ...(patch.fontFamily !== undefined ? { fontFamily: patch.fontFamily } : {}),
          };
        });
        commitElements(next, true);
      } else {
        setStyleConfig((prev) => ({ ...prev, ...patch }));
      }
    },
    [elements, selectedIds, commitElements]
  );

  const handleLayerAction = useCallback(
    (action: LayerAction) => {
      if (selectedIds.size === 0) return;
      const list = [...elements];
      const selected = list.filter((el) => selectedIds.has(el.id));
      const others = list.filter((el) => !selectedIds.has(el.id));

      let next: CanvasElement[];
      if (action === 'back') {
        next = [...selected, ...others];
      } else if (action === 'front') {
        next = [...others, ...selected];
      } else if (action === 'backward') {
        next = [...list];
        for (let i = 1; i < next.length; i++) {
          if (selectedIds.has(next[i].id) && !selectedIds.has(next[i - 1].id)) {
            [next[i - 1], next[i]] = [next[i], next[i - 1]];
          }
        }
      } else {
        next = [...list];
        for (let i = next.length - 2; i >= 0; i--) {
          if (selectedIds.has(next[i].id) && !selectedIds.has(next[i + 1].id)) {
            [next[i], next[i + 1]] = [next[i + 1], next[i]];
          }
        }
      }
      commitElements(next, true);
    },
    [elements, selectedIds, commitElements]
  );

  const handleDuplicateSelected = useCallback(() => {
    if (selectedIds.size === 0) return;
    const clones: CanvasElement[] = [];
    const newSel = new Set<string>();

    for (const el of elements) {
      if (!selectedIds.has(el.id)) continue;
      const newId = `${el.type}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      clones.push({
        ...el,
        id: newId,
        x: el.x + 28,
        y: el.y + 28,
        seed: Math.floor(Math.random() * 90000) + 100,
        label: el.label ? `${el.label} copy` : undefined,
        points: el.points ? el.points.map((p) => ({ ...p })) : undefined,
        startBindingId: undefined,
        endBindingId: undefined,
      });
      newSel.add(newId);
    }

    if (clones.length > 0) {
      commitElements([...elements, ...clones], true);
      setSelectedIds(newSel);
      const firstFrame = clones.find((c) => c.type === 'openui-frame');
      if (firstFrame) setActiveOpenUIFrameId(firstFrame.id);
    }
  }, [elements, selectedIds, commitElements]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedIds.size === 0) return;
    if (streamingFrameId && selectedIds.has(streamingFrameId)) {
      stopStreaming();
    }
    const next = elements.filter((el) => !selectedIds.has(el.id));
    commitElements(next, true);
    setSelectedIds(new Set());
    if (activeOpenUIFrameId && selectedIds.has(activeOpenUIFrameId)) {
      const nextFrame = next.find((el) => el.type === 'openui-frame');
      setActiveOpenUIFrameId(nextFrame?.id ?? null);
    }
  }, [
    elements,
    selectedIds,
    streamingFrameId,
    activeOpenUIFrameId,
    stopStreaming,
    commitElements,
  ]);

  const handleClearCanvas = useCallback(() => {
    stopStreaming();
    commitElements([], true);
    setSelectedIds(new Set());
    setActiveOpenUIFrameId(null);
    setWelcomeVisible(false);
    showToast('Canvas cleared — sketch freely or drop a diagram');
  }, [stopStreaming, commitElements, showToast]);

  const handleLoadAllShowcaseFrames = useCallback(() => {
    stopStreaming();
    const showcase = buildShowcaseElements(styleConfig);
    commitElements(showcase, true);
    setSelectedIds(new Set());
    setActiveOpenUIFrameId(showcase[0]?.id ?? null);
    setWelcomeVisible(true);
    window.setTimeout(() => {
      viewportRef.current?.focusElement(showcase[0].id, 128);
      viewportRef.current?.replaySketch(showcase[0].id);
    }, 50);
  }, [stopStreaming, styleConfig, commitElements]);

  const handleJumpToPreset = useCallback(
    (presetId: string) => {
      const preset = PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      const existing = elements.find(
        (el) => el.type === 'openui-frame' && el.presetId === presetId
      );
      if (existing) {
        setActiveOpenUIFrameId(existing.id);
        setSelectedIds(new Set([existing.id]));
        viewportRef.current?.focusElement(existing.id, welcomeVisible ? 128 : 80);
        return;
      }

      // Spawn preset at current viewport center if it was deleted earlier
      const center = getViewportWorldCenter();
      const newId = `frame_${preset.id}_${Date.now().toString(36)}`;
      const spawned: CanvasElement = {
        id: newId,
        type: 'openui-frame',
        x: Math.round(center.x - 442),
        y: Math.round(center.y - 320),
        width: 884,
        height: 660,
        rotation: 0,
        strokeColor: styleConfig.strokeColor,
        backgroundColor: 'transparent',
        fillStyle: styleConfig.fillStyle,
        strokeWidth: 2,
        strokeStyle: 'solid',
        roughness: styleConfig.roughness,
        edgeStyle: styleConfig.edgeStyle,
        opacity: 100,
        fontFamily: styleConfig.fontFamily,
        seed: Math.floor(Math.random() * 90000) + 100,
        label: preset.shortName,
        presetId: preset.id,
        code: preset.code,
        isStreaming: false,
      };
      commitElements([...elements, spawned], true);
      setActiveOpenUIFrameId(newId);
      setSelectedIds(new Set([newId]));
      window.setTimeout(() => {
        viewportRef.current?.focusElement(newId, welcomeVisible ? 128 : 80);
        viewportRef.current?.replaySketch(newId);
      }, 40);
    },
    [elements, styleConfig, welcomeVisible, getViewportWorldCenter, commitElements]
  );

  const handleCreateBlankOpenUIFrame = useCallback(
    (initialCode = BLANK_OPENUI_TEMPLATE, label = 'Custom OpenUI App') => {
      const center = getViewportWorldCenter();
      const newId = `frame_custom_${Date.now().toString(36)}`;
      const frame: CanvasElement = {
        id: newId,
        type: 'openui-frame',
        x: Math.round(center.x - 430),
        y: Math.round(center.y - 280),
        width: 864,
        height: 580,
        rotation: 0,
        strokeColor: styleConfig.strokeColor,
        backgroundColor: 'transparent',
        fillStyle: styleConfig.fillStyle,
        strokeWidth: 2,
        strokeStyle: 'solid',
        roughness: styleConfig.roughness,
        edgeStyle: styleConfig.edgeStyle,
        opacity: 100,
        fontFamily: styleConfig.fontFamily,
        seed: Math.floor(Math.random() * 90000) + 100,
        label,
        code: initialCode,
        isStreaming: false,
      };
      commitElements([...elements, frame], true);
      setActiveOpenUIFrameId(newId);
      setSelectedIds(new Set([newId]));
      window.setTimeout(() => {
        viewportRef.current?.focusElement(newId, 88);
        viewportRef.current?.replaySketch(newId);
      }, 40);
      return newId;
    },
    [elements, styleConfig, getViewportWorldCenter, commitElements]
  );

  const handleFocusFrame = useCallback(
    (frameId: string) => {
      setActiveOpenUIFrameId(frameId);
      setSelectedIds(new Set([frameId]));
      viewportRef.current?.focusElement(frameId, welcomeVisible ? 128 : 80);
    },
    [welcomeVisible]
  );

  const handleCodeChange = useCallback(
    (nextCode: string) => {
      if (!activeFrame) {
        handleCreateBlankOpenUIFrame(nextCode, 'Custom OpenUI');
        return;
      }
      const next = elements.map((el) =>
        el.id === activeFrame.id ? { ...el, code: nextCode } : el
      );
      commitElements(next, true);
    },
    [activeFrame, elements, commitElements, handleCreateBlankOpenUIFrame]
  );

  const handleUndo = useCallback(() => {
    if (historyIndex <= 0) return;
    stopStreaming();
    const prevIdx = historyIndex - 1;
    historyIndexRef.current = prevIdx;
    setHistoryIndex(prevIdx);
    setElements(history[prevIdx]);
    setSelectedIds(new Set());
  }, [history, historyIndex, stopStreaming]);

  const handleRedo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    stopStreaming();
    const nextIdx = historyIndex + 1;
    historyIndexRef.current = nextIdx;
    setHistoryIndex(nextIdx);
    setElements(history[nextIdx]);
    setSelectedIds(new Set());
  }, [history, historyIndex, stopStreaming]);

  // Insert editable Mermaid shapes & bound arrows onto canvas
  const handleInsertMermaidShapes = useCallback(
    (mermaidCode: string) => {
      const scene = parseMermaid(mermaidCode);
      const center = getViewportWorldCenter();
      const originX = Math.round(center.x - scene.width / 2);
      const originY = Math.round(center.y - scene.height / 2);
      const created = mermaidToCanvasElements(mermaidCode, originX, originY, styleConfig);
      if (created.length === 0) return;
      commitElements([...elements, ...created], true);
      setSelectedIds(new Set(created.map((c) => c.id)));
      setTool('select');
      setWelcomeVisible(false);
      showToast(`Inserted ${scene.nodes.length} shapes & ${scene.edges.length} arrows onto canvas`);
    },
    [elements, styleConfig, getViewportWorldCenter, commitElements, showToast]
  );

  const handleInsertMermaidAsOpenUIFrame = useCallback(
    (mermaidCode: string) => {
      const escaped = escapeOpenUIString(mermaidCode);
      const frameCode = `root = Stack(width=820, gap=12, children=[hdr, diagCard])
hdr = Row(align="between", children=[t1, b1])
t1 = Text(content="Sketched Architecture Diagram", size="xl", weight="bold")
b1 = Badge(label="Mermaid AST", tone="accent")
diagCard = Card(title="Interactive Rough.js Diagram", subtitle="Editable in the OpenUI Lang code drawer", children=[diag])
diag = Diagram(mermaid="${escaped}", height=420)`;
      handleCreateBlankOpenUIFrame(frameCode, 'Mermaid Diagram');
      setWelcomeVisible(false);
    },
    [handleCreateBlankOpenUIFrame]
  );

  // Image insert helper (file input & clipboard paste)
  const insertImageFile = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string') return;
        const dataUrl = reader.result;
        const img = new Image();
        img.onload = () => {
          const maxDim = 440;
          const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth || 300, img.naturalHeight || 200));
          const w = Math.max(80, Math.round((img.naturalWidth || 320) * ratio));
          const h = Math.max(60, Math.round((img.naturalHeight || 220) * ratio));
          const center = getViewportWorldCenter();
          const newId = `img_${Date.now().toString(36)}`;
          const el: CanvasElement = {
            id: newId,
            type: 'image',
            x: Math.round(center.x - w / 2),
            y: Math.round(center.y - h / 2),
            width: w,
            height: h,
            rotation: 0,
            strokeColor: styleConfig.strokeColor,
            backgroundColor: 'transparent',
            fillStyle: 'solid',
            strokeWidth: 1.5,
            strokeStyle: 'solid',
            roughness: 0.5,
            edgeStyle: styleConfig.edgeStyle,
            opacity: 100,
            fontFamily: styleConfig.fontFamily,
            seed: Math.floor(Math.random() * 90000) + 100,
            imageDataUrl: dataUrl,
          };
          commitElements([...elements, el], true);
          setSelectedIds(new Set([newId]));
          setTool('select');
          showToast('Image inserted onto canvas');
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    },
    [elements, styleConfig, getViewportWorldCenter, commitElements, showToast]
  );

  // Prompt Dock AI Generation (modifies active frame OR creates a new frame on blank canvas)
  const handleSubmitPrompt = useCallback(
    (prompt: string) => {
      stopStreaming();
      setAiError(null);
      setWelcomeVisible(false);

      let targetFrameId = activeFrame?.id ?? null;
      const existingCode = activeFrame?.code ?? '';

      if (!targetFrameId) {
        const center = getViewportWorldCenter();
        targetFrameId = `frame_ai_${Date.now().toString(36)}`;
        const newFrame: CanvasElement = {
          id: targetFrameId,
          type: 'openui-frame',
          x: Math.round(center.x - 430),
          y: Math.round(center.y - 280),
          width: 864,
          height: 600,
          rotation: 0,
          strokeColor: styleConfig.strokeColor,
          backgroundColor: 'transparent',
          fillStyle: styleConfig.fillStyle,
          strokeWidth: 2,
          strokeStyle: 'solid',
          roughness: styleConfig.roughness,
          edgeStyle: styleConfig.edgeStyle,
          opacity: 100,
          fontFamily: styleConfig.fontFamily,
          seed: Math.floor(Math.random() * 90000) + 100,
          label: prompt.slice(0, 24),
          code: '',
          isStreaming: true,
        };
        setElements((prev) => [...prev, newFrame]);
        setActiveOpenUIFrameId(targetFrameId);
        setSelectedIds(new Set([targetFrameId]));
        const focusId = targetFrameId;
        window.setTimeout(() => viewportRef.current?.focusElement(focusId, 88), 40);
      } else {
        setElements((prev) =>
          prev.map((el) =>
            el.id === targetFrameId ? { ...el, isStreaming: true } : el
          )
        );
      }

      setStreamingFrameId(targetFrameId);
      const abort = new AbortController();
      aiAbortRef.current = abort;
      const capturedId = targetFrameId;

      streamOpenUIGeneration(
        prompt,
        existingCode,
        apiSettings,
        abort.signal,
        {
          onUpdate: (partialCode) => {
            setElements((prev) =>
              prev.map((el) =>
                el.id === capturedId
                  ? { ...el, code: partialCode, isStreaming: true }
                  : el
              )
            );
          },
          onComplete: (finalCode) => {
            aiAbortRef.current = null;
            setStreamingFrameId(null);
            let completedSnapshot: CanvasElement[] | null = null;
            setElements((prev) => {
              const next = prev.map((el) =>
                el.id === capturedId
                  ? { ...el, code: finalCode || el.code, isStreaming: false }
                  : el
              );
              completedSnapshot = next;
              return next;
            });
            queueMicrotask(() => {
              if (completedSnapshot) pushHistorySnapshot(completedSnapshot);
            });
          },
          onError: (msg) => {
            aiAbortRef.current = null;
            setStreamingFrameId(null);
            setAiError(msg);
            setElements((prev) =>
              prev.map((el) =>
                el.id === capturedId ? { ...el, isStreaming: false } : el
              )
            );
          },
        }
      );
    },
    [
      activeFrame,
      apiSettings,
      styleConfig,
      stopStreaming,
      getViewportWorldCenter,
      pushHistorySnapshot,
    ]
  );

  // Wireframe to OpenUI (AI streaming when configured, smart local fallback when zero-API)
  const handleWireframeToOpenUI = useCallback(() => {
    const selectedShapes = selectedElements.filter((el) => el.type !== 'openui-frame');
    const sourceShapes =
      selectedShapes.length > 0
        ? selectedShapes
        : elements.filter((el) => el.type !== 'openui-frame');

    if (sourceShapes.length === 0) {
      showToast('Draw a few boxes, text, or sticky notes first, then run Wireframe to OpenUI');
      return;
    }

    // Place generated OpenUI frame neatly to the right of the sketched wireframe
    const maxRight = Math.max(...sourceShapes.map((s) => s.x + s.width));
    const minTop = Math.min(...sourceShapes.map((s) => s.y));
    const frameX = Math.round(maxRight + 72);
    const frameY = Math.round(minTop);
    const newId = `frame_wire_${Date.now().toString(36)}`;

    if (!apiConfigured) {
      const localCode = buildLocalWireframeOpenUI(sourceShapes);
      const frame: CanvasElement = {
        id: newId,
        type: 'openui-frame',
        x: frameX,
        y: frameY,
        width: 864,
        height: 640,
        rotation: 0,
        strokeColor: styleConfig.strokeColor,
        backgroundColor: 'transparent',
        fillStyle: styleConfig.fillStyle,
        strokeWidth: 2,
        strokeStyle: 'solid',
        roughness: styleConfig.roughness,
        edgeStyle: styleConfig.edgeStyle,
        opacity: 100,
        fontFamily: styleConfig.fontFamily,
        seed: Math.floor(Math.random() * 90000) + 100,
        label: 'Wireframe App',
        code: localCode,
        isStreaming: false,
      };
      commitElements([...elements, frame], true);
      setActiveOpenUIFrameId(newId);
      setSelectedIds(new Set([newId]));
      setWelcomeVisible(false);
      window.setTimeout(() => {
        viewportRef.current?.focusElement(newId, 88);
        viewportRef.current?.replaySketch(newId);
      }, 50);
      showToast('Compiled wireframe into an interactive OpenUI app (local zero-API mode)');
      return;
    }

    // Stream with user's BYOK AI
    stopStreaming();
    setAiError(null);
    setWelcomeVisible(false);
    const prompt = describeWireframeForPrompt(sourceShapes);
    const frame: CanvasElement = {
      id: newId,
      type: 'openui-frame',
      x: frameX,
      y: frameY,
      width: 864,
      height: 640,
      rotation: 0,
      strokeColor: styleConfig.strokeColor,
      backgroundColor: 'transparent',
      fillStyle: styleConfig.fillStyle,
      strokeWidth: 2,
      strokeStyle: 'solid',
      roughness: styleConfig.roughness,
      edgeStyle: styleConfig.edgeStyle,
      opacity: 100,
      fontFamily: styleConfig.fontFamily,
      seed: Math.floor(Math.random() * 90000) + 100,
      label: 'AI Wireframe App',
      code: '',
      isStreaming: true,
    };
    setElements((prev) => [...prev, frame]);
    setActiveOpenUIFrameId(newId);
    setSelectedIds(new Set([newId]));
    setStreamingFrameId(newId);
    window.setTimeout(() => viewportRef.current?.focusElement(newId, 88), 40);

    const abort = new AbortController();
    aiAbortRef.current = abort;
    streamOpenUIGeneration(
      prompt,
      '',
      apiSettings,
      abort.signal,
      {
        onUpdate: (partial) => {
          setElements((prev) =>
            prev.map((el) =>
              el.id === newId ? { ...el, code: partial, isStreaming: true } : el
            )
          );
        },
        onComplete: (finalCode) => {
          aiAbortRef.current = null;
          setStreamingFrameId(null);
          let completedSnapshot: CanvasElement[] | null = null;
          setElements((prev) => {
            const next = prev.map((el) =>
              el.id === newId
                ? { ...el, code: finalCode || buildLocalWireframeOpenUI(sourceShapes), isStreaming: false }
                : el
            );
            completedSnapshot = next;
            return next;
          });
          queueMicrotask(() => {
            if (completedSnapshot) pushHistorySnapshot(completedSnapshot);
          });
        },
        onError: (err) => {
          aiAbortRef.current = null;
          setStreamingFrameId(null);
          setAiError(err);
          setElements((prev) =>
            prev.map((el) =>
              el.id === newId ? { ...el, isStreaming: false } : el
            )
          );
        },
      }
    );
  }, [
    selectedElements,
    elements,
    apiConfigured,
    apiSettings,
    styleConfig,
    stopStreaming,
    commitElements,
    pushHistorySnapshot,
    showToast,
  ]);

  // Global clipboard image paste support
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            insertImageFile(file);
            return;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [insertImageFile]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingDom =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isEditingDom) return;

      const mod = e.ctrlKey || e.metaKey;

      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if ((mod && e.key.toLowerCase() === 'y') || (mod && e.shiftKey && e.key.toLowerCase() === 'z')) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleDuplicateSelected();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedIds.size > 0) {
          e.preventDefault();
          handleDeleteSelected();
        }
        return;
      }
      if (e.key === 'Escape') {
        setShortcutsOpen(false);
        setSettingsOpen(false);
        setMermaidOpen(false);
        setTextToDiagramOpen(false);
        setSelectedIds(new Set());
        setTool('select');
        return;
      }
      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }
      if (e.shiftKey && (e.key === '!' || e.key === '1')) {
        e.preventDefault();
        viewportRef.current?.fitToAll();
        return;
      }
      if (e.shiftKey && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        setTool('draw2shape');
        return;
      }
      if (mod || e.altKey) return;

      switch (e.key.toLowerCase()) {
        case 'v':
          setTool('select');
          break;
        case 'h':
          setTool('pan');
          break;
        case 'r':
          setTool('rectangle');
          break;
        case 'd':
          setTool('diamond');
          break;
        case 'o':
          setTool('ellipse');
          break;
        case 'a':
          setTool('arrow');
          break;
        case 'l':
          setTool('line');
          break;
        case 'p':
          setTool('pen');
          break;
        case 't':
          setTool('text');
          break;
        case 'n':
          setTool('sticky');
          break;
        case 'e':
          setTool('eraser');
          break;
        case 'f':
          setTool('frame');
          break;
        case 'k':
          setTool('laser');
          break;
        case 'b':
          setTool('bucket');
          break;
        case '9':
          imageInputRef.current?.click();
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, handleDuplicateSelected, handleDeleteSelected, selectedIds]);

  const handleExportPng = useCallback(() => {
    const map = viewportRef.current?.getOpenUIFramesMap() ?? new Map();
    exportSceneToPng(elements, map, styleConfig, theme);
  }, [elements, styleConfig, theme]);

  const handleExportSvg = useCallback(() => {
    const map = viewportRef.current?.getOpenUIFramesMap() ?? new Map();
    exportSceneToSvg(elements, map, styleConfig, theme);
  }, [elements, styleConfig, theme]);

  const handleExportOpenUI = useCallback(() => {
    const source = activeFrame?.code || BLANK_OPENUI_TEMPLATE;
    exportToOpenUI(source);
  }, [activeFrame]);

  return (
    <div
      className="relative w-screen h-screen overflow-hidden"
      style={{ backgroundColor: theme.canvas.background }}
    >
      {/* Hidden image uploader for Insert Image (9) */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) insertImageFile(file);
          e.target.value = '';
        }}
      />

      {/* Full-Viewport Infinite HTML5 Canvas + Rough.js Studio */}
      <CanvasViewport
        ref={viewportRef}
        elements={elements}
        selectedIds={selectedIds}
        activeOpenUIFrameId={activeFrame?.id ?? null}
        styleConfig={styleConfig}
        theme={theme}
        tool={tool}
        toolLocked={toolLocked}
        camera={camera}
        onCameraChange={setCamera}
        onElementsChange={commitElements}
        onFrameHeightsChange={handleFrameHeightsChange}
        onSelectIds={setSelectedIds}
        onSetActiveOpenUIFrame={setActiveOpenUIFrameId}
        onToolResetToSelect={() => setTool('select')}
        onFirstInteract={() => setHasInteracted(true)}
        onFpsUpdate={setFps}
      />

      {/* Dismissible Top Welcome Board & Blank Infinite Canvas Hints */}
      <WelcomeHints
        theme={theme}
        isEmptyCanvas={elements.length === 0}
        welcomeVisible={welcomeVisible}
        inspectorCollapsed={inspectorCollapsed}
        openUIFrames={openUIFrames}
        activeOpenUIFrameId={activeFrame?.id ?? null}
        onDismissWelcome={() => setWelcomeVisible(false)}
        onBlankCanvas={handleClearCanvas}
        onLoadAllShowcaseFrames={handleLoadAllShowcaseFrames}
        onFocusFrame={handleFocusFrame}
        onFitAll={() => viewportRef.current?.fitToAll()}
        onOpenMermaidModal={() => {
          setMermaidInitialCode(undefined);
          setMermaidOpen(true);
        }}
        onFocusPrompt={() => {
          setWelcomeVisible(false);
          promptInputRef.current?.focus();
        }}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Unified Responsive Top HUD Bar (zero collisions at any width from split-pane to ultrawide) */}
      <div className="fixed top-3 inset-x-3 z-30 flex items-start justify-between gap-2 pointer-events-none">
        {/* Top-Left Menu Island */}
        <TopMenu
          theme={theme}
          themeId={themeId}
          showGrid={styleConfig.showGrid}
          onSelectTheme={handleSelectTheme}
          onToggleGrid={() =>
            setStyleConfig((prev) => ({ ...prev, showGrid: !prev.showGrid }))
          }
          onJumpToPreset={handleJumpToPreset}
          onLoadAllShowcaseFrames={handleLoadAllShowcaseFrames}
          onNewBlankOpenUIFrame={() => handleCreateBlankOpenUIFrame()}
          onOpenMermaidModal={() => {
            setMermaidInitialCode(undefined);
            setMermaidOpen(true);
          }}
          onInsertImage={() => imageInputRef.current?.click()}
          onOpenFile={(content) => handleCreateBlankOpenUIFrame(content, 'Imported OpenUI')}
          onExportPng={handleExportPng}
          onExportSvg={handleExportSvg}
          onExportOpenUI={handleExportOpenUI}
          onOpenSettings={() => setSettingsOpen(true)}
          onClearCanvas={handleClearCanvas}
        />

        {/* Top-Center Exact Excalidraw Floating Toolbar */}
        <div className="flex-1 flex justify-center min-w-0 px-0.5 sm:px-1 pointer-events-none">
          <FloatingToolbar
            theme={theme}
            tool={tool}
            toolLocked={toolLocked}
            showHint={!hasInteracted && !welcomeVisible && elements.length > 0}
            onSelectTool={setTool}
            onToggleLock={() => setToolLocked((v) => !v)}
            onInsertImage={() => imageInputRef.current?.click()}
            onOpenMermaidModal={() => {
              setMermaidInitialCode(undefined);
              setMermaidOpen(true);
            }}
            onOpenTextToDiagram={() => setTextToDiagramOpen(true)}
            onWireframeToOpenUI={handleWireframeToOpenUI}
          />
        </div>

        {/* Top-Right Import, Export & Code Drawer Toggle */}
        <TopRightBar
          theme={theme}
          codeDrawerOpen={codeDrawerOpen}
          onToggleCodeDrawer={() => setCodeDrawerOpen((v) => !v)}
          onImportOpenUIFile={(content) =>
            handleCreateBlankOpenUIFrame(content, 'Imported OpenUI')
          }
          onImportImage={() => imageInputRef.current?.click()}
          onOpenMermaidModal={() => {
            setMermaidInitialCode(undefined);
            setMermaidOpen(true);
          }}
          onExportPng={handleExportPng}
          onExportSvg={handleExportSvg}
          onExportOpenUI={handleExportOpenUI}
        />
      </div>

      {/* Left Floating Excalidraw Properties Inspector */}
      <StyleInspector
        theme={theme}
        themeId={themeId}
        styleConfig={styleConfig}
        selectedElements={selectedElements}
        collapsed={inspectorCollapsed}
        onToggleCollapsed={() => setInspectorCollapsed((v) => !v)}
        onChangeStyle={handleChangeStyle}
        onChangeTheme={handleSelectTheme}
        onLayerAction={handleLayerAction}
        onDuplicateSelected={handleDuplicateSelected}
        onDeleteSelected={handleDeleteSelected}
        onRandomizeSeed={() => {
          if (selectedIds.size > 0) {
            const next = elements.map((el) =>
              selectedIds.has(el.id)
                ? { ...el, seed: Math.floor(Math.random() * 90000) + 100 }
                : el
            );
            commitElements(next, true);
          } else {
            setStyleConfig((prev) => ({
              ...prev,
              seed: Math.floor(Math.random() * 90000) + 100,
            }));
          }
        }}
      />

      {/* Right Slide-Over Live OpenUI Lang Code Drawer */}
      <CodeDrawer
        open={codeDrawerOpen}
        theme={theme}
        frameLabel={activeFrame?.label ?? null}
        hasActiveFrame={Boolean(activeFrame)}
        code={activeFrame?.code ?? ''}
        isStreaming={Boolean(streamingFrameId && activeFrame?.id === streamingFrameId)}
        warnings={activeParsed.warnings}
        telemetry={activeParsed.telemetry}
        onClose={() => setCodeDrawerOpen(false)}
        onCodeChange={handleCodeChange}
        onCreateNewFrame={() => handleCreateBlankOpenUIFrame()}
        onReplaySketch={() => viewportRef.current?.replaySketch(activeFrame?.id)}
      />

      {/* Unified Responsive Bottom HUD Bar (Zoom/History + Prompt Dock + Stats/API/Shortcuts) */}
      <BottomControls
        theme={theme}
        zoom={camera.zoom}
        canUndo={historyIndex > 0}
        canRedo={historyIndex < history.length - 1}
        apiConfigured={apiConfigured}
        telemetry={aggregatedTelemetry}
        fps={fps}
        openUIFrames={openUIFrames}
        activeOpenUIFrameId={activeFrame?.id ?? null}
        centerSlot={
          <PromptDock
            theme={theme}
            isStreaming={streamingFrameId !== null}
            apiConfigured={apiConfigured}
            activeFrameLabel={activeFrame?.label ?? null}
            errorMessage={aiError}
            inputRef={promptInputRef}
            onSubmitPrompt={handleSubmitPrompt}
            onStopStreaming={stopStreaming}
            onOpenSettings={() => setSettingsOpen(true)}
            onDismissError={() => setAiError(null)}
          />
        }
        onZoomIn={() => viewportRef.current?.zoomBy(1.15)}
        onZoomOut={() => viewportRef.current?.zoomBy(1 / 1.15)}
        onResetZoom={() => viewportRef.current?.resetZoom()}
        onFitToContent={() => viewportRef.current?.fitToAll()}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onReplaySketch={() => viewportRef.current?.replaySketch(activeFrame?.id)}
        onFocusFrame={handleFocusFrame}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Transient Non-Blocking Studio Toast */}
      {statusToast && (
        <div
          className="fixed bottom-16 left-1/2 -translate-x-1/2 z-40 px-3.5 py-2 rounded-lg text-[12px] font-medium pointer-events-none"
          style={{
            backgroundColor: theme.canvas.tooltipBg,
            color: theme.canvas.tooltipText,
            boxShadow: theme.chrome.islandShadow,
          }}
        >
          {statusToast}
        </div>
      )}

      {/* Modals */}
      <MermaidModal
        open={mermaidOpen}
        theme={theme}
        styleConfig={styleConfig}
        initialCode={mermaidInitialCode}
        onInsertShapes={handleInsertMermaidShapes}
        onInsertAsOpenUIFrame={handleInsertMermaidAsOpenUIFrame}
        onClose={() => setMermaidOpen(false)}
      />

      <TextToDiagramModal
        open={textToDiagramOpen}
        theme={theme}
        apiSettings={apiSettings}
        onInsertMermaid={handleInsertMermaidShapes}
        onOpenMermaidEditor={(seedCode) => {
          setMermaidInitialCode(seedCode);
          setMermaidOpen(true);
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        onClose={() => setTextToDiagramOpen(false)}
      />

      <ShortcutsModal
        open={shortcutsOpen}
        theme={theme}
        onClose={() => setShortcutsOpen(false)}
      />

      <SettingsModal
        open={settingsOpen}
        theme={theme}
        settings={apiSettings}
        onSave={(next) => {
          setApiSettings(next);
          saveApiSettings(next);
          setAiError(null);
        }}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
