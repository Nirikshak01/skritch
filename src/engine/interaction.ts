import {
  Camera,
  CanvasElement,
  InteractionState,
  LayoutBox,
  Point,
  Rect,
  ResizeHandle,
  ToolMode,
} from './types';
import { flattenLayoutBoxes } from './layout';
import { ReactiveStateStore, resolvePropNumber } from './state';
import { extractBindKey } from './renderer';

export function screenToWorld(screenX: number, screenY: number, camera: Camera): Point {
  return {
    x: (screenX - camera.x) / camera.zoom,
    y: (screenY - camera.y) / camera.zoom,
  };
}

export function worldToScreen(worldX: number, worldY: number, camera: Camera): Point {
  return {
    x: worldX * camera.zoom + camera.x,
    y: worldY * camera.zoom + camera.y,
  };
}

export function pointInRect(px: number, py: number, rect: Rect, pad = 0): boolean {
  return (
    px >= rect.x - pad &&
    px <= rect.x + rect.width + pad &&
    py >= rect.y - pad &&
    py <= rect.y + rect.height + pad
  );
}

const INTERACTIVE_TYPES = new Set([
  'Button',
  'Toggle',
  'Checkbox',
  'Slider',
  'Tabs',
  'Input',
  'BarChart',
  'Select',
  'Stepper',
]);

export interface OpenUIHitResult {
  frameId: string;
  box: LayoutBox;
  tabIndex?: number;
  barIndex?: number;
  stepperPart?: 'dec' | 'inc';
  selectOptionIndex?: number;
}

/**
 * Z-order reverse hit-test inside an OpenUI frame's local coordinate space.
 */
export function hitTestOpenUILayout(
  frameId: string,
  rootBox: LayoutBox | null,
  localPt: Point,
  openSelectId: string | null
): OpenUIHitResult | null {
  if (!rootBox) return null;
  const flat = flattenLayoutBoxes(rootBox);

  // 1. Highest priority: an currently open Select dropdown menu overlay
  if (openSelectId) {
    const selBox = flat.find((b) => b.nodeId === openSelectId);
    if (selBox?.selectOptions) {
      for (const opt of selBox.selectOptions) {
        if (pointInRect(localPt.x, localPt.y, opt.rect, 2)) {
          return { frameId, box: selBox, selectOptionIndex: opt.index };
        }
      }
    }
  }

  // 2. Standard reverse Z-order hit-testing
  for (let i = flat.length - 1; i >= 0; i--) {
    const box = flat[i];
    if (!INTERACTIVE_TYPES.has(box.node.type)) continue;

    if (box.node.type === 'BarChart' && box.barRegions) {
      for (const bar of box.barRegions) {
        if (pointInRect(localPt.x, localPt.y, bar.rect, 4)) {
          return { frameId, box, barIndex: bar.index };
        }
      }
      continue;
    }

    if (box.node.type === 'Tabs' && box.tabRegions) {
      for (const tab of box.tabRegions) {
        if (pointInRect(localPt.x, localPt.y, tab.rect, 2)) {
          return { frameId, box, tabIndex: tab.index };
        }
      }
    }

    if (box.node.type === 'Stepper' && box.stepperRegions) {
      if (pointInRect(localPt.x, localPt.y, box.stepperRegions.decRect, 3)) {
        return { frameId, box, stepperPart: 'dec' };
      }
      if (pointInRect(localPt.x, localPt.y, box.stepperRegions.incRect, 3)) {
        return { frameId, box, stepperPart: 'inc' };
      }
      continue;
    }

    if (box.node.type === 'Select' && box.selectTrigger) {
      if (pointInRect(localPt.x, localPt.y, box.selectTrigger, 2)) {
        return { frameId, box };
      }
      continue;
    }

    const pad = box.node.type === 'Slider' ? 6 : 2;
    if (pointInRect(localPt.x, localPt.y, box, pad)) {
      return { frameId, box };
    }
  }

  return null;
}

export function computeSliderValue(
  box: LayoutBox,
  localX: number,
  store: ReactiveStateStore
): number {
  const state = store.getAll();
  const min = resolvePropNumber(box.node.props.min, state, 0);
  const max = resolvePropNumber(box.node.props.max, state, 100);
  const step = resolvePropNumber(box.node.props.step, state, 1);

  const track = box.sliderTrack ?? {
    x: box.x + 6,
    y: box.y + 32,
    width: Math.max(40, box.width - 12),
    height: 16,
  };

  const ratio = Math.max(0, Math.min(1, (localX - track.x) / track.width));
  const raw = min + ratio * (max - min);
  const stepped = step > 0 ? Math.round((raw - min) / step) * step + min : raw;
  const clamped = Math.max(min, Math.min(max, stepped));
  return Math.round(clamped * 1000) / 1000;
}

export function applySliderDrag(
  box: LayoutBox,
  localX: number,
  store: ReactiveStateStore
): boolean {
  const bindKey = extractBindKey(box.node.props.bind);
  if (!bindKey) return false;
  const nextVal = computeSliderValue(box, localX, store);
  if (store.get(bindKey) !== nextVal) {
    store.set(bindKey, nextVal);
    return true;
  }
  return false;
}

export function triggerOpenUIActivation(
  hit: OpenUIHitResult,
  store: ReactiveStateStore,
  currentOpenSelectId: string | null
): {
  focusedInputId?: string | null;
  openSelectId?: string | null;
  changed: boolean;
} {
  const { box, tabIndex, stepperPart, selectOptionIndex } = hit;
  const node = box.node;

  switch (node.type) {
    case 'Button': {
      const action = typeof node.props.onClick === 'string' ? node.props.onClick : '';
      const changed = store.runAction(action);
      return { focusedInputId: null, openSelectId: null, changed };
    }

    case 'Toggle':
    case 'Checkbox': {
      const bindKey = extractBindKey(node.props.bind);
      let changed = false;
      if (bindKey) {
        store.toggle(bindKey);
        changed = true;
      }
      if (typeof node.props.onChange === 'string') {
        changed = store.runAction(node.props.onChange) || changed;
      }
      if (typeof node.props.onClick === 'string') {
        changed = store.runAction(node.props.onClick) || changed;
      }
      return { focusedInputId: null, openSelectId: null, changed };
    }

    case 'Tabs': {
      const bindKey = extractBindKey(node.props.bind);
      const region = tabIndex !== undefined ? box.tabRegions?.[tabIndex] : undefined;
      if (bindKey && region) {
        store.set(bindKey, region.label);
        if (typeof node.props.onChange === 'string') {
          store.runAction(node.props.onChange);
        }
        return { focusedInputId: null, openSelectId: null, changed: true };
      }
      return { focusedInputId: null, openSelectId: null, changed: false };
    }

    case 'Stepper': {
      const bindKey = extractBindKey(node.props.bind);
      if (!bindKey || !stepperPart) return { changed: false };
      const state = store.getAll();
      const min = resolvePropNumber(node.props.min, state, -Infinity);
      const max = resolvePropNumber(node.props.max, state, Infinity);
      const step = resolvePropNumber(node.props.step, state, 1);
      const cur = Number(state[bindKey] ?? 0);
      const next = stepperPart === 'inc' ? Math.min(max, cur + step) : Math.max(min, cur - step);
      const rounded = Math.round(next * 1000) / 1000;
      store.set(bindKey, rounded);
      if (typeof node.props.onChange === 'string') {
        store.runAction(node.props.onChange);
      }
      return { focusedInputId: null, openSelectId: null, changed: true };
    }

    case 'Select': {
      if (selectOptionIndex !== undefined) {
        const opt = box.selectOptions?.[selectOptionIndex];
        const bindKey = extractBindKey(node.props.bind);
        if (opt && bindKey) {
          store.set(bindKey, opt.label);
          if (typeof node.props.onChange === 'string') {
            store.runAction(node.props.onChange);
          }
          return { focusedInputId: null, openSelectId: null, changed: true };
        }
        return { focusedInputId: null, openSelectId: null, changed: false };
      }
      const nextOpen = currentOpenSelectId === box.nodeId ? null : box.nodeId;
      return { focusedInputId: null, openSelectId: nextOpen, changed: true };
    }

    case 'Input': {
      return { focusedInputId: box.nodeId, openSelectId: null, changed: true };
    }

    default:
      return { changed: false };
  }
}

export function handleCanvasInputKeydown(
  e: KeyboardEvent,
  focusedInputId: string,
  rootBox: LayoutBox | null,
  store: ReactiveStateStore
): { handled: boolean; blur?: boolean } {
  if (!rootBox) return { handled: false };
  const flat = flattenLayoutBoxes(rootBox);
  const inputBox = flat.find((b) => b.nodeId === focusedInputId);
  if (!inputBox) return { handled: false };

  const bindKey = extractBindKey(inputBox.node.props.bind);
  if (!bindKey) return { handled: false };

  if (e.key === 'Escape') {
    e.preventDefault();
    return { handled: true, blur: true };
  }

  if (e.key === 'Enter') {
    e.preventDefault();
    const onSubmit =
      typeof inputBox.node.props.onSubmit === 'string'
        ? inputBox.node.props.onSubmit
        : typeof inputBox.node.props.onEnter === 'string'
        ? inputBox.node.props.onEnter
        : '';
    if (onSubmit) {
      store.runAction(onSubmit);
    }
    return { handled: true, blur: !onSubmit };
  }

  const current = String(store.get(bindKey) ?? '');

  if (e.key === 'Backspace') {
    e.preventDefault();
    store.set(bindKey, current.slice(0, -1));
    return { handled: true };
  }

  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    if (current.length < 120) {
      store.set(bindKey, current + e.key);
    }
    return { handled: true };
  }

  return { handled: false };
}

/**
 * Hit-tests the 8 resize handles + top rotation handle of the active selection.
 */
export function hitTestSelectionHandles(
  selected: CanvasElement[],
  worldPt: Point,
  zoom: number
): ResizeHandle | null {
  if (selected.length === 0) return null;
  const invZ = 1 / Math.max(0.25, zoom);
  const pad = 6 * invZ;
  const hitR = 9 * invZ;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const el of selected) {
    minX = Math.min(minX, el.x);
    minY = Math.min(minY, el.y);
    maxX = Math.max(maxX, el.x + el.width);
    maxY = Math.max(maxY, el.y + el.height);
  }

  // Transform test point into unrotated space for single rotated element
  let pt = worldPt;
  if (selected.length === 1 && selected[0].rotation) {
    const el = selected[0];
    const cx = el.x + el.width / 2;
    const cy = el.y + el.height / 2;
    const cos = Math.cos(-el.rotation);
    const sin = Math.sin(-el.rotation);
    const dx = worldPt.x - cx;
    const dy = worldPt.y - cy;
    pt = { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
  }

  const bx = minX - pad;
  const by = minY - pad;
  const bw = maxX - minX + pad * 2;
  const bh = maxY - minY + pad * 2;

  if (selected.length === 1 && selected[0].type !== 'openui-frame') {
    const rx = bx + bw / 2;
    const ry = by - 22 * invZ;
    if (Math.hypot(pt.x - rx, pt.y - ry) <= hitR * 1.15) {
      return 'rotate';
    }
  }

  const handles: Array<{ id: ResizeHandle; x: number; y: number }> = [
    { id: 'nw', x: bx, y: by },
    { id: 'n', x: bx + bw / 2, y: by },
    { id: 'ne', x: bx + bw, y: by },
    { id: 'e', x: bx + bw, y: by + bh / 2 },
    { id: 'se', x: bx + bw, y: by + bh },
    { id: 's', x: bx + bw / 2, y: by + bh },
    { id: 'sw', x: bx, y: by + bh },
    { id: 'w', x: bx, y: by + bh / 2 },
  ];

  for (const h of handles) {
    if (Math.abs(pt.x - h.x) <= hitR && Math.abs(pt.y - h.y) <= hitR) {
      return h.id;
    }
  }
  return null;
}

/**
 * Hit-tests a CanvasElement in reverse Z-order.
 * For openui-frame elements, clicking the header title area or outer border selects/drags it,
 * or clicking anywhere inside when no interactive control was hit.
 */
export function hitTestCanvasElements(
  elements: CanvasElement[],
  worldPt: Point,
  zoom: number,
  options?: { closedShapesOnly?: boolean; ignoreFrames?: boolean }
): CanvasElement | null {
  const threshold = Math.max(8, 12 / Math.max(0.25, zoom));

  for (let i = elements.length - 1; i >= 0; i--) {
    const el = elements[i];
    if (options?.closedShapesOnly) {
      if (
        el.type !== 'rectangle' &&
        el.type !== 'diamond' &&
        el.type !== 'ellipse' &&
        el.type !== 'sticky' &&
        el.type !== 'frame'
      ) {
        continue;
      }
    }
    if (options?.ignoreFrames && (el.type === 'frame' || el.type === 'openui-frame')) {
      continue;
    }

    if (hitTestSingleElement(el, worldPt, threshold)) {
      return el;
    }
  }
  return null;
}

export function hitTestSingleElement(
  el: CanvasElement,
  worldPt: Point,
  threshold = 10
): boolean {
  let pt = worldPt;
  if (el.rotation && Math.abs(el.rotation) > 0.001) {
    const cx = el.x + el.width / 2;
    const cy = el.y + el.height / 2;
    const cos = Math.cos(-el.rotation);
    const sin = Math.sin(-el.rotation);
    const dx = worldPt.x - cx;
    const dy = worldPt.y - cy;
    pt = { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
  }

  switch (el.type) {
    case 'pen': {
      const pts = el.points ?? [];
      for (let j = 0; j < pts.length - 1; j++) {
        const a = { x: el.x + pts[j].x, y: el.y + pts[j].y };
        const b = { x: el.x + pts[j + 1].x, y: el.y + pts[j + 1].y };
        if (distanceToSegment(pt, a, b) <= threshold) return true;
      }
      return false;
    }
    case 'line':
    case 'arrow': {
      const pts = el.points ?? [
        { x: 0, y: 0 },
        { x: el.width, y: el.height },
      ];
      const a = { x: el.x + pts[0].x, y: el.y + pts[0].y };
      const b = { x: el.x + pts[pts.length - 1].x, y: el.y + pts[pts.length - 1].y };
      return distanceToSegment(pt, a, b) <= threshold;
    }
    case 'diamond': {
      const cx = el.x + el.width / 2;
      const cy = el.y + el.height / 2;
      const nx = Math.abs(pt.x - cx) / Math.max(1, el.width / 2);
      const ny = Math.abs(pt.y - cy) / Math.max(1, el.height / 2);
      return nx + ny <= 1.08;
    }
    case 'ellipse': {
      const cx = el.x + el.width / 2;
      const cy = el.y + el.height / 2;
      const nx = (pt.x - cx) / Math.max(1, el.width / 2);
      const ny = (pt.y - cy) / Math.max(1, el.height / 2);
      return nx * nx + ny * ny <= 1.12;
    }
    case 'openui-frame':
    case 'frame': {
      // Allow grabbing the header label above the frame too!
      const headerRect: Rect = { x: el.x, y: el.y - 26, width: Math.min(el.width, 320), height: 28 };
      if (pointInRect(pt.x, pt.y, headerRect, 4)) return true;
      return pointInRect(pt.x, pt.y, el, 4);
    }
    default:
      return pointInRect(pt.x, pt.y, el, 5);
  }
}

export function isPointInPolygon(pt: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function resolveCanvasCursor(
  tool: ToolMode,
  isSpacePanning: boolean,
  isPanning: boolean,
  interaction: InteractionState,
  openUIHit: OpenUIHitResult | null,
  handleHit: ResizeHandle | null,
  elementHit: CanvasElement | null
): string {
  if (isPanning) return 'grabbing';
  if (tool === 'pan' || isSpacePanning) return 'grab';
  if (tool === 'text') return 'text';
  if (tool === 'eraser') return 'cell';
  if (tool === 'bucket') return 'copy';
  if (tool === 'laser') return 'crosshair';
  if (
    tool === 'rectangle' ||
    tool === 'diamond' ||
    tool === 'ellipse' ||
    tool === 'arrow' ||
    tool === 'line' ||
    tool === 'pen' ||
    tool === 'sticky' ||
    tool === 'frame' ||
    tool === 'draw2shape' ||
    tool === 'lasso'
  ) {
    return 'crosshair';
  }

  if (interaction.draggingSliderId) return 'ew-resize';

  if (handleHit) {
    switch (handleHit) {
      case 'rotate':
        return 'grab';
      case 'nw':
      case 'se':
        return 'nwse-resize';
      case 'ne':
      case 'sw':
        return 'nesw-resize';
      case 'n':
      case 's':
        return 'ns-resize';
      case 'e':
      case 'w':
        return 'ew-resize';
    }
  }

  if (openUIHit) {
    switch (openUIHit.box.node.type) {
      case 'Slider':
        return 'ew-resize';
      case 'Input':
        return 'text';
      case 'Button':
      case 'Toggle':
      case 'Checkbox':
      case 'Tabs':
      case 'BarChart':
      case 'Select':
      case 'Stepper':
        return 'pointer';
    }
  }

  if (elementHit) return 'move';
  return 'default';
}
