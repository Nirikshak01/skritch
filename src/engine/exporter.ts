import rough from 'roughjs';
import type { Options as RoughOptions } from 'roughjs/bin/core';
import { CanvasTheme } from '../themes/themes';
import {
  CanvasElement,
  EdgeStyle,
  LayoutBox,
  StyleConfig,
} from './types';
import {
  formatSmartNumber,
  resolvePropBoolean,
  resolvePropNumber,
  resolvePropNumberArray,
  resolvePropString,
  resolvePropStringArray,
  resolvePropStringMatrix,
  StateMap,
} from './state';
import { getCanvasFont, getTextSizePx } from './layout';
import {
  buildRectSvgPath,
  extractBindKey,
  getStrokeLineDash,
  OpenUIFrameRenderData,
  RoughCanvasRenderer,
} from './renderer';
import { SketchAnimator } from './animator';

function computeSceneBounds(
  elements: CanvasElement[]
): { minX: number; minY: number; width: number; height: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const el of elements) {
    minX = Math.min(minX, el.x);
    minY = Math.min(minY, el.y - (el.type === 'openui-frame' || el.type === 'frame' ? 24 : 0));
    maxX = Math.max(maxX, el.x + el.width);
    maxY = Math.max(maxY, el.y + el.height);
  }

  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, width: 920, height: 580 };
  }

  const pad = 48;
  return {
    minX: minX - pad,
    minY: minY - pad,
    width: Math.max(360, maxX - minX + pad * 2),
    height: Math.max(240, maxY - minY + pad * 2),
  };
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * 2x High-DPI full-scene PNG export (all OpenUI Frames + Excalidraw shapes).
 */
export function exportSceneToPng(
  elements: CanvasElement[],
  openUIFrames: Map<string, OpenUIFrameRenderData>,
  style: StyleConfig,
  theme: CanvasTheme
): void {
  const bounds = computeSceneBounds(elements);
  const scale = bounds.width * bounds.height > 6_000_000 ? 1.5 : 2;
  const offscreen = document.createElement('canvas');
  offscreen.width = Math.ceil(bounds.width * scale);
  offscreen.height = Math.ceil(bounds.height * scale);
  const ctx = offscreen.getContext('2d');
  if (!ctx) return;

  const renderer = new RoughCanvasRenderer();
  const settledFrames = new Map<string, OpenUIFrameRenderData>();
  openUIFrames.forEach((v, k) => {
    settledFrames.set(k, {
      rootBox: v.rootBox,
      state: v.state,
      animator: new SketchAnimator(),
    });
  });

  renderer.renderScene(
    offscreen,
    ctx,
    bounds.width,
    bounds.height,
    scale,
    { x: -bounds.minX, y: -bounds.minY, zoom: 1 },
    elements,
    null,
    settledFrames,
    new Set(),
    null,
    null,
    style,
    theme,
    {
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
      caretVisible: false,
    },
    null,
    null,
    [],
    performance.now() + 10000
  );

  offscreen.toBlob((blob) => {
    if (blob) {
      triggerDownload(blob, `skritch-${theme.id}.png`);
    }
  }, 'image/png');
}

/**
 * True vector SVG export using rough.svg() for all canvas shapes and OpenUI Frames.
 */
export function exportSceneToSvg(
  elements: CanvasElement[],
  openUIFrames: Map<string, OpenUIFrameRenderData>,
  style: StyleConfig,
  theme: CanvasTheme
): void {
  const bounds = computeSceneBounds(elements);
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('xmlns', svgNS);
  svg.setAttribute('width', String(Math.ceil(bounds.width)));
  svg.setAttribute('height', String(Math.ceil(bounds.height)));
  svg.setAttribute(
    'viewBox',
    `${bounds.minX} ${bounds.minY} ${bounds.width} ${bounds.height}`
  );

  const styleEl = document.createElementNS(svgNS, 'style');
  styleEl.textContent = `
    @font-face {
      font-family: 'Excalifont';
      src: url('https://excalidraw.nyc3.cdn.digitaloceanspaces.com/fonts/Excalifont-Regular.woff2') format('woff2');
    }
    text { font-family: ${getCanvasFont(style.fontFamily, 14, 400).replace(/^\d+\s+[\d.]+px\s+/, '')}; }
  `;
  svg.appendChild(styleEl);

  const bg = document.createElementNS(svgNS, 'rect');
  bg.setAttribute('x', String(bounds.minX));
  bg.setAttribute('y', String(bounds.minY));
  bg.setAttribute('width', String(bounds.width));
  bg.setAttribute('height', String(bounds.height));
  bg.setAttribute('fill', theme.canvas.background);
  svg.appendChild(bg);

  const rs = rough.svg(svg);

  const appendBox = (
    parent: Element,
    x: number,
    y: number,
    w: number,
    h: number,
    edge: EdgeStyle,
    radius: number,
    opts: RoughOptions
  ) => {
    const el =
      edge === 'round' && radius > 0
        ? rs.path(buildRectSvgPath(x, y, w, h, radius), opts)
        : rs.rectangle(x, y, w, h, opts);
    parent.appendChild(el);
  };

  const appendText = (
    parent: Element,
    text: string,
    x: number,
    y: number,
    size: number,
    fill: string,
    weight = '400',
    anchor: 'start' | 'middle' | 'end' = 'start'
  ) => {
    const t = document.createElementNS(svgNS, 'text');
    t.setAttribute('x', String(x));
    t.setAttribute('y', String(y));
    t.setAttribute('fill', fill);
    t.setAttribute('font-size', String(size));
    t.setAttribute('font-weight', weight);
    t.setAttribute('text-anchor', anchor);
    t.setAttribute('dominant-baseline', 'hanging');
    t.textContent = text;
    parent.appendChild(t);
  };

  const resolveTone = (tone: string) => {
    switch (tone) {
      case 'accent':
      case 'primary':
        return theme.canvas.accent;
      case 'secondary':
        return theme.canvas.secondaryAccent;
      case 'positive':
      case 'success':
        return theme.canvas.positive;
      case 'warning':
        return theme.canvas.warning;
      case 'danger':
      case 'error':
        return theme.canvas.danger;
      case 'muted':
        return theme.canvas.mutedInk;
      default:
        return theme.canvas.ink;
    }
  };

  const walkOpenUI = (parent: Element, box: LayoutBox, state: StateMap, idxSeed: number) => {
    const seed = style.seed + idxSeed * 19;
    const n = box.node;

    switch (n.type) {
      case 'Card': {
        const tone = resolvePropString(n.props.tone, state, 'default');
        const title = resolvePropString(n.props.title, state, '');
        const subtitle = resolvePropString(n.props.subtitle, state, '');
        const pad = resolvePropNumber(n.props.padding, state, 18);
        appendBox(parent, box.x, box.y, box.width, box.height, style.edgeStyle, 12, {
          roughness: style.roughness,
          stroke: tone === 'accent' ? theme.canvas.accent : theme.canvas.ink,
          strokeWidth: 1.5,
          fill:
            tone === 'accent'
              ? theme.canvas.accentSoft
              : tone === 'subtle'
              ? theme.canvas.surfaceAlt
              : theme.canvas.surface,
          fillStyle: 'solid',
          seed,
        });
        if (title) {
          appendText(parent, title, box.x + pad, box.y + pad, 17, theme.canvas.ink, '700');
          if (subtitle) {
            appendText(parent, subtitle, box.x + pad, box.y + pad + 23, 12.5, theme.canvas.mutedInk, '400');
          }
        }
        break;
      }

      case 'Text': {
        const sizeStr = resolvePropString(n.props.size, state, 'md');
        const weightStr = resolvePropString(n.props.weight, state, 'normal');
        const tone = resolvePropString(n.props.tone, state, 'default');
        const sizePx = getTextSizePx(sizeStr);
        const weight = weightStr === 'bold' || sizeStr === 'xl' || sizeStr === '2xl' ? '700' : '400';
        const lineHeight = Math.round(sizePx * 1.42);
        (box.lines ?? ['']).forEach((line, i) => {
          appendText(parent, line, box.x, box.y + i * lineHeight, sizePx, resolveTone(tone), weight);
        });
        break;
      }

      case 'Button': {
        const label = resolvePropString(n.props.label ?? n.props.text, state, 'Button');
        const variant = resolvePropString(n.props.variant, state, 'secondary');
        const isPrimary = variant === 'primary';
        const fill = isPrimary ? theme.canvas.primaryBtnBg : theme.canvas.surfaceAlt;
        const stroke = isPrimary ? '#1B1B1F' : theme.canvas.ink;
        const txt = isPrimary ? theme.canvas.primaryBtnText : theme.canvas.ink;
        appendBox(parent, box.x, box.y, box.width, box.height, style.edgeStyle, 9, {
          roughness: style.roughness,
          stroke,
          strokeWidth: 1.5,
          fill,
          fillStyle: 'solid',
          seed,
        });
        appendText(parent, label, box.x + box.width / 2, box.y + 11, 14, txt, '600', 'middle');
        break;
      }

      case 'Toggle': {
        const label = resolvePropString(n.props.label, state, 'Toggle');
        const bindKey = extractBindKey(n.props.bind);
        const checked = bindKey
          ? Boolean(state[bindKey])
          : resolvePropBoolean(n.props.value, state, false);
        appendText(parent, label, box.x, box.y + 9, 14.5, theme.canvas.ink, '400');
        const tx = box.x + box.width - 46;
        const ty = box.y + 5;
        appendBox(parent, tx, ty, 46, 24, style.edgeStyle, 12, {
          roughness: style.roughness * 0.85,
          stroke: theme.canvas.ink,
          strokeWidth: 1.5,
          fill: checked ? theme.canvas.primaryBtnBg : theme.canvas.surfaceAlt,
          fillStyle: 'solid',
          seed,
        });
        parent.appendChild(
          rs.circle(checked ? tx + 34 : tx + 12, ty + 12, 16, {
            roughness: style.roughness * 0.7,
            stroke: theme.canvas.ink,
            fill: theme.canvas.surface,
            fillStyle: 'solid',
            seed: seed + 3,
          })
        );
        break;
      }

      case 'Checkbox': {
        const bindKey = extractBindKey(n.props.bind);
        const checked = bindKey
          ? Boolean(state[bindKey])
          : resolvePropBoolean(n.props.checked, state, false);
        appendBox(parent, box.x, box.y + 5, 20, 20, style.edgeStyle, 5, {
          roughness: style.roughness * 0.85,
          stroke: checked ? theme.canvas.accent : theme.canvas.ink,
          strokeWidth: 1.6,
          fill: checked ? theme.canvas.accentSoft : theme.canvas.surface,
          fillStyle: checked ? style.fillStyle : 'solid',
          seed,
        });
        if (checked) {
          parent.appendChild(
            rs.linearPath(
              [
                [box.x + 4, box.y + 15.5],
                [box.x + 8.5, box.y + 20.5],
                [box.x + 16.5, box.y + 9.5],
              ],
              {
                roughness: style.roughness * 0.7,
                stroke: theme.isDark ? theme.canvas.accent : '#1B1B1F',
                strokeWidth: 2.5,
                seed,
              }
            )
          );
        }
        (box.lines ?? ['']).forEach((line, i) => {
          appendText(
            parent,
            line,
            box.x + 30,
            box.y + 5 + i * 21,
            14.5,
            checked ? theme.canvas.mutedInk : theme.canvas.ink
          );
        });
        break;
      }

      case 'Slider': {
        const label = resolvePropString(n.props.label, state, 'Slider');
        const unit = resolvePropString(n.props.unit, state, '');
        const prefix = resolvePropString(n.props.prefix, state, '');
        const min = resolvePropNumber(n.props.min, state, 0);
        const max = resolvePropNumber(n.props.max, state, 100);
        const bindKey = extractBindKey(n.props.bind);
        const val = bindKey ? Number(state[bindKey] ?? min) : resolvePropNumber(n.props.value, state, min);
        const ratio = max > min ? Math.max(0, Math.min(1, (val - min) / (max - min))) : 0;
        appendText(parent, label, box.x, box.y + 2, 14, theme.canvas.ink, '500');
        appendText(
          parent,
          `${prefix}${formatSmartNumber(val)}${unit}`,
          box.x + box.width,
          box.y + 2,
          14,
          theme.canvas.accent,
          '700',
          'end'
        );
        const trackX = box.x + 6;
        const trackY = box.y + 37;
        const trackW = box.width - 12;
        appendBox(parent, trackX, trackY, trackW, 7, style.edgeStyle, 4, {
          roughness: style.roughness * 0.7,
          stroke: theme.canvas.mutedInk,
          fill: theme.canvas.surfaceAlt,
          fillStyle: 'solid',
          seed,
        });
        if (ratio > 0.01) {
          appendBox(parent, trackX, trackY, trackW * ratio, 7, style.edgeStyle, 4, {
            roughness: style.roughness * 0.7,
            stroke: theme.canvas.accent,
            fill: theme.canvas.accent,
            fillStyle: style.fillStyle,
            seed: seed + 2,
          });
        }
        parent.appendChild(
          rs.circle(trackX + ratio * trackW, trackY + 3.5, 16, {
            roughness: style.roughness * 0.75,
            stroke: theme.canvas.ink,
            fill: theme.canvas.surface,
            fillStyle: 'solid',
            seed: seed + 5,
          })
        );
        break;
      }

      case 'Tabs': {
        const bindKey = extractBindKey(n.props.bind);
        const activeVal = bindKey ? String(state[bindKey] ?? '') : '';
        appendBox(parent, box.x, box.y, box.width, box.height, style.edgeStyle, 9, {
          roughness: style.roughness * 0.85,
          stroke: theme.canvas.mutedInk,
          fill: theme.canvas.surfaceAlt,
          fillStyle: 'solid',
          seed,
        });
        for (const tab of box.tabRegions ?? []) {
          const selected = tab.label === activeVal || (activeVal === '' && tab.index === 0);
          if (selected) {
            appendBox(parent, tab.rect.x, tab.rect.y, tab.rect.width, tab.rect.height, style.edgeStyle, 7, {
              roughness: style.roughness * 0.75,
              stroke: theme.canvas.accent,
              fill: theme.canvas.accentSoft,
              fillStyle: style.fillStyle,
              seed: seed + tab.index * 7,
            });
          }
          appendText(
            parent,
            tab.label,
            tab.rect.x + tab.rect.width / 2,
            tab.rect.y + 9,
            13.5,
            selected ? theme.canvas.ink : theme.canvas.mutedInk,
            selected ? '700' : '500',
            'middle'
          );
        }
        break;
      }

      case 'Input':
      case 'Select': {
        const label = resolvePropString(n.props.label, state, '');
        const placeholder = resolvePropString(n.props.placeholder, state, '');
        const bindKey = extractBindKey(n.props.bind);
        const value = bindKey ? String(state[bindKey] ?? '') : '';
        const fieldY = label ? box.y + 22 : box.y;
        if (label) appendText(parent, label, box.x, box.y + 2, 12.5, theme.canvas.mutedInk, '500');
        appendBox(parent, box.x, fieldY, box.width, 38, style.edgeStyle, 8, {
          roughness: style.roughness * 0.85,
          stroke: theme.canvas.mutedInk,
          fill: theme.canvas.inputBg,
          fillStyle: 'solid',
          seed,
        });
        appendText(
          parent,
          value || placeholder,
          box.x + 12,
          fieldY + 11,
          14,
          value ? theme.canvas.ink : theme.canvas.subtleInk
        );
        break;
      }

      case 'Metric': {
        const label = resolvePropString(n.props.label, state, 'Metric');
        const value = resolvePropString(n.props.value, state, '0');
        const prefix = resolvePropString(n.props.prefix, state, '');
        const suffix = resolvePropString(n.props.suffix, state, '');
        const delta = resolvePropString(n.props.delta ?? n.props.sub, state, '');
        appendBox(parent, box.x, box.y, box.width, box.height, style.edgeStyle, 10, {
          roughness: style.roughness * 0.9,
          stroke: theme.canvas.ink,
          fill: theme.canvas.surfaceAlt,
          fillStyle: 'solid',
          seed,
        });
        appendText(parent, label, box.x + 14, box.y + 12, 12.5, theme.canvas.mutedInk, '500');
        appendText(parent, `${prefix}${value}${suffix}`, box.x + 14, box.y + 32, 23, theme.canvas.ink, '700');
        if (delta) appendText(parent, delta, box.x + 14, box.y + 64, 12, theme.canvas.positive, '500');
        break;
      }

      case 'Progress': {
        const label = resolvePropString(n.props.label, state, 'Progress');
        const max = resolvePropNumber(n.props.max, state, 100);
        const val = resolvePropNumber(n.props.value, state, 0);
        const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((val / max) * 100))) : 0;
        const fill = resolveTone(resolvePropString(n.props.tone, state, 'accent'));
        appendText(parent, label, box.x, box.y + 2, 13.5, theme.canvas.ink, '500');
        appendText(parent, `${pct}%`, box.x + box.width, box.y + 2, 13.5, fill, '700', 'end');
        appendBox(parent, box.x, box.y + 24, box.width, 16, style.edgeStyle, 6, {
          roughness: style.roughness * 0.85,
          stroke: theme.canvas.ink,
          fill: theme.canvas.surfaceAlt,
          fillStyle: 'solid',
          seed,
        });
        if (pct > 1) {
          appendBox(parent, box.x + 1, box.y + 25, (box.width * pct) / 100 - 2, 14, style.edgeStyle, 5, {
            roughness: style.roughness * 0.8,
            stroke: fill,
            fill,
            fillStyle: style.fillStyle,
            seed: seed + 11,
          });
        }
        break;
      }

      case 'BarChart': {
        const title = resolvePropString(n.props.title, state, '');
        const prefix = resolvePropString(n.props.prefix, state, '');
        const suffix = resolvePropString(n.props.suffix, state, '');
        const baseY = box.y + box.height - 32;
        if (title) appendText(parent, title, box.x, box.y + 4, 15, theme.canvas.ink, '700');
        parent.appendChild(
          rs.line(box.x + 4, baseY, box.x + box.width - 4, baseY, {
            roughness: style.roughness * 0.8,
            stroke: theme.canvas.ink,
            strokeWidth: 1.5,
            seed,
          })
        );
        (box.barRegions ?? []).forEach((bar, i) => {
          const color = theme.canvas.chartPalette[i % theme.canvas.chartPalette.length];
          appendBox(parent, bar.rect.x, bar.rect.y, bar.rect.width, bar.rect.height, style.edgeStyle, 5, {
            roughness: style.roughness * 0.85,
            stroke: color,
            fill: color,
            fillStyle: style.fillStyle,
            seed: seed + i * 17,
          });
          appendText(
            parent,
            `${prefix}${formatSmartNumber(bar.value)}${suffix}`,
            bar.rect.x + bar.rect.width / 2,
            bar.rect.y - 18,
            12,
            theme.canvas.ink,
            '500',
            'middle'
          );
          appendText(
            parent,
            bar.label,
            bar.rect.x + bar.rect.width / 2,
            baseY + 8,
            12,
            theme.canvas.mutedInk,
            '500',
            'middle'
          );
        });
        break;
      }

      case 'Sparkline': {
        const title = resolvePropString(n.props.title ?? n.props.label, state, '');
        const data = resolvePropNumberArray(n.props.data, state);
        const color = resolveTone(resolvePropString(n.props.tone, state, 'accent'));
        if (title) appendText(parent, title, box.x + 4, box.y + 4, 12.5, theme.canvas.mutedInk, '500');
        if (data.length >= 2) {
          const topPad = title ? 26 : 10;
          const plotX = box.x + 6;
          const plotY = box.y + topPad;
          const plotW = Math.max(40, box.width - 12);
          const plotH = Math.max(24, box.height - topPad - 10);
          const minV = Math.min(...data);
          const span = Math.max(0.001, Math.max(...data) - minV);
          const pts: Array<[number, number]> = data.map((v, idx) => [
            plotX + (idx / (data.length - 1)) * plotW,
            plotY + plotH - ((v - minV) / span) * plotH,
          ]);
          parent.appendChild(
            rs.linearPath(pts, {
              roughness: style.roughness * 0.75,
              stroke: color,
              strokeWidth: 2.2,
              seed,
            })
          );
        }
        break;
      }

      case 'Table': {
        const columns = resolvePropStringArray(n.props.columns, state);
        const rows = resolvePropStringMatrix(n.props.rows, state);
        const colWidths = box.tableColWidths ?? [box.width];
        appendBox(parent, box.x, box.y, box.width, box.height, style.edgeStyle, 8, {
          roughness: style.roughness * 0.75,
          stroke: theme.canvas.ink,
          fill: theme.canvas.surface,
          fillStyle: 'solid',
          seed,
        });
        let cx = box.x;
        columns.forEach((col, i) => {
          appendText(parent, col, cx + 10, box.y + 10, 12.5, theme.canvas.mutedInk, '700');
          cx += colWidths[i] ?? 80;
        });
        rows.forEach((row, r) => {
          let rx = box.x;
          row.forEach((cell, c) => {
            appendText(parent, cell, rx + 10, box.y + 34 + r * 32 + 9, 13, theme.canvas.ink);
            rx += colWidths[c] ?? 80;
          });
        });
        break;
      }

      case 'Badge': {
        const label = resolvePropString(n.props.label ?? n.props.text, state, 'Badge');
        const color = resolveTone(resolvePropString(n.props.tone, state, 'accent'));
        appendBox(parent, box.x, box.y, box.width, box.height, style.edgeStyle, 13, {
          roughness: style.roughness * 0.75,
          stroke: color,
          fill: theme.canvas.surfaceAlt,
          fillStyle: 'solid',
          seed,
        });
        appendText(parent, label, box.x + box.width / 2, box.y + 7, 12, color, '600', 'middle');
        break;
      }

      case 'Divider': {
        parent.appendChild(
          rs.line(box.x, box.y + box.height / 2, box.x + box.width, box.y + box.height / 2, {
            roughness: style.roughness * 0.8,
            stroke: theme.canvas.subtleInk,
            strokeWidth: 1.25,
            seed,
          })
        );
        break;
      }

      default:
        break;
    }

    box.children.forEach((child, ci) => walkOpenUI(parent, child, state, idxSeed * 7 + ci + 1));
  };

  for (const el of elements) {
    if (el.type === 'openui-frame') {
      const g = document.createElementNS(svgNS, 'g');
      appendBox(g, el.x, el.y, el.width, el.height, style.edgeStyle, 14, {
        roughness: Math.min(1.4, style.roughness * 0.75),
        stroke: theme.canvas.subtleInk,
        strokeWidth: 1.2,
        fill: theme.canvas.background,
        fillStyle: 'solid',
        seed: el.seed,
      });
      if (el.label) {
        appendText(g, el.label, el.x + 4, el.y - 20, 13, theme.canvas.mutedInk, '600');
      }
      const fd = openUIFrames.get(el.id);
      if (fd?.rootBox) {
        const inner = document.createElementNS(svgNS, 'g');
        inner.setAttribute('transform', `translate(${el.x + 22}, ${el.y + 22})`);
        walkOpenUI(inner, fd.rootBox, fd.state, 1);
        g.appendChild(inner);
      }
      svg.appendChild(g);
    } else {
      const hasFill = Boolean(el.backgroundColor && el.backgroundColor !== 'transparent');
      const opts: RoughOptions = {
        roughness: el.roughness,
        stroke: el.strokeColor,
        strokeWidth: el.strokeWidth,
        strokeLineDash: getStrokeLineDash(el.strokeStyle, el.strokeWidth),
        fill: hasFill ? el.backgroundColor : undefined,
        fillStyle: hasFill ? el.fillStyle : undefined,
        seed: el.seed,
      };
      if (el.type === 'rectangle' || el.type === 'sticky' || el.type === 'frame') {
        appendBox(svg, el.x, el.y, el.width, el.height, el.edgeStyle, 12, opts);
        if (el.text) {
          appendText(
            svg,
            el.text,
            el.x + el.width / 2,
            el.y + el.height / 2 - 8,
            el.fontSize ?? 15,
            el.type === 'sticky' ? '#2C241E' : el.strokeColor,
            '500',
            'middle'
          );
        }
      } else if (el.type === 'diamond') {
        svg.appendChild(
          rs.polygon(
            [
              [el.x + el.width / 2, el.y],
              [el.x + el.width, el.y + el.height / 2],
              [el.x + el.width / 2, el.y + el.height],
              [el.x, el.y + el.height / 2],
            ],
            opts
          )
        );
        if (el.text) {
          appendText(svg, el.text, el.x + el.width / 2, el.y + el.height / 2 - 8, el.fontSize ?? 15, el.strokeColor, '500', 'middle');
        }
      } else if (el.type === 'ellipse') {
        svg.appendChild(rs.ellipse(el.x + el.width / 2, el.y + el.height / 2, el.width, el.height, opts));
        if (el.text) {
          appendText(svg, el.text, el.x + el.width / 2, el.y + el.height / 2 - 8, el.fontSize ?? 15, el.strokeColor, '500', 'middle');
        }
      } else if (el.type === 'pen' && el.points && el.points.length >= 2) {
        svg.appendChild(
          rs.linearPath(
            el.points.map((p) => [el.x + p.x, el.y + p.y] as [number, number]),
            opts
          )
        );
      } else if ((el.type === 'line' || el.type === 'arrow') && el.points && el.points.length >= 2) {
        const s = { x: el.x + el.points[0].x, y: el.y + el.points[0].y };
        const e = {
          x: el.x + el.points[el.points.length - 1].x,
          y: el.y + el.points[el.points.length - 1].y,
        };
        svg.appendChild(rs.line(s.x, s.y, e.x, e.y, opts));
        if (el.type === 'arrow') {
          const ang = Math.atan2(e.y - s.y, e.x - s.x);
          const hl = 14;
          svg.appendChild(
            rs.linearPath(
              [
                [e.x - hl * Math.cos(ang - Math.PI / 6), e.y - hl * Math.sin(ang - Math.PI / 6)],
                [e.x, e.y],
                [e.x - hl * Math.cos(ang + Math.PI / 6), e.y - hl * Math.sin(ang + Math.PI / 6)],
              ],
              opts
            )
          );
        }
      } else if (el.type === 'text' && el.text) {
        appendText(svg, el.text, el.x, el.y, el.fontSize ?? 20, el.strokeColor, '500');
      }
    }
  }

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(svg);
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  triggerDownload(blob, `skritch-${theme.id}.svg`);
}

export function exportToOpenUI(source: string, filename = 'skritch-app.openui'): void {
  const blob = new Blob([source], { type: 'text/plain;charset=utf-8' });
  triggerDownload(blob, filename);
}
