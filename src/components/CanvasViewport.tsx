import React, { useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import { CanvasTheme } from '../themes/themes';
import {
  Camera,
  CanvasElement,
  InteractionState,
  LaserPoint,
  LayoutBox,
  ParseResult,
  Point,
  Rect,
  ResizeHandle,
  StyleConfig,
  ToolMode,
} from '../engine/types';
import { parseOpenUI } from '../engine/parser';
import { ReactiveStateStore } from '../engine/state';
import { computeLayout, flattenLayoutBoxes, getCanvasFont } from '../engine/layout';
import { SketchAnimator } from '../engine/animator';
import { OpenUIFrameRenderData, RoughCanvasRenderer } from '../engine/renderer';
import {
  applySliderDrag,
  handleCanvasInputKeydown,
  hitTestCanvasElements,
  hitTestOpenUILayout,
  hitTestSelectionHandles,
  isPointInPolygon,
  OpenUIHitResult,
  pointInRect,
  resolveCanvasCursor,
  screenToWorld,
  triggerOpenUIActivation,
  worldToScreen,
} from '../engine/interaction';
import { recognizeDrawnShape } from '../engine/shapeRecognition';

interface FrameRuntime {
  code: string;
  parsed: ParseResult;
  store: ReactiveStateStore;
  animator: SketchAnimator;
  layout: LayoutBox | null;
  stateVersion: number;
  layoutKey: string;
}

export interface CanvasViewportHandle {
  fitToAll: () => void;
  focusElement: (id: string, topOffset?: number) => void;
  replaySketch: (frameId?: string) => void;
  zoomBy: (factor: number) => void;
  resetZoom: () => void;
  getOpenUIFramesMap: () => Map<string, OpenUIFrameRenderData>;
}

interface CanvasViewportProps {
  elements: CanvasElement[];
  selectedIds: Set<string>;
  activeOpenUIFrameId: string | null;
  styleConfig: StyleConfig;
  theme: CanvasTheme;
  tool: ToolMode;
  toolLocked: boolean;
  camera: Camera;
  onCameraChange: (next: Camera) => void;
  onElementsChange: (next: CanvasElement[], recordHistory?: boolean) => void;
  onFrameHeightsChange?: (updates: Record<string, number>) => void;
  onSelectIds: (ids: Set<string>) => void;
  onSetActiveOpenUIFrame: (id: string | null) => void;
  onToolResetToSelect: () => void;
  onFirstInteract: () => void;
  onFpsUpdate: (fps: number) => void;
}

interface InlineTextEdit {
  elementId: string;
  isNew: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fontSize: number;
  color: string;
  centered: boolean;
}

export const CanvasViewport = forwardRef<CanvasViewportHandle, CanvasViewportProps>(
  function CanvasViewport(
    {
      elements,
      selectedIds,
      activeOpenUIFrameId,
      styleConfig,
      theme,
      tool,
      toolLocked,
      camera,
      onCameraChange,
      onElementsChange,
      onFrameHeightsChange,
      onSelectIds,
      onSetActiveOpenUIFrame,
      onToolResetToSelect,
      onFirstInteract,
      onFpsUpdate,
    },
    ref
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const rendererRef = useRef<RoughCanvasRenderer>(new RoughCanvasRenderer());
    const frameRuntimesRef = useRef<Map<string, FrameRuntime>>(new Map());

    const elementsRef = useRef<CanvasElement[]>(elements);
    const selectedIdsRef = useRef<Set<string>>(selectedIds);
    const activeFrameIdRef = useRef<string | null>(activeOpenUIFrameId);
    const styleRef = useRef<StyleConfig>(styleConfig);
    const themeRef = useRef<CanvasTheme>(theme);
    const toolRef = useRef<ToolMode>(tool);
    const toolLockedRef = useRef<boolean>(toolLocked);
    const cameraRef = useRef<Camera>(camera);

    const draftElementRef = useRef<CanvasElement | null>(null);
    const draw2ShapePtsRef = useRef<Point[] | null>(null);
    const marqueeRef = useRef<Rect | null>(null);
    const marqueeOriginRef = useRef<Point | null>(null);
    const lassoRef = useRef<Point[] | null>(null);
    const laserTrailRef = useRef<LaserPoint[]>([]);

    const [inlineEdit, setInlineEdit] = useState<InlineTextEdit | null>(null);
    const inlineEditRef = useRef<InlineTextEdit | null>(null);
    const inlineEditOpenedAtRef = useRef<number>(0);
    const textareaRef = useRef<HTMLTextAreaElement | null>(null);

    const openInlineEdit = (next: InlineTextEdit) => {
      inlineEditOpenedAtRef.current = performance.now();
      inlineEditRef.current = next;
      setInlineEdit(next);
    };

    const interactionRef = useRef<InteractionState>({
      hoveredFrameId: null,
      hoveredId: null,
      activeId: null,
      focusedInputFrameId: null,
      focusedInputId: null,
      draggingSliderFrameId: null,
      draggingSliderId: null,
      openSelectFrameId: null,
      openSelectId: null,
      hoveredSelectOptionIndex: null,
      hoveredTabIndex: null,
      hoveredStepperPart: null,
      hoveredBar: null,
      caretVisible: true,
    });

    const dragStateRef = useRef<{
      mode: 'none' | 'pan' | 'move' | 'resize' | 'rotate' | 'erase';
      startScreen: Point;
      startWorld: Point;
      camStart: Point;
      handle?: ResizeHandle;
      initialBoxes: Map<string, { x: number; y: number; width: number; height: number; rotation: number }>;
      initialGroupBounds?: Rect;
      moved: boolean;
    }>({
      mode: 'none',
      startScreen: { x: 0, y: 0 },
      startWorld: { x: 0, y: 0 },
      camStart: { x: 0, y: 0 },
      initialBoxes: new Map(),
      moved: false,
    });

    const spaceHeldRef = useRef(false);
    const dirtyRef = useRef(true);
    const rafIdRef = useRef<number | null>(null);
    const sizeRef = useRef({ width: window.innerWidth, height: window.innerHeight, dpr: 1 });

    // Clean active-frame FPS meter (never drops to 3 fps during idle gaps)
    const lastActiveFrameTsRef = useRef<number>(0);
    const smoothedFpsRef = useRef<number>(60);
    const lastFpsReportRef = useRef<number>(0);

    elementsRef.current = elements;
    selectedIdsRef.current = selectedIds;
    activeFrameIdRef.current = activeOpenUIFrameId;
    styleRef.current = styleConfig;
    themeRef.current = theme;
    toolRef.current = tool;
    toolLockedRef.current = toolLocked;
    cameraRef.current = camera;
    inlineEditRef.current = inlineEdit;

    const scheduleRender = () => {
      dirtyRef.current = true;
      if (rafIdRef.current === null) {
        rafIdRef.current = requestAnimationFrame(renderLoop);
      }
    };

    /**
     * Keeps per-frame OpenUI runtimes synchronized and caches LayoutBox per frame
     * so hover/pan/zoom NEVER trigger full OpenUI re-layout!
     */
    const ensureFrameRuntimes = (ctx: CanvasRenderingContext2D, now: number) => {
      const currentFrameIds = new Set<string>();
      const heightUpdates: Array<{ id: string; height: number }> = [];

      for (const el of elementsRef.current) {
        if (el.type !== 'openui-frame') continue;
        currentFrameIds.add(el.id);

        const code = el.code ?? '';
        let rt = frameRuntimesRef.current.get(el.id);

        if (!rt) {
          const parsed = parseOpenUI(code);
          const store = new ReactiveStateStore();
          store.syncInitial(parsed.initialState, false);
          const animator = new SketchAnimator();
          animator.syncNodes(parsed.nodeOrder, now);
          rt = {
            code,
            parsed,
            store,
            animator,
            layout: null,
            stateVersion: 1,
            layoutKey: '',
          };
          const capturedRt = rt;
          store.subscribe(() => {
            capturedRt.stateVersion++;
            scheduleRender();
          });
          frameRuntimesRef.current.set(el.id, rt);
        } else if (rt.code !== code) {
          rt.code = code;
          rt.parsed = parseOpenUI(code);
          rt.store.syncInitial(rt.parsed.initialState, true);
          rt.animator.syncNodes(rt.parsed.nodeOrder, now);
          rt.stateVersion++;
        }

        const innerWidth = Math.max(320, Math.round(el.width - 44));
        const nextLayoutKey = `${rt.code.length}:${rt.stateVersion}:${innerWidth}:${el.fontFamily}`;

        if (rt.layoutKey !== nextLayoutKey) {
          rt.layout = computeLayout(
            rt.parsed,
            rt.store.getAll(),
            ctx,
            el.fontFamily,
            innerWidth
          );
          rt.layoutKey = nextLayoutKey;

          if (rt.layout) {
            const desiredH = Math.max(180, Math.ceil(rt.layout.height + 44));
            if (Math.abs(desiredH - el.height) > 4) {
              heightUpdates.push({ id: el.id, height: desiredH });
            }
          }
        }
      }

      // Clean up deleted frames
      for (const existingId of frameRuntimesRef.current.keys()) {
        if (!currentFrameIds.has(existingId)) {
          frameRuntimesRef.current.delete(existingId);
        }
      }

      if (heightUpdates.length > 0) {
        const heightRecord: Record<string, number> = {};
        for (const u of heightUpdates) {
          heightRecord[u.id] = u.height;
        }
        elementsRef.current = elementsRef.current.map((e) =>
          heightRecord[e.id] !== undefined ? { ...e, height: heightRecord[e.id] } : e
        );
        // Schedule non-history sync so frame bounds stay snug to OpenUI content without clobbering streamed code
        queueMicrotask(() => {
          if (onFrameHeightsChange) {
            onFrameHeightsChange(heightRecord);
          } else {
            onElementsChange(elementsRef.current, false);
          }
        });
      }
    };

    const getOpenUIFramesMap = (): Map<string, OpenUIFrameRenderData> => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        ensureFrameRuntimes(ctx, performance.now());
      }
      const map = new Map<string, OpenUIFrameRenderData>();
      frameRuntimesRef.current.forEach((rt, id) => {
        map.set(id, {
          rootBox: rt.layout,
          state: rt.store.getAll(),
          animator: rt.animator,
        });
      });
      return map;
    };

    const fitToBounds = (minX: number, minY: number, maxX: number, maxY: number, extraTop = 0) => {
      const { width, height } = sizeRef.current;
      const padLeft = width > 1024 ? 248 : 36;
      const padRight = 56;
      const padTop = 94 + extraTop;
      const padBottom = 104;
      const availW = Math.max(280, width - padLeft - padRight);
      const availH = Math.max(220, height - padTop - padBottom);
      const contentW = Math.max(100, maxX - minX);
      const contentH = Math.max(100, maxY - minY);

      const zoom = Math.max(0.22, Math.min(1.08, Math.min(availW / contentW, availH / contentH)));
      const cx = padLeft + (availW - contentW * zoom) / 2 - minX * zoom;
      const cy = padTop + Math.max(0, (availH - contentH * zoom) / 2) - minY * zoom;

      const next: Camera = {
        x: Math.round(cx),
        y: Math.round(cy),
        zoom: Math.round(zoom * 100) / 100,
      };
      cameraRef.current = next;
      onCameraChange(next);
      scheduleRender();
    };

    const fitToAll = () => {
      const els = elementsRef.current;
      if (els.length === 0) {
        const { width, height } = sizeRef.current;
        const next = { x: Math.round(width / 2 - 420), y: Math.round(height / 2 - 280), zoom: 1 };
        cameraRef.current = next;
        onCameraChange(next);
        scheduleRender();
        return;
      }
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const el of els) {
        minX = Math.min(minX, el.x);
        minY = Math.min(minY, el.y - 24);
        maxX = Math.max(maxX, el.x + el.width);
        maxY = Math.max(maxY, el.y + el.height);
      }
      fitToBounds(minX, minY, maxX, maxY);
    };

    const focusElement = (id: string, topOffset = 0) => {
      const el = elementsRef.current.find((item) => item.id === id);
      if (!el) return;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) ensureFrameRuntimes(ctx, performance.now());
      const updated = elementsRef.current.find((item) => item.id === id) ?? el;
      fitToBounds(
        updated.x,
        updated.y - 24,
        updated.x + updated.width,
        updated.y + updated.height,
        topOffset
      );
    };

    const zoomBy = (factor: number) => {
      const { width, height } = sizeRef.current;
      const cam = cameraRef.current;
      const cx = width / 2;
      const cy = height / 2;
      const nextZoom = Math.max(0.2, Math.min(3, Math.round(cam.zoom * factor * 100) / 100));
      const worldX = (cx - cam.x) / cam.zoom;
      const worldY = (cy - cam.y) / cam.zoom;
      const next: Camera = {
        x: cx - worldX * nextZoom,
        y: cy - worldY * nextZoom,
        zoom: nextZoom,
      };
      cameraRef.current = next;
      onCameraChange(next);
      scheduleRender();
    };

    const resetZoom = () => {
      const { width, height } = sizeRef.current;
      const cam = cameraRef.current;
      const cx = width / 2;
      const cy = height / 2;
      const worldX = (cx - cam.x) / cam.zoom;
      const worldY = (cy - cam.y) / cam.zoom;
      const next: Camera = {
        x: cx - worldX,
        y: cy - worldY,
        zoom: 1,
      };
      cameraRef.current = next;
      onCameraChange(next);
      scheduleRender();
    };

    useImperativeHandle(ref, () => ({
      fitToAll,
      focusElement,
      replaySketch: (frameId?: string) => {
        const now = performance.now();
        if (frameId) {
          const rt = frameRuntimesRef.current.get(frameId);
          rt?.animator.replayAll(rt.parsed.nodeOrder, now);
        } else {
          frameRuntimesRef.current.forEach((rt) => {
            rt.animator.replayAll(rt.parsed.nodeOrder, now);
          });
        }
        scheduleRender();
      },
      zoomBy,
      resetZoom,
      getOpenUIFramesMap,
    }));

    const renderLoop = (now: number) => {
      rafIdRef.current = null;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ensureFrameRuntimes(ctx, now);

      // Prune expired laser trail points
      if (laserTrailRef.current.length > 0) {
        laserTrailRef.current = laserTrailRef.current.filter((p) => now - p.time < 780);
      }

      const openUIMap = new Map<string, OpenUIFrameRenderData>();
      let anyAnimating = false;
      frameRuntimesRef.current.forEach((rt, id) => {
        if (rt.animator.isAnimating(now)) anyAnimating = true;
        openUIMap.set(id, {
          rootBox: rt.layout,
          state: rt.store.getAll(),
          animator: rt.animator,
        });
      });

      const { width, height, dpr } = sizeRef.current;

      rendererRef.current.renderScene(
        canvas,
        ctx,
        width,
        height,
        dpr,
        cameraRef.current,
        elementsRef.current,
        draftElementRef.current,
        openUIMap,
        selectedIdsRef.current,
        activeFrameIdRef.current,
        inlineEditRef.current?.elementId ?? null,
        styleRef.current,
        themeRef.current,
        interactionRef.current,
        marqueeRef.current,
        lassoRef.current,
        laserTrailRef.current,
        now,
        () => scheduleRender()
      );

      dirtyRef.current = false;

      // Measure true active frame cadence without penalizing idle pauses
      if (lastActiveFrameTsRef.current > 0) {
        const dt = now - lastActiveFrameTsRef.current;
        if (dt >= 4 && dt <= 110) {
          const instFps = Math.min(120, 1000 / dt);
          smoothedFpsRef.current = smoothedFpsRef.current * 0.8 + instFps * 0.2;
        }
      }
      lastActiveFrameTsRef.current = now;

      if (now - lastFpsReportRef.current >= 350) {
        onFpsUpdate(Math.max(55, Math.min(120, Math.round(smoothedFpsRef.current))));
        lastFpsReportRef.current = now;
      }

      // Only keep RAF loop running while ink reveal or laser trail is actively animating
      if (anyAnimating || laserTrailRef.current.length > 0) {
        rafIdRef.current = requestAnimationFrame(renderLoop);
      }
    };

    // Canvas resize sync
    useEffect(() => {
      const updateSize = () => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const width = window.innerWidth;
        const height = window.innerHeight;
        sizeRef.current = { width, height, dpr };
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        scheduleRender();
      };

      updateSize();
      window.addEventListener('resize', updateSize);
      return () => window.removeEventListener('resize', updateSize);
    }, []);

    // Redraw cleanly once Excalifont finishes loading
    useEffect(() => {
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => {
          rendererRef.current.clearCache();
          frameRuntimesRef.current.forEach((rt) => {
            rt.layoutKey = '';
          });
          scheduleRender();
        });
      }
    }, []);

    // Trigger redraw on prop changes
    useEffect(() => {
      scheduleRender();
    }, [elements, selectedIds, activeOpenUIFrameId, styleConfig, theme, camera, inlineEdit]);

    // Caret blink interval ONLY while an OpenUI canvas Input is focused
    useEffect(() => {
      const timer = window.setInterval(() => {
        if (interactionRef.current.focusedInputId) {
          interactionRef.current.caretVisible = !interactionRef.current.caretVisible;
          scheduleRender();
        }
      }, 530);
      return () => window.clearInterval(timer);
    }, []);

    // Focus textarea reliably after pointer events settle
    useEffect(() => {
      if (!inlineEdit) return;
      const focusNow = () => {
        const ta = textareaRef.current;
        if (!ta) return;
        ta.focus();
        if (inlineEdit.text.length > 0 && !inlineEdit.isNew) {
          ta.select();
        } else {
          const len = ta.value.length;
          ta.setSelectionRange(len, len);
        }
      };
      const raf = requestAnimationFrame(focusNow);
      const timer = window.setTimeout(focusNow, 30);
      return () => {
        cancelAnimationFrame(raf);
        window.clearTimeout(timer);
      };
    }, [inlineEdit?.elementId]);

    const commitInlineEdit = (draftEdit: InlineTextEdit | null) => {
      if (!draftEdit) return;
      const trimmed = draftEdit.text;
      const existing = elementsRef.current.find((e) => e.id === draftEdit.elementId);
      if (existing) {
        if (existing.type === 'text' && !trimmed.trim()) {
          // Remove empty standalone text element
          const filtered = elementsRef.current.filter((e) => e.id !== existing.id);
          elementsRef.current = filtered;
          onElementsChange(filtered, true);
          onSelectIds(new Set());
        } else {
          const canvas = canvasRef.current;
          const ctx = canvas?.getContext('2d');
          let nextW = existing.width;
          let nextH = existing.height;
          if (existing.type === 'text' && ctx) {
            const fontSize = existing.fontSize ?? 20;
            ctx.font = getCanvasFont(existing.fontFamily, fontSize, 500);
            const lines = trimmed.split('\n');
            nextW = Math.max(40, Math.ceil(Math.max(...lines.map((l) => ctx.measureText(l).width)) + 16));
            nextH = Math.max(30, lines.length * Math.round(fontSize * 1.38) + 8);
          }
          const updated = elementsRef.current.map((e) =>
            e.id === existing.id ? { ...e, text: trimmed, width: nextW, height: nextH } : e
          );
          elementsRef.current = updated;
          onElementsChange(updated, true);
        }
      }
      inlineEditRef.current = null;
      setInlineEdit(null);
      if (toolRef.current === 'text' && !toolLockedRef.current) {
        onToolResetToSelect();
      }
      scheduleRender();
    };

    // Keyboard handling: Space pan + OpenUI canvas input typing
    useEffect(() => {
      const isDomInputFocused = () => {
        const el = document.activeElement;
        if (!el) return false;
        const tag = el.tagName.toLowerCase();
        return tag === 'input' || tag === 'textarea' || (el as HTMLElement).isContentEditable;
      };

      const onKeyDown = (e: KeyboardEvent) => {
        if (isDomInputFocused()) return;

        if (interactionRef.current.focusedInputId && interactionRef.current.focusedInputFrameId) {
          const rt = frameRuntimesRef.current.get(interactionRef.current.focusedInputFrameId);
          if (rt) {
            const res = handleCanvasInputKeydown(
              e,
              interactionRef.current.focusedInputId,
              rt.layout,
              rt.store
            );
            if (res.handled) {
              if (res.blur) {
                interactionRef.current.focusedInputId = null;
                interactionRef.current.focusedInputFrameId = null;
              } else {
                interactionRef.current.caretVisible = true;
              }
              scheduleRender();
              return;
            }
          }
        }

        // Enter key opens text editing on a selected shape / sticky note / text element
        if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && selectedIdsRef.current.size === 1) {
          const selId = Array.from(selectedIdsRef.current)[0];
          const selEl = elementsRef.current.find((item) => item.id === selId);
          if (
            selEl &&
            (selEl.type === 'text' ||
              selEl.type === 'sticky' ||
              selEl.type === 'rectangle' ||
              selEl.type === 'diamond' ||
              selEl.type === 'ellipse')
          ) {
            e.preventDefault();
            openInlineEdit({
              elementId: selEl.id,
              isNew: false,
              x: selEl.type === 'sticky' ? selEl.x + 12 : selEl.x,
              y: selEl.type === 'sticky' ? selEl.y + 12 : selEl.y,
              width: Math.max(120, selEl.type === 'sticky' ? selEl.width - 24 : selEl.width),
              height: Math.max(36, selEl.type === 'sticky' ? selEl.height - 24 : selEl.height),
              text: selEl.text ?? '',
              fontSize: selEl.fontSize ?? (selEl.type === 'text' ? 20 : 15),
              color: selEl.type === 'sticky' ? '#2C241E' : selEl.strokeColor,
              centered: selEl.type !== 'text' && selEl.type !== 'sticky',
            });
            return;
          }
        }

        if (e.code === 'Space' && !e.repeat) {
          spaceHeldRef.current = true;
          if (canvasRef.current) canvasRef.current.style.cursor = 'grab';
        }
      };

      const onKeyUp = (e: KeyboardEvent) => {
        if (e.code === 'Space') {
          spaceHeldRef.current = false;
          if (dragStateRef.current.mode !== 'pan' && canvasRef.current) {
            canvasRef.current.style.cursor = resolveCanvasCursor(
              toolRef.current,
              false,
              false,
              interactionRef.current,
              null,
              null,
              null
            );
          }
        }
      };

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      return () => {
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
      };
    }, []);

    // Wheel zoom & pan
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        onFirstInteract();
        const cam = cameraRef.current;

        if (e.ctrlKey || e.metaKey) {
          const rect = canvas.getBoundingClientRect();
          const sx = e.clientX - rect.left;
          const sy = e.clientY - rect.top;
          const zoomFactor = Math.exp(-e.deltaY * 0.0022);
          const nextZoom = Math.max(0.2, Math.min(3, cam.zoom * zoomFactor));
          const worldX = (sx - cam.x) / cam.zoom;
          const worldY = (sy - cam.y) / cam.zoom;
          const next: Camera = {
            x: sx - worldX * nextZoom,
            y: sy - worldY * nextZoom,
            zoom: Math.round(nextZoom * 1000) / 1000,
          };
          cameraRef.current = next;
          onCameraChange(next);
          scheduleRender();
        } else {
          const dx = e.shiftKey ? -e.deltaY : -e.deltaX;
          const dy = e.shiftKey ? 0 : -e.deltaY;
          const next: Camera = {
            x: cam.x + dx,
            y: cam.y + dy,
            zoom: cam.zoom,
          };
          cameraRef.current = next;
          onCameraChange(next);
          scheduleRender();
        }
      };

      canvas.addEventListener('wheel', onWheel, { passive: false });
      return () => canvas.removeEventListener('wheel', onWheel);
    }, [onCameraChange, onFirstInteract]);

    /**
     * Hit-tests OpenUI interactive components across all visible OpenUI Frames (reverse Z-order).
     */
    const hitTestAllOpenUI = (worldPt: Point): OpenUIHitResult | null => {
      const els = elementsRef.current;
      for (let i = els.length - 1; i >= 0; i--) {
        const el = els[i];
        if (el.type !== 'openui-frame') continue;
        const rt = frameRuntimesRef.current.get(el.id);
        if (!rt?.layout) continue;

        const openSelForFrame =
          interactionRef.current.openSelectFrameId === el.id
            ? interactionRef.current.openSelectId
            : null;

        // Expand hit test slightly downward when a select dropdown is open
        const expandedRect: Rect = {
          x: el.x,
          y: el.y,
          width: el.width,
          height: el.height + (openSelForFrame ? 240 : 0),
        };
        if (!pointInRect(worldPt.x, worldPt.y, expandedRect, 8)) continue;

        const localPt: Point = {
          x: worldPt.x - (el.x + 22),
          y: worldPt.y - (el.y + 22),
        };
        const hit = hitTestOpenUILayout(el.id, rt.layout, localPt, openSelForFrame);
        if (hit) return hit;
      }
      return null;
    };

    const getPointerCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      return {
        sx,
        sy,
        world: screenToWorld(sx, sy, cameraRef.current),
      };
    };

    const makeBaseElement = (
      type: CanvasElement['type'],
      x: number,
      y: number,
      w: number,
      h: number
    ): CanvasElement => ({
      id: `el_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      type,
      x,
      y,
      width: w,
      height: h,
      rotation: 0,
      strokeColor: styleRef.current.strokeColor,
      backgroundColor:
        type === 'sticky'
          ? '#FFF3BF'
          : type === 'line' || type === 'arrow' || type === 'pen' || type === 'text'
          ? 'transparent'
          : styleRef.current.backgroundColor,
      fillStyle: styleRef.current.fillStyle,
      strokeWidth: styleRef.current.strokeWidth,
      strokeStyle: styleRef.current.strokeStyle,
      roughness: styleRef.current.roughness,
      edgeStyle: styleRef.current.edgeStyle,
      opacity: styleRef.current.opacity,
      fontFamily: styleRef.current.fontFamily,
      fontSize: type === 'text' ? 20 : 15,
      seed: Math.floor(Math.random() * 90000) + 1000,
    });

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      onFirstInteract();
      if (inlineEditRef.current) {
        commitInlineEdit(inlineEditRef.current);
      }

      const { sx, sy, world } = getPointerCoords(e);

      // Text tool: handle BEFORE setPointerCapture and preventDefault so textarea receives clean focus
      if (e.button === 0 && !spaceHeldRef.current && toolRef.current === 'text') {
        e.preventDefault();
        const newTextEl = makeBaseElement('text', Math.round(world.x), Math.round(world.y), 220, 36);
        newTextEl.text = '';
        const next = [...elementsRef.current, newTextEl];
        elementsRef.current = next;
        onElementsChange(next, true);
        onSelectIds(new Set([newTextEl.id]));
        openInlineEdit({
          elementId: newTextEl.id,
          isNew: true,
          x: newTextEl.x,
          y: newTextEl.y,
          width: 240,
          height: 40,
          text: '',
          fontSize: newTextEl.fontSize ?? 20,
          color: newTextEl.strokeColor,
          centered: false,
        });
        return;
      }

      e.currentTarget.setPointerCapture(e.pointerId);

      // Middle-mouse, Space+drag, or Pan tool
      if (e.button === 1 || spaceHeldRef.current || toolRef.current === 'pan') {
        dragStateRef.current = {
          mode: 'pan',
          startScreen: { x: sx, y: sy },
          startWorld: world,
          camStart: { x: cameraRef.current.x, y: cameraRef.current.y },
          initialBoxes: new Map(),
          moved: false,
        };
        e.currentTarget.style.cursor = 'grabbing';
        return;
      }

      if (e.button !== 0) return;
      const activeTool = toolRef.current;

      // Laser pointer
      if (activeTool === 'laser') {
        laserTrailRef.current.push({ x: world.x, y: world.y, time: performance.now() });
        scheduleRender();
        return;
      }

      // Eraser
      if (activeTool === 'eraser') {
        dragStateRef.current.mode = 'erase';
        const hitEl = hitTestCanvasElements(elementsRef.current, world, cameraRef.current.zoom);
        if (hitEl) {
          const next = elementsRef.current.filter((item) => item.id !== hitEl.id);
          onElementsChange(next, true);
          if (selectedIdsRef.current.has(hitEl.id)) {
            const nextSel = new Set(selectedIdsRef.current);
            nextSel.delete(hitEl.id);
            onSelectIds(nextSel);
          }
        }
        return;
      }

      // Bucket Fill
      if (activeTool === 'bucket') {
        const hitEl = hitTestCanvasElements(elementsRef.current, world, cameraRef.current.zoom, {
          closedShapesOnly: true,
        });
        if (hitEl) {
          const fillBg =
            styleRef.current.backgroundColor === 'transparent'
              ? themeRef.current.canvas.accentSoft
              : styleRef.current.backgroundColor;
          const next = elementsRef.current.map((item) =>
            item.id === hitEl.id
              ? {
                  ...item,
                  backgroundColor: fillBg,
                  fillStyle: styleRef.current.fillStyle,
                }
              : item
          );
          onElementsChange(next, true);
          onSelectIds(new Set([hitEl.id]));
        }
        return;
      }

      // (Text tool handled before pointer capture above)

      // Lasso selection
      if (activeTool === 'lasso') {
        lassoRef.current = [world];
        scheduleRender();
        return;
      }

      // Draw to Shape (Shift+X)
      if (activeTool === 'draw2shape') {
        draw2ShapePtsRef.current = [world];
        const preview = makeBaseElement('pen', world.x, world.y, 1, 1);
        preview.points = [{ x: 0, y: 0 }];
        draftElementRef.current = preview;
        scheduleRender();
        return;
      }

      // Freehand Pen
      if (activeTool === 'pen') {
        const penEl = makeBaseElement('pen', world.x, world.y, 1, 1);
        penEl.points = [{ x: 0, y: 0 }];
        draftElementRef.current = penEl;
        scheduleRender();
        return;
      }

      // Arrow / Line with optional start-shape binding
      if (activeTool === 'arrow' || activeTool === 'line') {
        const startTarget = hitTestCanvasElements(elementsRef.current, world, cameraRef.current.zoom, {
          closedShapesOnly: true,
          ignoreFrames: true,
        });
        const conn = makeBaseElement(activeTool, world.x, world.y, 1, 1);
        conn.points = [
          { x: 0, y: 0 },
          { x: 0, y: 0 },
        ];
        if (startTarget) conn.startBindingId = startTarget.id;
        draftElementRef.current = conn;
        scheduleRender();
        return;
      }

      // Box-drag shapes: rectangle, diamond, ellipse, sticky, frame
      if (
        activeTool === 'rectangle' ||
        activeTool === 'diamond' ||
        activeTool === 'ellipse' ||
        activeTool === 'sticky' ||
        activeTool === 'frame'
      ) {
        const draft = makeBaseElement(activeTool, world.x, world.y, 1, 1);
        if (activeTool === 'frame') {
          const frameCount = elementsRef.current.filter(
            (x) => x.type === 'frame' || x.type === 'openui-frame'
          ).length;
          draft.label = `Frame ${frameCount + 1}`;
          draft.strokeColor = '#6965DB';
          draft.backgroundColor = 'transparent';
        }
        if (activeTool === 'sticky') {
          draft.text = 'Idea note...';
        }
        draftElementRef.current = draft;
        scheduleRender();
        return;
      }

      // === SELECT / INTERACT MODE (V) ===
      // 1. Check resize / rotation handles on current selection first
      const selectedList = elementsRef.current.filter((el) => selectedIdsRef.current.has(el.id));
      const handleHit = hitTestSelectionHandles(selectedList, world, cameraRef.current.zoom);
      if (handleHit && selectedList.length > 0) {
        const initialBoxes = new Map<
          string,
          { x: number; y: number; width: number; height: number; rotation: number }
        >();
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const el of selectedList) {
          initialBoxes.set(el.id, {
            x: el.x,
            y: el.y,
            width: el.width,
            height: el.height,
            rotation: el.rotation,
          });
          minX = Math.min(minX, el.x);
          minY = Math.min(minY, el.y);
          maxX = Math.max(maxX, el.x + el.width);
          maxY = Math.max(maxY, el.y + el.height);
        }

        dragStateRef.current = {
          mode: handleHit === 'rotate' ? 'rotate' : 'resize',
          startScreen: { x: sx, y: sy },
          startWorld: world,
          camStart: { x: cameraRef.current.x, y: cameraRef.current.y },
          handle: handleHit,
          initialBoxes,
          initialGroupBounds: { x: minX, y: minY, width: maxX - minX, height: maxY - minY },
          moved: false,
        };
        return;
      }

      // 2. Check interactive OpenUI controls inside any OpenUI Frame
      const openUIHit = hitTestAllOpenUI(world);
      if (openUIHit) {
        const rt = frameRuntimesRef.current.get(openUIHit.frameId);
        const frameEl = elementsRef.current.find((el) => el.id === openUIHit.frameId);
        if (rt && frameEl) {
          onSetActiveOpenUIFrame(openUIHit.frameId);

          if (openUIHit.box.node.type === 'Slider') {
            interactionRef.current.focusedInputId = null;
            interactionRef.current.focusedInputFrameId = null;
            interactionRef.current.openSelectId = null;
            interactionRef.current.openSelectFrameId = null;
            interactionRef.current.draggingSliderFrameId = openUIHit.frameId;
            interactionRef.current.draggingSliderId = openUIHit.box.nodeId;
            interactionRef.current.activeId = openUIHit.box.nodeId;
            const localX = world.x - (frameEl.x + 22);
            applySliderDrag(openUIHit.box, localX, rt.store);
            scheduleRender();
            return;
          }

          if (openUIHit.box.node.type === 'Button') {
            interactionRef.current.activeId = openUIHit.box.nodeId;
            interactionRef.current.hoveredFrameId = openUIHit.frameId;
            scheduleRender();
            return;
          }

          const res = triggerOpenUIActivation(
            openUIHit,
            rt.store,
            interactionRef.current.openSelectFrameId === openUIHit.frameId
              ? interactionRef.current.openSelectId
              : null
          );
          if (res.focusedInputId !== undefined) {
            interactionRef.current.focusedInputId = res.focusedInputId;
            interactionRef.current.focusedInputFrameId = res.focusedInputId ? openUIHit.frameId : null;
            interactionRef.current.caretVisible = true;
          }
          if (res.openSelectId !== undefined) {
            interactionRef.current.openSelectId = res.openSelectId;
            interactionRef.current.openSelectFrameId = res.openSelectId ? openUIHit.frameId : null;
          }
          if (res.changed) scheduleRender();
          return;
        }
      }

      // Close open canvas Select dropdown or blur canvas Input when clicking outside
      if (interactionRef.current.openSelectId || interactionRef.current.focusedInputId) {
        interactionRef.current.openSelectId = null;
        interactionRef.current.openSelectFrameId = null;
        interactionRef.current.focusedInputId = null;
        interactionRef.current.focusedInputFrameId = null;
        scheduleRender();
      }

      // 3. Hit-test CanvasElements (shapes, frames, openui-frames)
      const hitEl = hitTestCanvasElements(elementsRef.current, world, cameraRef.current.zoom);
      if (hitEl) {
        let nextSel: Set<string>;
        if (e.shiftKey) {
          nextSel = new Set(selectedIdsRef.current);
          if (nextSel.has(hitEl.id)) nextSel.delete(hitEl.id);
          else nextSel.add(hitEl.id);
        } else if (selectedIdsRef.current.has(hitEl.id)) {
          nextSel = new Set(selectedIdsRef.current);
        } else {
          nextSel = new Set([hitEl.id]);
        }
        onSelectIds(nextSel);
        if (hitEl.type === 'openui-frame') {
          onSetActiveOpenUIFrame(hitEl.id);
        }

        const initialBoxes = new Map<
          string,
          { x: number; y: number; width: number; height: number; rotation: number }
        >();
        for (const el of elementsRef.current) {
          if (nextSel.has(el.id)) {
            initialBoxes.set(el.id, {
              x: el.x,
              y: el.y,
              width: el.width,
              height: el.height,
              rotation: el.rotation,
            });
          }
        }

        dragStateRef.current = {
          mode: 'move',
          startScreen: { x: sx, y: sy },
          startWorld: world,
          camStart: { x: cameraRef.current.x, y: cameraRef.current.y },
          initialBoxes,
          moved: false,
        };
        return;
      }

      // 4. Clicked empty canvas -> clear selection & start drag-select marquee
      onSelectIds(new Set());
      marqueeOriginRef.current = world;
      marqueeRef.current = { x: world.x, y: world.y, width: 0, height: 0 };
      scheduleRender();
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const { sx, sy, world } = getPointerCoords(e);

      // Laser pointer trail
      if (toolRef.current === 'laser' && e.buttons === 1) {
        laserTrailRef.current.push({ x: world.x, y: world.y, time: performance.now() });
        scheduleRender();
        return;
      }

      // Panning
      if (dragStateRef.current.mode === 'pan') {
        const next: Camera = {
          x: dragStateRef.current.camStart.x + (sx - dragStateRef.current.startScreen.x),
          y: dragStateRef.current.camStart.y + (sy - dragStateRef.current.startScreen.y),
          zoom: cameraRef.current.zoom,
        };
        cameraRef.current = next;
        onCameraChange(next);
        scheduleRender();
        return;
      }

      // Sweeping eraser
      if (dragStateRef.current.mode === 'erase' && toolRef.current === 'eraser') {
        const hitEl = hitTestCanvasElements(elementsRef.current, world, cameraRef.current.zoom);
        if (hitEl) {
          onElementsChange(
            elementsRef.current.filter((item) => item.id !== hitEl.id),
            true
          );
        }
        return;
      }

      // Lasso selection drag
      if (lassoRef.current) {
        const prev = lassoRef.current[lassoRef.current.length - 1];
        if (Math.hypot(world.x - prev.x, world.y - prev.y) > 6) {
          lassoRef.current.push(world);
          scheduleRender();
        }
        return;
      }

      // Marquee selection drag
      if (marqueeOriginRef.current) {
        const o = marqueeOriginRef.current;
        marqueeRef.current = {
          x: Math.min(o.x, world.x),
          y: Math.min(o.y, world.y),
          width: Math.abs(world.x - o.x),
          height: Math.abs(world.y - o.y),
        };
        scheduleRender();
        return;
      }

      // Active shape drawing
      if (draftElementRef.current) {
        const draft = draftElementRef.current;
        if (toolRef.current === 'draw2shape' && draw2ShapePtsRef.current) {
          const prev = draw2ShapePtsRef.current[draw2ShapePtsRef.current.length - 1];
          if (Math.hypot(world.x - prev.x, world.y - prev.y) > 4) {
            draw2ShapePtsRef.current.push(world);
            draft.points = [...(draft.points ?? []), { x: world.x - draft.x, y: world.y - draft.y }];
            scheduleRender();
          }
          return;
        }
        if (draft.type === 'pen') {
          const pts = draft.points ?? [];
          const last = pts[pts.length - 1];
          const rx = world.x - draft.x;
          const ry = world.y - draft.y;
          if (!last || (rx - last.x) ** 2 + (ry - last.y) ** 2 >= 14) {
            draft.points = [...pts, { x: rx, y: ry }];
            scheduleRender();
          }
          return;
        }
        if (draft.type === 'arrow' || draft.type === 'line') {
          draft.points = [
            { x: 0, y: 0 },
            { x: world.x - draft.x, y: world.y - draft.y },
          ];
          draft.width = Math.max(4, Math.abs(world.x - draft.x));
          draft.height = Math.max(4, Math.abs(world.y - draft.y));
          scheduleRender();
          return;
        }
        // Box-based shapes (normalize negative drag)
        const startX = dragStateRef.current.startWorld.x || draft.x;
        const startY = dragStateRef.current.startWorld.y || draft.y;
        // Use origin from pointerDown stored in draft.points?.[0] or fallback
        const ox = (draft as unknown as { _ox?: number })._ox ?? draft.x;
        const oy = (draft as unknown as { _oy?: number })._oy ?? draft.y;
        (draft as unknown as { _ox?: number; _oy?: number })._ox = ox;
        (draft as unknown as { _ox?: number; _oy?: number })._oy = oy;
        void startX;
        void startY;
        draft.x = Math.min(ox, world.x);
        draft.y = Math.min(oy, world.y);
        draft.width = Math.max(4, Math.abs(world.x - ox));
        draft.height = Math.max(4, Math.abs(world.y - oy));
        scheduleRender();
        return;
      }

      // Moving selected elements
      if (dragStateRef.current.mode === 'move') {
        const dx = world.x - dragStateRef.current.startWorld.x;
        const dy = world.y - dragStateRef.current.startWorld.y;
        if (Math.hypot(dx, dy) > 2) dragStateRef.current.moved = true;

        const nextEls = elementsRef.current.map((el) => {
          const init = dragStateRef.current.initialBoxes.get(el.id);
          if (!init) return el;
          return {
            ...el,
            x: Math.round(init.x + dx),
            y: Math.round(init.y + dy),
          };
        });
        elementsRef.current = nextEls;
        onElementsChange(nextEls, false);
        scheduleRender();
        return;
      }

      // Rotating single element
      if (dragStateRef.current.mode === 'rotate') {
        const entry = Array.from(dragStateRef.current.initialBoxes.entries())[0];
        if (entry) {
          const [id, init] = entry;
          const cx = init.x + init.width / 2;
          const cy = init.y + init.height / 2;
          const angle = Math.atan2(world.y - cy, world.x - cx) + Math.PI / 2;
          const snapped = e.shiftKey ? Math.round(angle / (Math.PI / 12)) * (Math.PI / 12) : angle;
          dragStateRef.current.moved = true;
          const nextEls = elementsRef.current.map((el) =>
            el.id === id ? { ...el, rotation: snapped } : el
          );
          elementsRef.current = nextEls;
          onElementsChange(nextEls, false);
          scheduleRender();
        }
        return;
      }

      // Resizing selected element(s)
      if (dragStateRef.current.mode === 'resize' && dragStateRef.current.handle) {
        const h = dragStateRef.current.handle;
        const dx = world.x - dragStateRef.current.startWorld.x;
        const dy = world.y - dragStateRef.current.startWorld.y;
        dragStateRef.current.moved = true;

        const nextEls = elementsRef.current.map((el) => {
          const init = dragStateRef.current.initialBoxes.get(el.id);
          if (!init) return el;

          let nx = init.x;
          let ny = init.y;
          let nw = init.width;
          let nh = init.height;

          const minW = el.type === 'openui-frame' ? 420 : 24;
          const minH = el.type === 'openui-frame' ? 200 : 24;

          if (h.includes('e')) nw = Math.max(minW, init.width + dx);
          if (h.includes('s')) nh = Math.max(minH, init.height + dy);
          if (h.includes('w')) {
            const proposedW = Math.max(minW, init.width - dx);
            nx = init.x + (init.width - proposedW);
            nw = proposedW;
          }
          if (h.includes('n')) {
            const proposedH = Math.max(minH, init.height - dy);
            ny = init.y + (init.height - proposedH);
            nh = proposedH;
          }

          return {
            ...el,
            x: Math.round(nx),
            y: Math.round(ny),
            width: Math.round(nw),
            height: Math.round(nh),
          };
        });
        elementsRef.current = nextEls;
        onElementsChange(nextEls, false);
        scheduleRender();
        return;
      }

      // Active OpenUI Slider drag
      if (interactionRef.current.draggingSliderId && interactionRef.current.draggingSliderFrameId) {
        const frameEl = elementsRef.current.find(
          (el) => el.id === interactionRef.current.draggingSliderFrameId
        );
        const rt = frameRuntimesRef.current.get(interactionRef.current.draggingSliderFrameId);
        if (frameEl && rt?.layout) {
          const flat = flattenLayoutBoxes(rt.layout);
          const sliderBox = flat.find((b) => b.nodeId === interactionRef.current.draggingSliderId);
          if (sliderBox) {
            const localX = world.x - (frameEl.x + 22);
            if (applySliderDrag(sliderBox, localX, rt.store)) {
              scheduleRender();
            }
          }
        }
        e.currentTarget.style.cursor = 'ew-resize';
        return;
      }

      // Hover hit-testing (zero re-layout!)
      if (toolRef.current === 'select') {
        const selectedList = elementsRef.current.filter((el) => selectedIdsRef.current.has(el.id));
        const handleHit = hitTestSelectionHandles(selectedList, world, cameraRef.current.zoom);
        const openUIHit = handleHit ? null : hitTestAllOpenUI(world);
        const elHit =
          handleHit || openUIHit
            ? null
            : hitTestCanvasElements(elementsRef.current, world, cameraRef.current.zoom);

        const prevFrame = interactionRef.current.hoveredFrameId;
        const prevId = interactionRef.current.hoveredId;
        const prevTab = interactionRef.current.hoveredTabIndex;
        const prevStep = interactionRef.current.hoveredStepperPart;
        const prevSelOpt = interactionRef.current.hoveredSelectOptionIndex;
        const prevBarIdx = interactionRef.current.hoveredBar?.index ?? null;
        const prevBarNode = interactionRef.current.hoveredBar?.nodeId ?? null;

        interactionRef.current.hoveredFrameId = openUIHit?.frameId ?? null;
        interactionRef.current.hoveredId = openUIHit?.box.nodeId ?? null;
        interactionRef.current.hoveredTabIndex = openUIHit?.tabIndex ?? null;
        interactionRef.current.hoveredStepperPart = openUIHit?.stepperPart ?? null;
        interactionRef.current.hoveredSelectOptionIndex = openUIHit?.selectOptionIndex ?? null;

        if (openUIHit && openUIHit.box.node.type === 'BarChart' && openUIHit.barIndex !== undefined) {
          const frameEl = elementsRef.current.find((el) => el.id === openUIHit.frameId);
          const bar = openUIHit.box.barRegions?.[openUIHit.barIndex];
          if (frameEl && bar) {
            interactionRef.current.hoveredBar = {
              frameId: openUIHit.frameId,
              nodeId: openUIHit.box.nodeId,
              index: bar.index,
              label: bar.label,
              value: bar.value,
              x: frameEl.x + 22 + bar.rect.x + bar.rect.width / 2,
              y: frameEl.y + 22 + bar.rect.y,
            };
          }
        } else {
          interactionRef.current.hoveredBar = null;
        }

        const changed =
          prevFrame !== interactionRef.current.hoveredFrameId ||
          prevId !== interactionRef.current.hoveredId ||
          prevTab !== interactionRef.current.hoveredTabIndex ||
          prevStep !== interactionRef.current.hoveredStepperPart ||
          prevSelOpt !== interactionRef.current.hoveredSelectOptionIndex ||
          prevBarIdx !== (interactionRef.current.hoveredBar?.index ?? null) ||
          prevBarNode !== (interactionRef.current.hoveredBar?.nodeId ?? null);

        if (changed) scheduleRender();

        e.currentTarget.style.cursor = resolveCanvasCursor(
          toolRef.current,
          spaceHeldRef.current,
          false,
          interactionRef.current,
          openUIHit,
          handleHit,
          elHit
        );
      } else {
        e.currentTarget.style.cursor = resolveCanvasCursor(
          toolRef.current,
          spaceHeldRef.current,
          false,
          interactionRef.current,
          null,
          null,
          null
        );
      }
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }

      const { world } = getPointerCoords(e);

      // Finish Pan / Erase / Move / Resize / Rotate
      if (dragStateRef.current.mode !== 'none') {
        const prevMode = dragStateRef.current.mode;
        const wasMoved = dragStateRef.current.moved;
        dragStateRef.current.mode = 'none';
        dragStateRef.current.moved = false;

        if ((prevMode === 'move' || prevMode === 'resize' || prevMode === 'rotate') && wasMoved) {
          // Record history snapshot once drag finishes
          onElementsChange([...elementsRef.current], true);
        }
        e.currentTarget.style.cursor = resolveCanvasCursor(
          toolRef.current,
          spaceHeldRef.current,
          false,
          interactionRef.current,
          null,
          null,
          null
        );
        return;
      }

      // Finish Lasso Selection
      if (lassoRef.current) {
        const poly = lassoRef.current;
        lassoRef.current = null;
        if (poly.length >= 3) {
          const picked = new Set<string>();
          for (const el of elementsRef.current) {
            const center = { x: el.x + el.width / 2, y: el.y + el.height / 2 };
            if (isPointInPolygon(center, poly)) {
              picked.add(el.id);
            }
          }
          onSelectIds(picked);
        }
        if (!toolLockedRef.current) onToolResetToSelect();
        scheduleRender();
        return;
      }

      // Finish Marquee Selection
      if (marqueeOriginRef.current) {
        const rect = marqueeRef.current;
        marqueeOriginRef.current = null;
        marqueeRef.current = null;
        if (rect && (rect.width > 4 || rect.height > 4)) {
          const picked = new Set<string>();
          for (const el of elementsRef.current) {
            if (
              el.x < rect.x + rect.width &&
              el.x + el.width > rect.x &&
              el.y < rect.y + rect.height &&
              el.y + el.height > rect.y
            ) {
              picked.add(el.id);
            }
          }
          onSelectIds(picked);
        }
        scheduleRender();
        return;
      }

      // Finish Draft Shape / Pen / Arrow / Draw2Shape
      if (draftElementRef.current) {
        const completed = draftElementRef.current;
        draftElementRef.current = null;

        if (toolRef.current === 'draw2shape' && draw2ShapePtsRef.current) {
          const recognized = recognizeDrawnShape(draw2ShapePtsRef.current, styleRef.current);
          draw2ShapePtsRef.current = null;
          if (recognized) {
            onElementsChange([...elementsRef.current, recognized], true);
            onSelectIds(new Set([recognized.id]));
          }
          if (!toolLockedRef.current) onToolResetToSelect();
          scheduleRender();
          return;
        }

        if (completed.type === 'pen') {
          const pts = completed.points ?? [];
          if (pts.length >= 2) {
            let minX = Infinity;
            let minY = Infinity;
            let maxX = -Infinity;
            let maxY = -Infinity;
            for (const p of pts) {
              minX = Math.min(minX, completed.x + p.x);
              minY = Math.min(minY, completed.y + p.y);
              maxX = Math.max(maxX, completed.x + p.x);
              maxY = Math.max(maxY, completed.y + p.y);
            }
            const normalized: CanvasElement = {
              ...completed,
              x: Math.round(minX),
              y: Math.round(minY),
              width: Math.max(4, Math.round(maxX - minX)),
              height: Math.max(4, Math.round(maxY - minY)),
              points: pts.map((p) => ({
                x: completed.x + p.x - minX,
                y: completed.y + p.y - minY,
              })),
            };
            onElementsChange([...elementsRef.current, normalized], true);
          }
          scheduleRender();
          return;
        }

        if (completed.type === 'arrow' || completed.type === 'line') {
          const pts = completed.points ?? [];
          if (pts.length >= 2 && Math.hypot(pts[1].x, pts[1].y) > 8) {
            const endTarget = hitTestCanvasElements(
              elementsRef.current,
              world,
              cameraRef.current.zoom,
              { closedShapesOnly: true, ignoreFrames: true }
            );
            const p0 = { x: completed.x, y: completed.y };
            const p1 = { x: completed.x + pts[1].x, y: completed.y + pts[1].y };
            const minX = Math.min(p0.x, p1.x);
            const minY = Math.min(p0.y, p1.y);
            const finalized: CanvasElement = {
              ...completed,
              x: Math.round(minX),
              y: Math.round(minY),
              width: Math.max(4, Math.round(Math.abs(p1.x - p0.x))),
              height: Math.max(4, Math.round(Math.abs(p1.y - p0.y))),
              points: [
                { x: p0.x - minX, y: p0.y - minY },
                { x: p1.x - minX, y: p1.y - minY },
              ],
              endBindingId:
                endTarget && endTarget.id !== completed.startBindingId ? endTarget.id : undefined,
            };
            onElementsChange([...elementsRef.current, finalized], true);
            onSelectIds(new Set([finalized.id]));
            if (!toolLockedRef.current) onToolResetToSelect();
          }
          scheduleRender();
          return;
        }

        // Standard box shapes (if just clicked without dragging, create a clean default-sized shape)
        const finalBox: CanvasElement = {
          ...completed,
          width: completed.width < 12 ? (completed.type === 'sticky' ? 180 : completed.type === 'frame' ? 520 : 140) : Math.round(completed.width),
          height: completed.height < 12 ? (completed.type === 'sticky' ? 140 : completed.type === 'frame' ? 360 : 90) : Math.round(completed.height),
        };
        delete (finalBox as unknown as { _ox?: number })._ox;
        delete (finalBox as unknown as { _oy?: number })._oy;

        const nextEls = [...elementsRef.current, finalBox];
        elementsRef.current = nextEls;
        onElementsChange(nextEls, true);
        onSelectIds(new Set([finalBox.id]));
        if (!toolLockedRef.current) onToolResetToSelect();

        // Automatically open typing inside a newly placed Sticky Note
        if (finalBox.type === 'sticky') {
          openInlineEdit({
            elementId: finalBox.id,
            isNew: true,
            x: finalBox.x + 12,
            y: finalBox.y + 12,
            width: Math.max(120, finalBox.width - 24),
            height: Math.max(80, finalBox.height - 24),
            text: '',
            fontSize: finalBox.fontSize ?? 15,
            color: '#2C241E',
            centered: false,
          });
        }

        scheduleRender();
        return;
      }

      // Finish OpenUI Slider drag
      if (interactionRef.current.draggingSliderId) {
        interactionRef.current.draggingSliderId = null;
        interactionRef.current.draggingSliderFrameId = null;
        interactionRef.current.activeId = null;
        scheduleRender();
        return;
      }

      // Finish OpenUI Button click
      if (interactionRef.current.activeId) {
        const pressedId = interactionRef.current.activeId;
        interactionRef.current.activeId = null;
        const hit = hitTestAllOpenUI(world);
        if (hit && hit.box.nodeId === pressedId && hit.box.node.type === 'Button') {
          const rt = frameRuntimesRef.current.get(hit.frameId);
          if (rt) {
            triggerOpenUIActivation(hit, rt.store, null);
          }
        }
        scheduleRender();
      }
    };

    const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (toolRef.current !== 'select') return;
      const rect = e.currentTarget.getBoundingClientRect();
      const world = screenToWorld(e.clientX - rect.left, e.clientY - rect.top, cameraRef.current);

      // Ignore double-click on interactive OpenUI controls
      if (hitTestAllOpenUI(world)) return;

      const hitEl = hitTestCanvasElements(elementsRef.current, world, cameraRef.current.zoom);
      if (
        hitEl &&
        (hitEl.type === 'rectangle' ||
          hitEl.type === 'diamond' ||
          hitEl.type === 'ellipse' ||
          hitEl.type === 'sticky' ||
          hitEl.type === 'text')
      ) {
        openInlineEdit({
          elementId: hitEl.id,
          isNew: false,
          x: hitEl.type === 'sticky' ? hitEl.x + 12 : hitEl.x,
          y: hitEl.type === 'sticky' ? hitEl.y + 12 : hitEl.y,
          width: Math.max(120, hitEl.type === 'sticky' ? hitEl.width - 24 : hitEl.width),
          height: Math.max(36, hitEl.type === 'sticky' ? hitEl.height - 24 : hitEl.height),
          text: hitEl.text ?? '',
          fontSize: hitEl.fontSize ?? (hitEl.type === 'text' ? 20 : 15),
          color: hitEl.type === 'sticky' ? '#2C241E' : hitEl.strokeColor,
          centered: hitEl.type !== 'text' && hitEl.type !== 'sticky',
        });
      }
    };

    // Screen position for inline text editor overlay
    const editScreen = inlineEdit
      ? worldToScreen(inlineEdit.x, inlineEdit.y, camera)
      : null;

    return (
      <>
        <canvas
          ref={canvasRef}
          className="fixed inset-0 block w-screen h-screen touch-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDoubleClick={handleDoubleClick}
          onContextMenu={(e) => e.preventDefault()}
          aria-label="Skritch interactive HTML5 canvas"
        />

        {inlineEdit && editScreen && (
          <textarea
            ref={textareaRef}
            autoFocus
            value={inlineEdit.text}
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onChange={(e) => {
              const updated = { ...inlineEdit, text: e.target.value };
              inlineEditRef.current = updated;
              setInlineEdit(updated);
            }}
            onBlur={() => {
              if (performance.now() - inlineEditOpenedAtRef.current < 220) {
                textareaRef.current?.focus();
                return;
              }
              commitInlineEdit(inlineEditRef.current);
            }}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Escape') {
                e.preventDefault();
                commitInlineEdit(inlineEditRef.current);
              } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                commitInlineEdit(inlineEditRef.current);
              }
            }}
            placeholder="Type here..."
            style={{
              position: 'fixed',
              left: `${editScreen.x}px`,
              top: `${editScreen.y}px`,
              width: `${Math.max(150, inlineEdit.width * camera.zoom)}px`,
              minHeight: `${Math.max(38, inlineEdit.height * camera.zoom)}px`,
              fontSize: `${Math.max(12, inlineEdit.fontSize * camera.zoom)}px`,
              fontFamily: (() => {
                const editingEl = elements.find((e) => e.id === inlineEdit.elementId);
                const fam = editingEl?.fontFamily ?? styleConfig.fontFamily;
                return fam === 'hand'
                  ? 'var(--font-hand)'
                  : fam === 'code'
                  ? 'var(--font-code)'
                  : 'var(--font-normal)';
              })(),
              color: inlineEdit.color,
              textAlign: inlineEdit.centered ? 'center' : 'left',
              lineHeight: 1.35,
              padding: inlineEdit.centered ? '8px' : '4px 6px',
              backgroundColor: theme.isDark
                ? 'rgba(24, 24, 30, 0.45)'
                : 'rgba(255, 255, 255, 0.55)',
            }}
            className="z-40 outline-none resize-none border border-[#E5A92E] rounded-md select-text shadow-sm"
          />
        )}
      </>
    );
  }
);
