import rough from 'roughjs';
import type { Drawable, Options as RoughOptions } from 'roughjs/bin/core';
import type { RoughCanvas } from 'roughjs/bin/canvas';
import type { RoughGenerator } from 'roughjs/bin/generator';
import { CanvasTheme } from '../themes/themes';
import {
  Camera,
  CanvasElement,
  EdgeStyle,
  InteractionState,
  LaserPoint,
  LayoutBox,
  Point,
  Rect,
  StrokeStyle,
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
import { getCanvasFont, getTextSizePx, wrapText } from './layout';
import { SketchAnimator } from './animator';
import { MermaidScene, parseMermaid } from './mermaid';

export interface OpenUIFrameRenderData {
  rootBox: LayoutBox | null;
  state: StateMap;
  animator: SketchAnimator;
}

export function buildRectSvgPath(
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): string {
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  if (r <= 0.5) {
    return `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
  }
  return [
    `M ${x + r} ${y}`,
    `L ${x + w - r} ${y}`,
    `Q ${x + w} ${y} ${x + w} ${y + r}`,
    `L ${x + w} ${y + h - r}`,
    `Q ${x + w} ${y + h} ${x + w - r} ${y + h}`,
    `L ${x + r} ${y + h}`,
    `Q ${x} ${y + h} ${x} ${y + h - r}`,
    `L ${x} ${y + r}`,
    `Q ${x} ${y} ${x + r} ${y}`,
    'Z',
  ].join(' ');
}

export function getStrokeLineDash(style: StrokeStyle, width: number): number[] | undefined {
  if (style === 'dashed') return [Math.max(8, width * 4), Math.max(6, width * 3)];
  if (style === 'dotted') return [Math.max(2, width * 1.1), Math.max(5, width * 2.5)];
  return undefined;
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h % 100000) + 1;
}

function rectsIntersect(a: Rect, b: Rect): boolean {
  return (
    a.x <= b.x + b.width &&
    a.x + a.width >= b.x &&
    a.y <= b.y + b.height &&
    a.y + a.height >= b.y
  );
}

const MERMAID_BG_COLORS = ['#FFE599', '#D0EBFF', '#D3F9D8', '#FFF3BF', '#FFE3E3', '#F3D9FA'];
const MERMAID_STROKE_COLORS = ['#D99B1C', '#1971C2', '#2F9E44', '#E67700', '#E03131', '#9C36B5'];

export class RoughCanvasRenderer {
  private drawableCache = new Map<string, Drawable[]>();
  private mermaidCache = new Map<string, MermaidScene>();
  private imageCache = new Map<string, HTMLImageElement>();
  private readonly maxCacheEntries = 2400;

  clearCache(): void {
    this.drawableCache.clear();
  }

  private getOrCreate(key: string, factory: () => Drawable[]): Drawable[] {
    const cached = this.drawableCache.get(key);
    if (cached) return cached;
    if (this.drawableCache.size >= this.maxCacheEntries) {
      const toDelete = Math.floor(this.maxCacheEntries * 0.25);
      let count = 0;
      for (const k of this.drawableCache.keys()) {
        this.drawableCache.delete(k);
        if (++count >= toDelete) break;
      }
    }
    const created = factory();
    this.drawableCache.set(key, created);
    return created;
  }

  private getMermaidScene(src: string): MermaidScene {
    const cached = this.mermaidCache.get(src);
    if (cached) return cached;
    if (this.mermaidCache.size > 120) this.mermaidCache.clear();
    const parsed = parseMermaid(src);
    this.mermaidCache.set(src, parsed);
    return parsed;
  }

  private getImage(dataUrl: string, onLoad?: () => void): HTMLImageElement | null {
    const existing = this.imageCache.get(dataUrl);
    if (existing) {
      return existing.complete && existing.naturalWidth > 0 ? existing : null;
    }
    const img = new Image();
    img.onload = () => {
      onLoad?.();
    };
    img.src = dataUrl;
    this.imageCache.set(dataUrl, img);
    return img.complete && img.naturalWidth > 0 ? img : null;
  }

  private createShapeBox(
    gen: RoughGenerator,
    x: number,
    y: number,
    w: number,
    h: number,
    edgeStyle: EdgeStyle,
    roundRadius: number,
    opts: RoughOptions
  ): Drawable {
    if (edgeStyle === 'round' && roundRadius > 0) {
      return gen.path(buildRectSvgPath(x, y, w, h, roundRadius), opts);
    }
    return gen.rectangle(x, y, w, h, opts);
  }

  renderScene(
    canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D,
    viewportWidth: number,
    viewportHeight: number,
    dpr: number,
    camera: Camera,
    elements: CanvasElement[],
    draftElement: CanvasElement | null,
    openUIFrames: Map<string, OpenUIFrameRenderData>,
    selectedIds: Set<string>,
    activeOpenUIFrameId: string | null,
    editingTextId: string | null,
    style: StyleConfig,
    theme: CanvasTheme,
    interaction: InteractionState,
    marqueeRect: Rect | null,
    lassoPoints: Point[] | null,
    laserTrail: LaserPoint[],
    now: number,
    onImageLoaded?: () => void
  ): void {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Canvas background
    ctx.fillStyle = theme.canvas.background;
    ctx.fillRect(0, 0, viewportWidth, viewportHeight);

    // 2. Infinite drafting grid
    if (style.showGrid) {
      this.drawDraftingGrid(ctx, viewportWidth, viewportHeight, camera, theme);
    }

    // 3. Apply world camera transform
    ctx.translate(camera.x, camera.y);
    ctx.scale(camera.zoom, camera.zoom);

    const rc = rough.canvas(canvas);
    const gen = rc.generator;

    // Viewport frustum in world coordinates (with generous margin for rough overhang & shadows)
    const cullPad = 140 / Math.max(0.25, camera.zoom);
    const viewWorldRect: Rect = {
      x: -camera.x / camera.zoom - cullPad,
      y: -camera.y / camera.zoom - cullPad,
      width: viewportWidth / camera.zoom + cullPad * 2,
      height: viewportHeight / camera.zoom + cullPad * 2,
    };

    const elementMap = new Map<string, CanvasElement>();
    for (const el of elements) elementMap.set(el.id, el);

    // Deferred overlays (open canvas Select menus, bar tooltips)
    const deferredDropdowns: Array<{
      frameX: number;
      frameY: number;
      box: LayoutBox;
      state: StateMap;
      seed: number;
    }> = [];

    // 4. Render all scene elements with viewport frustum culling
    for (const el of elements) {
      const elBounds: Rect = {
        x: el.x - 40,
        y: el.y - 40,
        width: el.width + 80,
        height: el.height + 80,
      };
      if (!rectsIntersect(elBounds, viewWorldRect)) {
        continue;
      }

      if (el.type === 'openui-frame') {
        const frameData = openUIFrames.get(el.id);
        this.drawOpenUIFrame(
          ctx,
          rc,
          gen,
          el,
          frameData,
          selectedIds.has(el.id),
          activeOpenUIFrameId === el.id,
          style,
          theme,
          interaction,
          now,
          deferredDropdowns
        );
      } else {
        this.drawCanvasElement(
          ctx,
          rc,
          gen,
          el,
          elementMap,
          editingTextId === el.id,
          theme,
          onImageLoaded
        );
      }
    }

    // 5. Render active draft element being drawn
    if (draftElement) {
      this.drawCanvasElement(ctx, rc, gen, draftElement, elementMap, false, theme, onImageLoaded);
    }

    // 6. Render deferred open Select dropdown menus on top of everything
    for (const dd of deferredDropdowns) {
      ctx.save();
      ctx.translate(dd.frameX, dd.frameY);
      this.drawSelectMenuOverlay(ctx, rc, gen, dd.box, dd.state, style, theme, interaction, dd.seed);
      ctx.restore();
    }

    // 7. Render hovered bar tooltip on top
    if (interaction.hoveredBar) {
      this.drawBarTooltip(ctx, rc, gen, interaction.hoveredBar, style, theme);
    }

    // 8. Render selection bounding box & 8 resize + rotation handles (Skritch #E5A92E / #FFE599)
    if (selectedIds.size > 0) {
      const selectedList = elements.filter((el) => selectedIds.has(el.id));
      if (selectedList.length > 0) {
        this.drawSelectionOverlay(ctx, selectedList, camera.zoom);
      }
    }

    // 9. Render drag-select marquee or freeform lasso selection path
    if (marqueeRect && (marqueeRect.width > 2 || marqueeRect.height > 2)) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 229, 153, 0.24)';
      ctx.strokeStyle = '#E5A92E';
      ctx.lineWidth = 1.3 / camera.zoom;
      ctx.fillRect(marqueeRect.x, marqueeRect.y, marqueeRect.width, marqueeRect.height);
      ctx.strokeRect(marqueeRect.x, marqueeRect.y, marqueeRect.width, marqueeRect.height);
      ctx.restore();
    }

    if (lassoPoints && lassoPoints.length >= 2) {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 229, 153, 0.26)';
      ctx.strokeStyle = '#E5A92E';
      ctx.lineWidth = 1.6 / camera.zoom;
      ctx.setLineDash([6 / camera.zoom, 4 / camera.zoom]);
      ctx.beginPath();
      ctx.moveTo(lassoPoints[0].x, lassoPoints[0].y);
      for (let i = 1; i < lassoPoints.length; i++) {
        ctx.lineTo(lassoPoints[i].x, lassoPoints[i].y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 10. Render glowing red fading Laser Pointer trail
    if (laserTrail.length >= 2) {
      this.drawLaserTrail(ctx, laserTrail, now, camera.zoom);
    }

    ctx.restore();
  }

  private drawLaserTrail(
    ctx: CanvasRenderingContext2D,
    trail: LaserPoint[],
    now: number,
    zoom: number
  ): void {
    const lifetime = 750;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 1; i < trail.length; i++) {
      const p0 = trail[i - 1];
      const p1 = trail[i];
      const age = now - p1.time;
      if (age > lifetime) continue;
      const alpha = Math.max(0, 1 - age / lifetime);
      const width = (2 + alpha * 5) / zoom;

      ctx.strokeStyle = `rgba(239, 68, 68, ${alpha * 0.35})`;
      ctx.lineWidth = width * 2.4;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 70, 70, ${alpha})`;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }

    const tip = trail[trail.length - 1];
    if (tip && now - tip.time < 220) {
      ctx.fillStyle = '#FF3B30';
      ctx.shadowColor = '#EF4444';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, 4.5 / zoom, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawOpenUIFrame(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    el: CanvasElement,
    frameData: OpenUIFrameRenderData | undefined,
    isSelected: boolean,
    isActive: boolean,
    style: StyleConfig,
    theme: CanvasTheme,
    interaction: InteractionState,
    now: number,
    deferredDropdowns: Array<{
      frameX: number;
      frameY: number;
      box: LayoutBox;
      state: StateMap;
      seed: number;
    }>
  ): void {
    const pad = 22;
    const headerH = 26;
    const frameW = el.width;
    const frameH = el.height;

    ctx.save();
    ctx.globalAlpha = Math.max(0.05, Math.min(1, el.opacity / 100));

    // Frame label above top-left corner (Excalidraw Frame style)
    const labelText = el.label || 'OpenUI App';
    ctx.font = getCanvasFont(style.fontFamily, 13, 600);
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = isSelected || isActive ? theme.canvas.accent : theme.canvas.mutedInk;
    ctx.fillText(labelText, el.x + 4, el.y - 7);

    // Subtle drag grip pill right next to title
    if (isActive || isSelected) {
      const tw = ctx.measureText(labelText).width;
      ctx.fillStyle = theme.canvas.accentSoft;
      ctx.strokeStyle = theme.canvas.accent;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(el.x + tw + 12, el.y - 23, 76, 18, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = theme.isDark ? theme.canvas.accent : '#1B1B1F';
      ctx.font = getCanvasFont('normal', 10.5, 600);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillText('OpenUI Live', el.x + tw + 50, el.y - 14);
      ctx.textAlign = 'left';
    }

    // Outer frame container (cached roughjs drawable)
    const frameBg =
      el.backgroundColor && el.backgroundColor !== 'transparent'
        ? el.backgroundColor
        : theme.canvas.background;
    const borderCol = isSelected || isActive ? theme.canvas.accent : theme.canvas.subtleInk;

    const frameCacheKey = `ouiframe:${el.id}:${el.x.toFixed(0)}:${el.y.toFixed(0)}:${frameW.toFixed(0)}:${frameH.toFixed(0)}:${borderCol}:${frameBg}:${el.roughness}:${el.edgeStyle}:${el.strokeStyle}:${el.strokeWidth}:${theme.id}:${el.seed}`;
    ctx.globalAlpha = Math.max(0.05, Math.min(1, el.opacity / 100));
    const frameDash =
      el.strokeStyle === 'solid'
        ? isSelected || isActive
          ? undefined
          : [7, 5]
        : getStrokeLineDash(el.strokeStyle, el.strokeWidth);

    const frameDrawables = this.getOrCreate(frameCacheKey, () => [
      this.createShapeBox(gen, el.x, el.y, frameW, frameH, el.edgeStyle, 14, {
        roughness: Math.min(1.6, el.roughness * 0.75),
        stroke: borderCol,
        strokeWidth: isSelected || isActive ? Math.max(1.8, el.strokeWidth) : 1.15,
        strokeLineDash: frameDash,
        fill: frameBg,
        fillStyle: 'solid',
        seed: el.seed,
      }),
    ]);
    for (const d of frameDrawables) rc.draw(d);

    // Render OpenUI component tree inside frame with its own per-element style
    if (frameData?.rootBox) {
      const contentX = el.x + pad;
      const contentY = el.y + pad;

      ctx.save();
      ctx.translate(contentX, contentY);

      const frameStyle: StyleConfig = {
        ...style,
        strokeColor: el.strokeColor,
        backgroundColor: el.backgroundColor,
        strokeWidth: el.strokeWidth,
        strokeStyle: el.strokeStyle,
        roughness: el.roughness,
        fillStyle: el.fillStyle,
        edgeStyle: el.edgeStyle,
        opacity: el.opacity,
        fontFamily: el.fontFamily,
        seed: el.seed,
      };

      this.renderLayoutNode(
        ctx,
        rc,
        gen,
        el.id,
        contentX,
        contentY,
        frameData.rootBox,
        frameData.state,
        frameStyle,
        theme,
        interaction,
        frameData.animator,
        now,
        deferredDropdowns
      );
      ctx.restore();
    } else {
      // Empty OpenUI Frame placeholder hint
      ctx.fillStyle = theme.canvas.mutedInk;
      ctx.font = getCanvasFont(el.fontFamily, 15, 500);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        'Empty OpenUI Frame — Use the AI prompt dock or </> Code drawer to sketch here',
        el.x + frameW / 2,
        el.y + headerH + (frameH - headerH) / 2
      );
      ctx.textAlign = 'left';
    }

    ctx.restore();
  }

  private drawCanvasElement(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    el: CanvasElement,
    elementMap: Map<string, CanvasElement>,
    isEditingText: boolean,
    theme: CanvasTheme,
    onImageLoaded?: () => void
  ): void {
    ctx.save();
    ctx.globalAlpha = Math.max(0.02, Math.min(1, el.opacity / 100));

    const cx = el.x + el.width / 2;
    const cy = el.y + el.height / 2;
    if (el.rotation && Math.abs(el.rotation) > 0.001) {
      ctx.translate(cx, cy);
      ctx.rotate(el.rotation);
      ctx.translate(-cx, -cy);
    }

    const dash = getStrokeLineDash(el.strokeStyle, el.strokeWidth);
    const hasFill = Boolean(el.backgroundColor && el.backgroundColor !== 'transparent');
    const roughOpts: RoughOptions = {
      roughness: el.roughness,
      stroke: el.strokeColor,
      strokeWidth: el.strokeWidth,
      strokeLineDash: dash,
      fill: hasFill ? el.backgroundColor : undefined,
      fillStyle: hasFill ? el.fillStyle : undefined,
      hachureGap: 6,
      fillWeight: Math.max(0.9, el.strokeWidth * 0.55),
      seed: el.seed,
    };

    switch (el.type) {
      case 'rectangle': {
        const key = `el-rect:${el.id}:${el.x.toFixed(1)}:${el.y.toFixed(1)}:${el.width.toFixed(1)}:${el.height.toFixed(1)}:${el.strokeColor}:${el.backgroundColor}:${el.fillStyle}:${el.strokeWidth}:${el.strokeStyle}:${el.roughness}:${el.edgeStyle}:${el.seed}`;
        const drawables = this.getOrCreate(key, () => [
          this.createShapeBox(gen, el.x, el.y, el.width, el.height, el.edgeStyle, 14, roughOpts),
        ]);
        for (const d of drawables) rc.draw(d);
        if (el.text && !isEditingText) {
          this.drawCenteredShapeText(ctx, el, el.text, theme);
        }
        break;
      }

      case 'sticky': {
        const stickyBg =
          el.backgroundColor && el.backgroundColor !== 'transparent'
            ? el.backgroundColor
            : '#FFF3BF';
        const stickyStroke = el.strokeColor === '#1E1E1E' ? '#E67700' : el.strokeColor;
        const key = `el-sticky:${el.id}:${el.x.toFixed(1)}:${el.y.toFixed(1)}:${el.width.toFixed(1)}:${el.height.toFixed(1)}:${stickyStroke}:${stickyBg}:${el.fillStyle}:${el.strokeWidth}:${el.roughness}:${el.seed}`;
        const drawables = this.getOrCreate(key, () => [
          this.createShapeBox(gen, el.x, el.y, el.width, el.height, 'round', 6, {
            ...roughOpts,
            stroke: stickyStroke,
            fill: stickyBg,
            fillStyle: 'solid',
          }),
          // Folded corner accent
          gen.line(el.x + el.width - 18, el.y + el.height, el.x + el.width, el.y + el.height - 18, {
            roughness: el.roughness * 0.6,
            stroke: stickyStroke,
            strokeWidth: 1.2,
            seed: el.seed + 5,
          }),
        ]);
        // Soft drop shadow
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,0.12)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 4;
        ctx.fillStyle = stickyBg;
        ctx.fillRect(el.x + 2, el.y + 2, el.width - 4, el.height - 4);
        ctx.restore();
        for (const d of drawables) rc.draw(d);
        if (!isEditingText) {
          const text = el.text || 'Sticky note...';
          this.drawStickyText(ctx, el, text);
        }
        break;
      }

      case 'diamond': {
        const pts: Array<[number, number]> = [
          [el.x + el.width / 2, el.y],
          [el.x + el.width, el.y + el.height / 2],
          [el.x + el.width / 2, el.y + el.height],
          [el.x, el.y + el.height / 2],
        ];
        const key = `el-dia:${el.id}:${el.x.toFixed(1)}:${el.y.toFixed(1)}:${el.width.toFixed(1)}:${el.height.toFixed(1)}:${el.strokeColor}:${el.backgroundColor}:${el.fillStyle}:${el.strokeWidth}:${el.strokeStyle}:${el.roughness}:${el.seed}`;
        const drawables = this.getOrCreate(key, () => [gen.polygon(pts, roughOpts)]);
        for (const d of drawables) rc.draw(d);
        if (el.text && !isEditingText) {
          this.drawCenteredShapeText(ctx, el, el.text, theme);
        }
        break;
      }

      case 'ellipse': {
        const key = `el-ell:${el.id}:${el.x.toFixed(1)}:${el.y.toFixed(1)}:${el.width.toFixed(1)}:${el.height.toFixed(1)}:${el.strokeColor}:${el.backgroundColor}:${el.fillStyle}:${el.strokeWidth}:${el.strokeStyle}:${el.roughness}:${el.seed}`;
        const drawables = this.getOrCreate(key, () => [
          gen.ellipse(el.x + el.width / 2, el.y + el.height / 2, el.width, el.height, roughOpts),
        ]);
        for (const d of drawables) rc.draw(d);
        if (el.text && !isEditingText) {
          this.drawCenteredShapeText(ctx, el, el.text, theme);
        }
        break;
      }

      case 'line':
      case 'arrow': {
        const pts = this.resolveConnectorPoints(el, elementMap);
        if (pts.length >= 2) {
          const start = pts[0];
          const end = pts[pts.length - 1];
          const key = `el-conn:${el.id}:${el.type}:${start.x.toFixed(1)}:${start.y.toFixed(1)}:${end.x.toFixed(1)}:${end.y.toFixed(1)}:${el.strokeColor}:${el.strokeWidth}:${el.strokeStyle}:${el.roughness}:${el.seed}`;
          const drawables = this.getOrCreate(key, () => {
            const list: Drawable[] = [
              gen.line(start.x, start.y, end.x, end.y, {
                roughness: el.roughness * 0.85,
                stroke: el.strokeColor,
                strokeWidth: el.strokeWidth,
                strokeLineDash: dash,
                seed: el.seed,
              }),
            ];
            if (el.type === 'arrow') {
              const angle = Math.atan2(end.y - start.y, end.x - start.x);
              const headLen = Math.max(12, 10 + el.strokeWidth * 2.2);
              const wing1: [number, number] = [
                end.x - headLen * Math.cos(angle - Math.PI / 6),
                end.y - headLen * Math.sin(angle - Math.PI / 6),
              ];
              const wing2: [number, number] = [
                end.x - headLen * Math.cos(angle + Math.PI / 6),
                end.y - headLen * Math.sin(angle + Math.PI / 6),
              ];
              list.push(
                gen.linearPath([wing1, [end.x, end.y], wing2], {
                  roughness: Math.min(1, el.roughness * 0.65),
                  stroke: el.strokeColor,
                  strokeWidth: el.strokeWidth,
                  seed: el.seed + 3,
                })
              );
            }
            return list;
          });
          for (const d of drawables) rc.draw(d);

          // Optional edge label at midpoint
          if (el.label) {
            const mx = (start.x + end.x) / 2;
            const my = (start.y + end.y) / 2;
            ctx.font = getCanvasFont(el.fontFamily, el.fontSize ?? 13, 600);
            const tw = ctx.measureText(el.label).width + 12;
            ctx.fillStyle = theme.canvas.background;
            ctx.beginPath();
            ctx.roundRect(mx - tw / 2, my - 11, tw, 22, 6);
            ctx.fill();
            ctx.fillStyle = el.strokeColor;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(el.label, mx, my);
            ctx.textAlign = 'left';
          }
        }
        break;
      }

      case 'pen': {
        const relPts = el.points ?? [];
        if (relPts.length >= 2) {
          const absPts: Array<[number, number]> = relPts.map((p) => [el.x + p.x, el.y + p.y]);
          const key = `el-pen:${el.id}:${el.x.toFixed(1)}:${el.y.toFixed(1)}:${relPts.length}:${el.strokeColor}:${el.strokeWidth}:${el.strokeStyle}:${el.roughness}:${el.seed}`;
          const drawables = this.getOrCreate(key, () => [
            gen.linearPath(absPts, {
              roughness: Math.max(0.3, el.roughness * 0.55),
              stroke: el.strokeColor,
              strokeWidth: el.strokeWidth,
              strokeLineDash: dash,
              seed: el.seed,
            }),
          ]);
          for (const d of drawables) rc.draw(d);
        }
        break;
      }

      case 'text': {
        if (!isEditingText) {
          const fontSize = el.fontSize ?? 20;
          ctx.fillStyle = el.strokeColor;
          ctx.font = getCanvasFont(el.fontFamily, fontSize, 500);
          ctx.textBaseline = 'top';
          const lines = (el.text ?? '').split('\n');
          const lh = Math.round(fontSize * 1.38);
          lines.forEach((line, i) => {
            ctx.fillText(line, el.x, el.y + i * lh);
          });
        }
        break;
      }

      case 'image': {
        if (el.imageDataUrl) {
          const img = this.getImage(el.imageDataUrl, onImageLoaded);
          if (img) {
            ctx.save();
            ctx.beginPath();
            ctx.roundRect(el.x, el.y, el.width, el.height, el.edgeStyle === 'round' ? 10 : 0);
            ctx.clip();
            ctx.drawImage(img, el.x, el.y, el.width, el.height);
            ctx.restore();
          } else {
            ctx.fillStyle = theme.canvas.surfaceAlt;
            ctx.fillRect(el.x, el.y, el.width, el.height);
          }
          // Subtle rough border
          const key = `el-img:${el.id}:${el.x.toFixed(0)}:${el.y.toFixed(0)}:${el.width.toFixed(0)}:${el.height.toFixed(0)}:${el.seed}`;
          const drawables = this.getOrCreate(key, () => [
            this.createShapeBox(gen, el.x, el.y, el.width, el.height, el.edgeStyle, 10, {
              roughness: Math.min(1, el.roughness * 0.5),
              stroke: theme.canvas.subtleInk,
              strokeWidth: 1.2,
              seed: el.seed,
            }),
          ]);
          for (const d of drawables) rc.draw(d);
        }
        break;
      }

      case 'frame': {
        const label = el.label || 'Frame';
        ctx.font = getCanvasFont(el.fontFamily, 13, 600);
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = theme.canvas.mutedInk;
        ctx.fillText(label, el.x + 4, el.y - 6);

        const key = `el-frame:${el.id}:${el.x.toFixed(1)}:${el.y.toFixed(1)}:${el.width.toFixed(1)}:${el.height.toFixed(1)}:${el.strokeColor}:${el.backgroundColor}:${el.roughness}:${el.edgeStyle}:${el.seed}`;
        const drawables = this.getOrCreate(key, () => [
          this.createShapeBox(gen, el.x, el.y, el.width, el.height, el.edgeStyle, 10, {
            roughness: Math.min(1.2, el.roughness * 0.6),
            stroke: el.strokeColor,
            strokeWidth: 1.4,
            strokeLineDash: [6, 4],
            fill: hasFill ? el.backgroundColor : undefined,
            fillStyle: 'solid',
            seed: el.seed,
          }),
        ]);
        for (const d of drawables) rc.draw(d);
        break;
      }

      default:
        break;
    }

    ctx.restore();
  }

  private resolveConnectorPoints(
    el: CanvasElement,
    elementMap: Map<string, CanvasElement>
  ): Point[] {
    const raw = el.points ?? [
      { x: 0, y: 0 },
      { x: el.width, y: el.height },
    ];
    let p0: Point = { x: el.x + raw[0].x, y: el.y + raw[0].y };
    let p1: Point = { x: el.x + raw[raw.length - 1].x, y: el.y + raw[raw.length - 1].y };

    const startTarget = el.startBindingId ? elementMap.get(el.startBindingId) : undefined;
    const endTarget = el.endBindingId ? elementMap.get(el.endBindingId) : undefined;

    if (startTarget && endTarget) {
      const aCx = startTarget.x + startTarget.width / 2;
      const aCy = startTarget.y + startTarget.height / 2;
      const bCx = endTarget.x + endTarget.width / 2;
      const bCy = endTarget.y + endTarget.height / 2;
      p0 = clipRayToBox(startTarget, bCx, bCy);
      p1 = clipRayToBox(endTarget, aCx, aCy);
    } else if (startTarget) {
      p0 = clipRayToBox(startTarget, p1.x, p1.y);
    } else if (endTarget) {
      p1 = clipRayToBox(endTarget, p0.x, p0.y);
    }
    return [p0, p1];
  }

  private drawCenteredShapeText(
    ctx: CanvasRenderingContext2D,
    el: CanvasElement,
    text: string,
    _theme: CanvasTheme
  ): void {
    const fontSize = el.fontSize ?? 15;
    ctx.font = getCanvasFont(el.fontFamily, fontSize, 500);
    ctx.fillStyle = el.strokeColor;
    const maxW = Math.max(40, el.width - 20);
    const lines = wrapText(ctx, text, maxW);
    const lh = Math.round(fontSize * 1.35);
    const totalH = lines.length * lh;
    const startY = el.y + (el.height - totalH) / 2 + lh / 2;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((line, i) => {
      ctx.fillText(line, el.x + el.width / 2, startY + i * lh);
    });
    ctx.textAlign = 'left';
  }

  private drawStickyText(ctx: CanvasRenderingContext2D, el: CanvasElement, text: string): void {
    const fontSize = el.fontSize ?? 15;
    ctx.font = getCanvasFont(el.fontFamily, fontSize, 500);
    ctx.fillStyle = '#2C241E';
    ctx.textBaseline = 'top';
    const lines = wrapText(ctx, text, Math.max(50, el.width - 24));
    const lh = Math.round(fontSize * 1.4);
    lines.forEach((line, i) => {
      if (el.y + 14 + (i + 1) * lh <= el.y + el.height - 8) {
        ctx.fillText(line, el.x + 12, el.y + 14 + i * lh);
      }
    });
  }

  private drawSelectionOverlay(
    ctx: CanvasRenderingContext2D,
    selected: CanvasElement[],
    zoom: number
  ): void {
    const invZ = 1 / Math.max(0.25, zoom);
    const pad = 6 * invZ;
    const handleSize = 8 * invZ;
    const borderColor = '#E5A92E';
    const handleFill = '#FFE599';
    const handleStroke = '#1B1B1F';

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

    const bx = minX - pad;
    const by = minY - pad;
    const bw = maxX - minX + pad * 2;
    const bh = maxY - minY + pad * 2;

    ctx.save();
    if (selected.length === 1 && selected[0].rotation) {
      const el = selected[0];
      const cx = el.x + el.width / 2;
      const cy = el.y + el.height / 2;
      ctx.translate(cx, cy);
      ctx.rotate(el.rotation);
      ctx.translate(-cx, -cy);
    }

    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.5 * invZ;
    ctx.strokeRect(bx, by, bw, bh);

    // 8 resize handles
    const handles: Array<[number, number]> = [
      [bx, by],
      [bx + bw / 2, by],
      [bx + bw, by],
      [bx + bw, by + bh / 2],
      [bx + bw, by + bh],
      [bx + bw / 2, by + bh],
      [bx, by + bh],
      [bx, by + bh / 2],
    ];

    ctx.fillStyle = handleFill;
    ctx.strokeStyle = handleStroke;
    ctx.lineWidth = 1.3 * invZ;
    for (const [hx, hy] of handles) {
      ctx.beginPath();
      ctx.roundRect(hx - handleSize / 2, hy - handleSize / 2, handleSize, handleSize, 2 * invZ);
      ctx.fill();
      ctx.stroke();
    }

    // Rotation handle on top for single non-openui-frame elements
    if (selected.length === 1 && selected[0].type !== 'openui-frame') {
      const rx = bx + bw / 2;
      const ry = by - 22 * invZ;
      ctx.strokeStyle = borderColor;
      ctx.beginPath();
      ctx.moveTo(rx, by);
      ctx.lineTo(rx, ry + 5 * invZ);
      ctx.stroke();

      ctx.fillStyle = handleFill;
      ctx.strokeStyle = handleStroke;
      ctx.beginPath();
      ctx.arc(rx, ry, 4.8 * invZ, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawDraftingGrid(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    camera: Camera,
    theme: CanvasTheme
  ): void {
    const baseStep = 24;
    const step = baseStep * camera.zoom;
    if (step < 8) return;

    const offsetX = ((camera.x % step) + step) % step;
    const offsetY = ((camera.y % step) + step) % step;

    if (theme.id === 'blueprint') {
      ctx.strokeStyle = theme.canvas.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = offsetX; x < width; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = offsetY; y < height; y += step) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      const majorStep = step * 4;
      const majorX = ((camera.x % majorStep) + majorStep) % majorStep;
      const majorY = ((camera.y % majorStep) + majorStep) % majorStep;
      ctx.strokeStyle = theme.canvas.gridDot;
      ctx.beginPath();
      for (let x = majorX; x < width; x += majorStep) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = majorY; y < height; y += majorStep) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
    } else {
      ctx.fillStyle = theme.canvas.gridDot;
      const dotR = Math.max(0.8, Math.min(1.5, camera.zoom * 1.1));
      for (let x = offsetX; x < width; x += step) {
        for (let y = offsetY; y < height; y += step) {
          ctx.fillRect(x - dotR / 2, y - dotR / 2, dotR, dotR);
        }
      }
    }
  }

  private renderLayoutNode(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    frameId: string,
    frameOriginX: number,
    frameOriginY: number,
    box: LayoutBox,
    state: StateMap,
    style: StyleConfig,
    theme: CanvasTheme,
    interaction: InteractionState,
    animator: SketchAnimator,
    now: number,
    deferredDropdowns: Array<{
      frameX: number;
      frameY: number;
      box: LayoutBox;
      state: StateMap;
      seed: number;
    }>
  ): void {
    const progress = animator.getProgress(box.nodeId, now);
    if (progress <= 0.01) return;

    const isAnimating = progress < 0.995;
    ctx.save();

    if (isAnimating) {
      const revealMargin = 16;
      ctx.globalAlpha = Math.min(1, progress * 1.35);
      ctx.beginPath();
      ctx.rect(
        box.x - revealMargin,
        box.y - revealMargin,
        (box.width + revealMargin * 2) * Math.min(1, progress * 1.12),
        box.height + revealMargin * 2
      );
      ctx.clip();
    }

    const nodeSeed = style.seed + hashString(`${frameId}:${box.nodeId}`);
    const isFrameHover = interaction.hoveredFrameId === frameId;

    switch (box.node.type) {
      case 'Card':
        this.drawCard(ctx, rc, gen, frameId, box, state, style, theme, nodeSeed);
        break;
      case 'Text':
        this.drawText(ctx, box, state, style, theme);
        break;
      case 'Button':
        this.drawButton(ctx, rc, gen, frameId, box, state, style, theme, interaction, isFrameHover, nodeSeed);
        break;
      case 'Toggle':
        this.drawToggle(ctx, rc, gen, frameId, box, state, style, theme, interaction, isFrameHover, nodeSeed);
        break;
      case 'Checkbox':
        this.drawCheckbox(ctx, rc, gen, frameId, box, state, style, theme, interaction, isFrameHover, nodeSeed);
        break;
      case 'Slider':
        this.drawSlider(ctx, rc, gen, frameId, box, state, style, theme, interaction, isFrameHover, nodeSeed);
        break;
      case 'Tabs':
        this.drawTabs(ctx, rc, gen, frameId, box, state, style, theme, interaction, isFrameHover, nodeSeed);
        break;
      case 'Input':
        this.drawInput(ctx, rc, gen, frameId, box, state, style, theme, interaction, isFrameHover, nodeSeed);
        break;
      case 'Metric':
        this.drawMetric(ctx, rc, gen, frameId, box, state, style, theme, nodeSeed);
        break;
      case 'Progress':
        this.drawProgress(ctx, rc, gen, frameId, box, state, style, theme, nodeSeed);
        break;
      case 'BarChart':
        this.drawBarChart(ctx, rc, gen, frameId, box, state, style, theme, interaction, nodeSeed);
        break;
      case 'Sparkline':
        this.drawSparkline(ctx, rc, gen, frameId, box, state, style, theme, nodeSeed);
        break;
      case 'Badge':
        this.drawBadge(ctx, rc, gen, frameId, box, state, style, theme, nodeSeed);
        break;
      case 'Divider':
        this.drawDivider(rc, gen, frameId, box, style, theme, nodeSeed);
        break;
      case 'Table':
        this.drawTable(ctx, rc, gen, frameId, box, state, style, theme, nodeSeed);
        break;
      case 'Select':
        this.drawSelect(ctx, rc, gen, frameId, box, state, style, theme, interaction, isFrameHover, nodeSeed);
        if (
          interaction.openSelectFrameId === frameId &&
          interaction.openSelectId === box.nodeId
        ) {
          deferredDropdowns.push({
            frameX: frameOriginX,
            frameY: frameOriginY,
            box,
            state,
            seed: nodeSeed,
          });
        }
        break;
      case 'Stepper':
        this.drawStepper(ctx, rc, gen, frameId, box, state, style, theme, interaction, isFrameHover, nodeSeed);
        break;
      case 'Diagram':
        this.drawDiagram(ctx, rc, gen, frameId, box, state, style, theme, nodeSeed);
        break;
      case 'StatRing':
        this.drawStatRing(ctx, rc, gen, frameId, box, state, style, theme, nodeSeed);
        break;
      default:
        break;
    }

    for (const child of box.children) {
      this.renderLayoutNode(
        ctx,
        rc,
        gen,
        frameId,
        frameOriginX,
        frameOriginY,
        child,
        state,
        style,
        theme,
        interaction,
        animator,
        now,
        deferredDropdowns
      );
    }

    ctx.restore();
  }

  private drawCard(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    frameId: string,
    box: LayoutBox,
    state: StateMap,
    style: StyleConfig,
    theme: CanvasTheme,
    seed: number
  ): void {
    const tone = resolvePropString(box.node.props.tone, state, 'default');
    const title = resolvePropString(box.node.props.title, state, '');
    const subtitle = resolvePropString(box.node.props.subtitle, state, '');
    const pad = resolvePropNumber(box.node.props.padding, state, 18);

    const fillColor =
      tone === 'accent'
        ? theme.canvas.accentSoft
        : tone === 'subtle'
        ? theme.canvas.surfaceAlt
        : theme.canvas.surface;
    const strokeColor = tone === 'accent' ? theme.canvas.accent : theme.canvas.ink;

    const cacheKey = `card:${frameId}:${box.nodeId}:${box.x.toFixed(1)}:${box.y.toFixed(1)}:${box.width.toFixed(1)}:${box.height.toFixed(1)}:${style.roughness}:${style.edgeStyle}:${theme.id}:${tone}:${seed}`;
    const drawables = this.getOrCreate(cacheKey, () => [
      this.createShapeBox(gen, box.x, box.y, box.width, box.height, style.edgeStyle, 12, {
        roughness: style.roughness,
        bowing: 1.1,
        stroke: strokeColor,
        strokeWidth: 1.5,
        fill: fillColor,
        fillStyle: 'solid',
        seed,
      }),
    ]);

    for (const d of drawables) rc.draw(d);

    if (title) {
      ctx.fillStyle = theme.canvas.ink;
      ctx.font = getCanvasFont(style.fontFamily, 17, 700);
      ctx.textBaseline = 'top';
      ctx.fillText(title, box.x + pad, box.y + pad);

      if (subtitle) {
        ctx.fillStyle = theme.canvas.mutedInk;
        ctx.font = getCanvasFont(style.fontFamily, 12.5, 400);
        ctx.fillText(subtitle, box.x + pad, box.y + pad + 23);
      }
    }
  }

  private drawText(
    ctx: CanvasRenderingContext2D,
    box: LayoutBox,
    state: StateMap,
    style: StyleConfig,
    theme: CanvasTheme
  ): void {
    const sizeStr = resolvePropString(box.node.props.size, state, 'md');
    const weightStr = resolvePropString(box.node.props.weight, state, 'normal');
    const tone = resolvePropString(box.node.props.tone, state, 'default');
    const sizePx = getTextSizePx(sizeStr);
    const weight = weightStr === 'bold' || sizeStr === 'xl' || sizeStr === '2xl' ? 700 : 400;

    ctx.fillStyle = this.resolveToneColor(tone, theme);
    ctx.font = getCanvasFont(style.fontFamily, sizePx, weight);
    ctx.textBaseline = 'top';

    const lineHeight = Math.round(sizePx * 1.42);
    const lines = box.lines ?? [''];
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], box.x, box.y + i * lineHeight);
    }
  }

  private drawButton(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    frameId: string,
    box: LayoutBox,
    state: StateMap,
    style: StyleConfig,
    theme: CanvasTheme,
    interaction: InteractionState,
    isFrameHover: boolean,
    seed: number
  ): void {
    const label = resolvePropString(box.node.props.label ?? box.node.props.text, state, 'Button');
    const variant = resolvePropString(box.node.props.variant, state, 'secondary');
    const isHovered = isFrameHover && interaction.hoveredId === box.nodeId;
    const isActive = isFrameHover && interaction.activeId === box.nodeId;

    const pressOffset = isActive ? 1.5 : 0;
    const bx = box.x + pressOffset;
    const by = box.y + pressOffset;

    const isPrimary = variant === 'primary';
    const isDanger = variant === 'danger';

    let fillColor = isHovered ? theme.canvas.surfaceHover : theme.canvas.surfaceAlt;
    let strokeColor = theme.canvas.ink;
    let textColor = theme.canvas.ink;

    if (isPrimary) {
      fillColor = isHovered ? theme.canvas.primaryBtnHover : theme.canvas.primaryBtnBg;
      strokeColor = '#1B1B1F';
      textColor = theme.canvas.primaryBtnText;
    } else if (isDanger) {
      fillColor = theme.canvas.danger;
      strokeColor = theme.canvas.ink;
      textColor = '#FFFFFF';
    }

    // Solid clean fill for filled primary/danger buttons so labels remain 100% razor-sharp
    const cacheKey = `btn:${frameId}:${box.nodeId}:${bx.toFixed(1)}:${by.toFixed(1)}:${box.width.toFixed(1)}:${box.height.toFixed(1)}:${style.roughness}:${style.edgeStyle}:${theme.id}:${variant}:${isHovered}:${seed}`;
    const drawables = this.getOrCreate(cacheKey, () => {
      const items: Drawable[] = [
        this.createShapeBox(gen, bx, by, box.width, box.height, style.edgeStyle, 9, {
          roughness: Math.min(1.5, style.roughness * 0.85),
          stroke: strokeColor,
          strokeWidth: isHovered ? 2 : 1.5,
          fill: fillColor,
          fillStyle: 'solid',
          seed,
        }),
      ];
      return items;
    });

    for (const d of drawables) rc.draw(d);

    ctx.fillStyle = textColor;
    ctx.font = getCanvasFont(style.fontFamily, 14, 600);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(label, bx + box.width / 2, by + box.height / 2 + 0.5);
    ctx.textAlign = 'left';
  }

  private drawToggle(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    frameId: string,
    box: LayoutBox,
    state: StateMap,
    style: StyleConfig,
    theme: CanvasTheme,
    interaction: InteractionState,
    isFrameHover: boolean,
    seed: number
  ): void {
    const label = resolvePropString(box.node.props.label, state, 'Toggle');
    const bindKey = extractBindKey(box.node.props.bind);
    const checked = bindKey
      ? Boolean(state[bindKey])
      : resolvePropBoolean(box.node.props.value, state, false);
    const isHovered = isFrameHover && interaction.hoveredId === box.nodeId;

    ctx.fillStyle = theme.canvas.ink;
    ctx.font = getCanvasFont(style.fontFamily, 14.5, 400);
    ctx.textBaseline = 'middle';
    ctx.fillText(label, box.x, box.y + box.height / 2);

    const trackW = 46;
    const trackH = 24;
    const tx = box.x + box.width - trackW;
    const ty = box.y + (box.height - trackH) / 2;
    const knobR = 8;
    const knobX = checked ? tx + trackW - knobR - 4 : tx + knobR + 4;
    const knobY = ty + trackH / 2;

    const cacheKey = `toggle:${frameId}:${box.nodeId}:${tx.toFixed(1)}:${ty.toFixed(1)}:${checked}:${isHovered}:${style.roughness}:${style.fillStyle}:${style.edgeStyle}:${theme.id}:${seed}`;
    const drawables = this.getOrCreate(cacheKey, () => [
      this.createShapeBox(gen, tx, ty, trackW, trackH, style.edgeStyle, 12, {
        roughness: style.roughness * 0.85,
        stroke: isHovered ? theme.canvas.accent : theme.canvas.ink,
        strokeWidth: 1.5,
        fill: checked ? theme.canvas.primaryBtnBg : theme.canvas.surfaceAlt,
        fillStyle: 'solid',
        hachureGap: 4,
        fillWeight: 1.4,
        seed,
      }),
      gen.circle(knobX, knobY, knobR * 2, {
        roughness: style.roughness * 0.7,
        stroke: theme.canvas.ink,
        strokeWidth: 1.4,
        fill: theme.canvas.surface,
        fillStyle: 'solid',
        seed: seed + 7,
      }),
    ]);

    for (const d of drawables) rc.draw(d);
  }

  private drawCheckbox(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    frameId: string,
    box: LayoutBox,
    state: StateMap,
    style: StyleConfig,
    theme: CanvasTheme,
    interaction: InteractionState,
    isFrameHover: boolean,
    seed: number
  ): void {
    const bindKey = extractBindKey(box.node.props.bind);
    const checked = bindKey
      ? Boolean(state[bindKey])
      : resolvePropBoolean(box.node.props.checked, state, false);
    const isHovered = isFrameHover && interaction.hoveredId === box.nodeId;

    const size = 20;
    const cx = box.x;
    const cy = box.y + 5;

    const cacheKey = `chk:${frameId}:${box.nodeId}:${cx.toFixed(1)}:${cy.toFixed(1)}:${checked}:${isHovered}:${style.roughness}:${style.fillStyle}:${style.edgeStyle}:${theme.id}:${seed}`;
    const drawables = this.getOrCreate(cacheKey, () => {
      const items: Drawable[] = [
        this.createShapeBox(gen, cx, cy, size, size, style.edgeStyle, 5, {
          roughness: style.roughness * 0.85,
          stroke: checked || isHovered ? theme.canvas.accent : theme.canvas.ink,
          strokeWidth: 1.6,
          fill: checked ? theme.canvas.accentSoft : theme.canvas.surface,
          fillStyle: checked ? style.fillStyle : 'solid',
          hachureGap: 4,
          seed,
        }),
      ];
      if (checked) {
        items.push(
          gen.linearPath(
            [
              [cx + 4, cy + 10.5],
              [cx + 8.5, cy + 15.5],
              [cx + 16.5, cy + 4.5],
            ],
            {
              roughness: style.roughness * 0.7,
              stroke: theme.isDark ? theme.canvas.accent : '#1B1B1F',
              strokeWidth: 2.5,
              seed: seed + 13,
            }
          )
        );
      }
      return items;
    });

    for (const d of drawables) rc.draw(d);

    const lines = box.lines ?? [''];
    ctx.fillStyle = checked ? theme.canvas.mutedInk : theme.canvas.ink;
    ctx.font = getCanvasFont(style.fontFamily, 14.5, 400);
    ctx.textBaseline = 'top';

    for (let i = 0; i < lines.length; i++) {
      const lx = box.x + 30;
      const ly = box.y + 4 + i * 21;
      ctx.fillText(lines[i], lx, ly);
      if (checked) {
        const lineW = ctx.measureText(lines[i]).width;
        ctx.save();
        ctx.strokeStyle = theme.canvas.mutedInk;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(lx - 1, ly + 9);
        ctx.lineTo(lx + lineW + 1, ly + 9);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawSlider(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    frameId: string,
    box: LayoutBox,
    state: StateMap,
    style: StyleConfig,
    theme: CanvasTheme,
    interaction: InteractionState,
    isFrameHover: boolean,
    seed: number
  ): void {
    const label = resolvePropString(box.node.props.label, state, 'Slider');
    const unit = resolvePropString(box.node.props.unit, state, '');
    const prefix = resolvePropString(box.node.props.prefix, state, '');
    const min = resolvePropNumber(box.node.props.min, state, 0);
    const max = resolvePropNumber(box.node.props.max, state, 100);
    const bindKey = extractBindKey(box.node.props.bind);
    const currentVal = bindKey
      ? Number(state[bindKey] ?? min)
      : resolvePropNumber(box.node.props.value, state, min);

    const ratio = max > min ? Math.max(0, Math.min(1, (currentVal - min) / (max - min))) : 0;
    const isHovered = isFrameHover && interaction.hoveredId === box.nodeId;
    const isDragging =
      interaction.draggingSliderFrameId === frameId && interaction.draggingSliderId === box.nodeId;

    ctx.fillStyle = theme.canvas.ink;
    ctx.font = getCanvasFont(style.fontFamily, 14, 500);
    ctx.textBaseline = 'top';
    ctx.fillText(label, box.x, box.y + 2);

    const valText = `${prefix}${formatSmartNumber(currentVal)}${unit}`;
    ctx.fillStyle = theme.canvas.accent;
    ctx.font = getCanvasFont(style.fontFamily, 14, 700);
    ctx.textAlign = 'right';
    ctx.fillText(valText, box.x + box.width, box.y + 2);
    ctx.textAlign = 'left';

    const track = box.sliderTrack ?? {
      x: box.x + 6,
      y: box.y + 32,
      width: box.width - 12,
      height: 16,
    };
    const trackY = track.y + 5;
    const trackH = 7;
    const thumbX = track.x + ratio * track.width;
    const thumbY = trackY + trackH / 2;

    const cacheKey = `slider:${frameId}:${box.nodeId}:${track.x.toFixed(1)}:${trackY.toFixed(1)}:${track.width.toFixed(1)}:${ratio.toFixed(3)}:${isHovered || isDragging}:${style.roughness}:${style.fillStyle}:${style.edgeStyle}:${theme.id}:${seed}`;
    const drawables = this.getOrCreate(cacheKey, () => {
      const items: Drawable[] = [
        this.createShapeBox(gen, track.x, trackY, track.width, trackH, style.edgeStyle, 4, {
          roughness: style.roughness * 0.65,
          stroke: theme.canvas.mutedInk,
          strokeWidth: 1.2,
          fill: theme.canvas.surfaceAlt,
          fillStyle: 'solid',
          seed,
        }),
      ];

      if (ratio > 0.01) {
        items.push(
          this.createShapeBox(
            gen,
            track.x,
            trackY,
            Math.max(4, track.width * ratio),
            trackH,
            style.edgeStyle,
            4,
            {
              roughness: style.roughness * 0.65,
              stroke: theme.canvas.accent,
              strokeWidth: 1.2,
              fill: theme.canvas.accent,
              fillStyle: style.fillStyle,
              hachureGap: 3.5,
              fillWeight: 1.5,
              seed: seed + 3,
            }
          )
        );
      }

      items.push(
        gen.circle(thumbX, thumbY, isDragging ? 19 : isHovered ? 18 : 16, {
          roughness: style.roughness * 0.65,
          stroke: isDragging || isHovered ? (theme.isDark ? theme.canvas.accent : '#1B1B1F') : theme.canvas.ink,
          strokeWidth: isDragging ? 2.4 : 1.7,
          fill: isDragging || isHovered ? theme.canvas.primaryBtnBg : theme.canvas.surface,
          fillStyle: 'solid',
          seed: seed + 9,
        })
      );
      return items;
    });

    for (const d of drawables) rc.draw(d);
  }

  private drawTabs(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    frameId: string,
    box: LayoutBox,
    state: StateMap,
    style: StyleConfig,
    theme: CanvasTheme,
    interaction: InteractionState,
    isFrameHover: boolean,
    seed: number
  ): void {
    const bindKey = extractBindKey(box.node.props.bind);
    const activeVal = bindKey
      ? String(state[bindKey] ?? '')
      : resolvePropString(box.node.props.value, state, '');
    const regions = box.tabRegions ?? [];

    const containerKey = `tabs-bg:${frameId}:${box.nodeId}:${box.x.toFixed(1)}:${box.y.toFixed(1)}:${box.width.toFixed(1)}:${style.roughness}:${style.edgeStyle}:${theme.id}:${seed}`;
    const bgDrawables = this.getOrCreate(containerKey, () => [
      this.createShapeBox(gen, box.x, box.y, box.width, box.height, style.edgeStyle, 9, {
        roughness: style.roughness * 0.85,
        stroke: theme.canvas.mutedInk,
        strokeWidth: 1.3,
        fill: theme.canvas.surfaceAlt,
        fillStyle: 'solid',
        seed,
      }),
    ]);
    for (const d of bgDrawables) rc.draw(d);

    for (const tab of regions) {
      const isSelected = tab.label === activeVal || (activeVal === '' && tab.index === 0);
      const isHovered =
        isFrameHover &&
        interaction.hoveredId === box.nodeId &&
        interaction.hoveredTabIndex === tab.index;

      if (isSelected || isHovered) {
        const tabKey = `tab:${frameId}:${box.nodeId}:${tab.index}:${tab.rect.x.toFixed(1)}:${tab.rect.y.toFixed(1)}:${tab.rect.width.toFixed(1)}:${isSelected}:${style.roughness}:${style.fillStyle}:${style.edgeStyle}:${theme.id}:${seed}`;
        const tabDrawables = this.getOrCreate(tabKey, () => [
          this.createShapeBox(
            gen,
            tab.rect.x,
            tab.rect.y,
            tab.rect.width,
            tab.rect.height,
            style.edgeStyle,
            7,
            {
              roughness: style.roughness * 0.75,
              stroke: isSelected ? theme.canvas.accent : 'transparent',
              strokeWidth: isSelected ? 1.5 : 0,
              fill: isSelected ? theme.canvas.accentSoft : theme.canvas.surfaceHover,
              fillStyle: isSelected ? style.fillStyle : 'solid',
              hachureGap: 5,
              fillWeight: 0.9,
              seed: seed + tab.index * 11,
            }
          ),
        ]);
        for (const d of tabDrawables) rc.draw(d);
      }

      ctx.fillStyle = isSelected ? theme.canvas.ink : theme.canvas.mutedInk;
      ctx.font = getCanvasFont(style.fontFamily, 13.5, isSelected ? 700 : 500);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillText(
        tab.label,
        tab.rect.x + tab.rect.width / 2,
        tab.rect.y + tab.rect.height / 2 + 0.5
      );
      ctx.textAlign = 'left';
    }
  }

  private drawInput(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    frameId: string,
    box: LayoutBox,
    state: StateMap,
    style: StyleConfig,
    theme: CanvasTheme,
    interaction: InteractionState,
    isFrameHover: boolean,
    seed: number
  ): void {
    const label = resolvePropString(box.node.props.label, state, '');
    const placeholder = resolvePropString(box.node.props.placeholder, state, 'Type here...');
    const bindKey = extractBindKey(box.node.props.bind);
    const value = bindKey
      ? String(state[bindKey] ?? '')
      : resolvePropString(box.node.props.value, state, '');

    const isFocused =
      interaction.focusedInputFrameId === frameId && interaction.focusedInputId === box.nodeId;
    const isHovered = isFrameHover && interaction.hoveredId === box.nodeId;

    let fieldY = box.y;
    const fieldH = 38;
    if (label) {
      ctx.fillStyle = theme.canvas.mutedInk;
      ctx.font = getCanvasFont(style.fontFamily, 12.5, 500);
      ctx.textBaseline = 'top';
      ctx.fillText(label, box.x, box.y + 2);
      fieldY = box.y + 22;
    }

    const cacheKey = `input:${frameId}:${box.nodeId}:${box.x.toFixed(1)}:${fieldY.toFixed(1)}:${box.width.toFixed(1)}:${isFocused}:${isHovered}:${style.roughness}:${style.edgeStyle}:${theme.id}:${seed}`;
    const drawables = this.getOrCreate(cacheKey, () => [
      this.createShapeBox(gen, box.x, fieldY, box.width, fieldH, style.edgeStyle, 8, {
        roughness: style.roughness * 0.85,
        stroke: isFocused
          ? theme.canvas.accent
          : isHovered
          ? theme.canvas.ink
          : theme.canvas.mutedInk,
        strokeWidth: isFocused ? 2.1 : 1.4,
        fill: theme.canvas.inputBg,
        fillStyle: 'solid',
        seed,
      }),
    ]);
    for (const d of drawables) rc.draw(d);

    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x + 10, fieldY + 2, box.width - 20, fieldH - 4);
    ctx.clip();

    const displayText = value || placeholder;
    ctx.fillStyle = value ? theme.canvas.ink : theme.canvas.subtleInk;
    ctx.font = getCanvasFont(style.fontFamily, 14, 400);
    ctx.textBaseline = 'middle';

    const textW = ctx.measureText(value).width;
    const maxTextW = box.width - 26;
    const scrollOffset = textW > maxTextW ? textW - maxTextW : 0;

    ctx.fillText(displayText, box.x + 12 - scrollOffset, fieldY + fieldH / 2 + 0.5);

    if (isFocused && interaction.caretVisible) {
      const caretX = box.x + 12 + (value ? textW - scrollOffset : 0) + 1;
      ctx.strokeStyle = theme.canvas.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(caretX, fieldY + 9);
      ctx.lineTo(caretX, fieldY + fieldH - 9);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawMetric(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    frameId: string,
    box: LayoutBox,
    state: StateMap,
    style: StyleConfig,
    theme: CanvasTheme,
    seed: number
  ): void {
    const label = resolvePropString(box.node.props.label, state, 'Metric');
    const value = resolvePropString(box.node.props.value, state, '0');
    const prefix = resolvePropString(box.node.props.prefix, state, '');
    const suffix = resolvePropString(box.node.props.suffix, state, '');
    const delta = resolvePropString(box.node.props.delta ?? box.node.props.sub, state, '');
    const tone = resolvePropString(box.node.props.tone, state, 'default');

    const cacheKey = `metric:${frameId}:${box.nodeId}:${box.x.toFixed(1)}:${box.y.toFixed(1)}:${box.width.toFixed(1)}:${box.height.toFixed(1)}:${style.roughness}:${style.edgeStyle}:${theme.id}:${seed}`;
    const drawables = this.getOrCreate(cacheKey, () => [
      this.createShapeBox(gen, box.x, box.y, box.width, box.height, style.edgeStyle, 10, {
        roughness: style.roughness * 0.9,
        stroke: theme.canvas.ink,
        strokeWidth: 1.35,
        fill: theme.canvas.surfaceAlt,
        fillStyle: 'solid',
        seed,
      }),
    ]);
    for (const d of drawables) rc.draw(d);

    ctx.fillStyle = theme.canvas.mutedInk;
    ctx.font = getCanvasFont(style.fontFamily, 12.5, 500);
    ctx.textBaseline = 'top';
    ctx.fillText(label, box.x + 14, box.y + 12);

    ctx.fillStyle = tone === 'default' ? theme.canvas.ink : this.resolveToneColor(tone, theme);
    ctx.font = getCanvasFont(style.fontFamily, 23, 700);
    ctx.fillText(`${prefix}${value}${suffix}`, box.x + 14, box.y + 32);

    if (delta) {
      const deltaColor = delta.startsWith('+')
        ? theme.canvas.positive
        : delta.startsWith('-')
        ? theme.canvas.danger
        : theme.canvas.mutedInk;
      ctx.fillStyle = deltaColor;
      ctx.font = getCanvasFont(style.fontFamily, 12, 500);
      ctx.fillText(delta, box.x + 14, box.y + 64);
    }
  }

  private drawProgress(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    frameId: string,
    box: LayoutBox,
    state: StateMap,
    style: StyleConfig,
    theme: CanvasTheme,
    seed: number
  ): void {
    const label = resolvePropString(box.node.props.label, state, 'Progress');
    const max = resolvePropNumber(box.node.props.max, state, 100);
    const val = resolvePropNumber(box.node.props.value, state, 0);
    const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((val / max) * 100))) : 0;
    const tone = resolvePropString(box.node.props.tone, state, 'accent');
    const fillColor = this.resolveToneColor(tone, theme);

    ctx.fillStyle = theme.canvas.ink;
    ctx.font = getCanvasFont(style.fontFamily, 13.5, 500);
    ctx.textBaseline = 'top';
    ctx.fillText(label, box.x, box.y + 2);

    ctx.fillStyle = fillColor;
    ctx.font = getCanvasFont(style.fontFamily, 13.5, 700);
    ctx.textAlign = 'right';
    ctx.fillText(`${pct}%`, box.x + box.width, box.y + 2);
    ctx.textAlign = 'left';

    const barY = box.y + 24;
    const barH = 16;
    const fillW = Math.max(0, (box.width * pct) / 100);

    const cacheKey = `prog:${frameId}:${box.nodeId}:${box.x.toFixed(1)}:${barY.toFixed(1)}:${box.width.toFixed(1)}:${pct}:${style.roughness}:${style.fillStyle}:${style.edgeStyle}:${theme.id}:${tone}:${seed}`;
    const drawables = this.getOrCreate(cacheKey, () => {
      const items: Drawable[] = [
        this.createShapeBox(gen, box.x, barY, box.width, barH, style.edgeStyle, 6, {
          roughness: style.roughness * 0.85,
          stroke: theme.canvas.ink,
          strokeWidth: 1.4,
          fill: theme.canvas.surfaceAlt,
          fillStyle: 'solid',
          seed,
        }),
      ];
      if (fillW > 3) {
        items.push(
          this.createShapeBox(gen, box.x + 1, barY + 1, Math.max(4, fillW - 2), barH - 2, style.edgeStyle, 5, {
            roughness: style.roughness * 0.8,
            stroke: fillColor,
            strokeWidth: 1,
            fill: fillColor,
            fillStyle: style.fillStyle,
            hachureGap: 4,
            fillWeight: 1.5,
            seed: seed + 17,
          })
        );
      }
      return items;
    });

    for (const d of drawables) rc.draw(d);
  }

  private drawBarChart(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    frameId: string,
    box: LayoutBox,
    state: StateMap,
    style: StyleConfig,
    theme: CanvasTheme,
    interaction: InteractionState,
    seed: number
  ): void {
    const title = resolvePropString(box.node.props.title, state, '');
    const prefix = resolvePropString(box.node.props.prefix, state, '');
    const suffix = resolvePropString(box.node.props.suffix, state, '');
    const regions = box.barRegions ?? [];
    const baseY = box.y + box.height - 32;

    if (title) {
      ctx.fillStyle = theme.canvas.ink;
      ctx.font = getCanvasFont(style.fontFamily, 15, 700);
      ctx.textBaseline = 'top';
      ctx.fillText(title, box.x, box.y + 4);
    }

    const axisKey = `bar-axis:${frameId}:${box.nodeId}:${box.x.toFixed(1)}:${baseY.toFixed(1)}:${box.width.toFixed(1)}:${style.roughness}:${theme.id}:${seed}`;
    const axisDrawables = this.getOrCreate(axisKey, () => [
      gen.line(box.x + 4, baseY, box.x + box.width - 4, baseY, {
        roughness: style.roughness * 0.8,
        stroke: theme.canvas.ink,
        strokeWidth: 1.5,
        seed,
      }),
    ]);
    for (const d of axisDrawables) rc.draw(d);

    for (let i = 0; i < regions.length; i++) {
      const bar = regions[i];
      const color = theme.canvas.chartPalette[i % theme.canvas.chartPalette.length];
      const isHovered =
        interaction.hoveredBar?.frameId === frameId &&
        interaction.hoveredBar.nodeId === box.nodeId &&
        interaction.hoveredBar.index === i;

      const barKey = `bar:${frameId}:${box.nodeId}:${i}:${bar.rect.x.toFixed(1)}:${bar.rect.y.toFixed(1)}:${bar.rect.width.toFixed(1)}:${bar.rect.height.toFixed(1)}:${isHovered}:${style.roughness}:${style.fillStyle}:${style.edgeStyle}:${theme.id}:${seed}`;
      const drawables = this.getOrCreate(barKey, () => [
        this.createShapeBox(
          gen,
          bar.rect.x,
          bar.rect.y,
          bar.rect.width,
          bar.rect.height,
          style.edgeStyle,
          5,
          {
            roughness: style.roughness * 0.85,
            stroke: isHovered ? theme.canvas.ink : color,
            strokeWidth: isHovered ? 2.2 : 1.5,
            fill: color,
            fillStyle: style.fillStyle,
            hachureGap: 5,
            fillWeight: 1.4,
            seed: seed + i * 29,
          }
        ),
      ]);
      for (const d of drawables) rc.draw(d);

      ctx.fillStyle = theme.canvas.ink;
      ctx.font = getCanvasFont(style.fontFamily, 12, isHovered ? 700 : 500);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(
        `${prefix}${formatSmartNumber(bar.value)}${suffix}`,
        bar.rect.x + bar.rect.width / 2,
        bar.rect.y - 5
      );

      ctx.fillStyle = theme.canvas.mutedInk;
      ctx.font = getCanvasFont(style.fontFamily, 12, 500);
      ctx.textBaseline = 'top';
      ctx.fillText(bar.label, bar.rect.x + bar.rect.width / 2, baseY + 8);
    }
    ctx.textAlign = 'left';
  }

  private drawBarTooltip(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    hovered: NonNullable<InteractionState['hoveredBar']>,
    style: StyleConfig,
    theme: CanvasTheme
  ): void {
    const text = `${hovered.label}: ${formatSmartNumber(hovered.value)}`;
    ctx.font = getCanvasFont(style.fontFamily, 12.5, 600);
    const tw = ctx.measureText(text).width + 20;
    const th = 28;
    const tx = hovered.x - tw / 2;
    const ty = hovered.y - th - 12;

    const d = this.createShapeBox(gen, tx, ty, tw, th, style.edgeStyle, 6, {
      roughness: Math.min(1, style.roughness * 0.5),
      stroke: theme.canvas.accent,
      strokeWidth: 1.4,
      fill: theme.canvas.tooltipBg,
      fillStyle: 'solid',
      seed: style.seed + 777,
    });
    rc.draw(d);

    ctx.fillStyle = theme.canvas.tooltipText;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, tx + tw / 2, ty + th / 2 + 0.5);
    ctx.textAlign = 'left';
  }

  private drawSparkline(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    frameId: string,
    box: LayoutBox,
    state: StateMap,
    style: StyleConfig,
    theme: CanvasTheme,
    seed: number
  ): void {
    const title = resolvePropString(box.node.props.title ?? box.node.props.label, state, '');
    const data = resolvePropNumberArray(box.node.props.data, state);
    const tone = resolvePropString(box.node.props.tone, state, 'accent');
    const strokeColor = this.resolveToneColor(tone, theme);

    const topPad = title ? 26 : 10;
    const bottomPad = 10;
    const plotX = box.x + 6;
    const plotY = box.y + topPad;
    const plotW = Math.max(40, box.width - 12);
    const plotH = Math.max(24, box.height - topPad - bottomPad);

    if (title) {
      ctx.fillStyle = theme.canvas.mutedInk;
      ctx.font = getCanvasFont(style.fontFamily, 12.5, 500);
      ctx.textBaseline = 'top';
      ctx.fillText(title, box.x + 4, box.y + 4);
    }

    if (data.length < 2) return;

    const minV = Math.min(...data);
    const maxV = Math.max(...data);
    const span = Math.max(0.001, maxV - minV);

    const pts: Array<[number, number]> = data.map((v, idx) => [
      plotX + (idx / (data.length - 1)) * plotW,
      plotY + plotH - ((v - minV) / span) * plotH,
    ]);

    const lastVal = data[data.length - 1];
    ctx.fillStyle = strokeColor;
    ctx.font = getCanvasFont(style.fontFamily, 12.5, 700);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(formatSmartNumber(lastVal), box.x + box.width - 4, box.y + 4);
    ctx.textAlign = 'left';

    const cacheKey = `spark:${frameId}:${box.nodeId}:${box.x.toFixed(1)}:${box.y.toFixed(1)}:${box.width.toFixed(1)}:${data.join(',')}:${style.roughness}:${theme.id}:${tone}:${seed}`;
    const drawables = this.getOrCreate(cacheKey, () => {
      const last = pts[pts.length - 1];
      return [
        gen.linearPath(pts, {
          roughness: style.roughness * 0.75,
          stroke: strokeColor,
          strokeWidth: 2.2,
          seed,
        }),
        gen.circle(last[0], last[1], 8, {
          roughness: style.roughness * 0.5,
          stroke: theme.canvas.ink,
          strokeWidth: 1.3,
          fill: strokeColor,
          fillStyle: 'solid',
          seed: seed + 5,
        }),
      ];
    });

    for (const d of drawables) rc.draw(d);
  }

  private drawBadge(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    frameId: string,
    box: LayoutBox,
    state: StateMap,
    style: StyleConfig,
    theme: CanvasTheme,
    seed: number
  ): void {
    const label = resolvePropString(box.node.props.label ?? box.node.props.text, state, 'Badge');
    const tone = resolvePropString(box.node.props.tone, state, 'accent');
    const strokeColor = this.resolveToneColor(tone, theme);

    const cacheKey = `badge:${frameId}:${box.nodeId}:${box.x.toFixed(1)}:${box.y.toFixed(1)}:${box.width.toFixed(1)}:${tone}:${style.roughness}:${style.edgeStyle}:${theme.id}:${seed}`;
    const drawables = this.getOrCreate(cacheKey, () => [
      this.createShapeBox(gen, box.x, box.y, box.width, box.height, style.edgeStyle, 13, {
        roughness: style.roughness * 0.75,
        stroke: strokeColor,
        strokeWidth: 1.35,
        fill: theme.canvas.surfaceAlt,
        fillStyle: 'solid',
        seed,
      }),
    ]);
    for (const d of drawables) rc.draw(d);

    ctx.fillStyle = strokeColor;
    ctx.font = getCanvasFont(style.fontFamily, 12, 600);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(label, box.x + box.width / 2, box.y + box.height / 2 + 0.5);
    ctx.textAlign = 'left';
  }

  private drawDivider(
    rc: RoughCanvas,
    gen: RoughGenerator,
    frameId: string,
    box: LayoutBox,
    style: StyleConfig,
    theme: CanvasTheme,
    seed: number
  ): void {
    const y = box.y + box.height / 2;
    const cacheKey = `div:${frameId}:${box.nodeId}:${box.x.toFixed(1)}:${y.toFixed(1)}:${box.width.toFixed(1)}:${style.roughness}:${theme.id}:${seed}`;
    const drawables = this.getOrCreate(cacheKey, () => [
      gen.line(box.x, y, box.x + box.width, y, {
        roughness: style.roughness * 0.8,
        stroke: theme.canvas.subtleInk,
        strokeWidth: 1.25,
        seed,
      }),
    ]);
    for (const d of drawables) rc.draw(d);
  }

  private drawTable(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    frameId: string,
    box: LayoutBox,
    state: StateMap,
    style: StyleConfig,
    theme: CanvasTheme,
    seed: number
  ): void {
    const columns = resolvePropStringArray(box.node.props.columns, state);
    const rows = resolvePropStringMatrix(box.node.props.rows, state);
    const colWidths = box.tableColWidths ?? [box.width];
    const headerH = 34;
    const rowH = 32;

    const cacheKey = `tbl:${frameId}:${box.nodeId}:${box.x.toFixed(1)}:${box.y.toFixed(1)}:${box.width.toFixed(1)}:${box.height.toFixed(1)}:${rows.length}:${colWidths.length}:${style.roughness}:${style.edgeStyle}:${theme.id}:${seed}`;
    const drawables = this.getOrCreate(cacheKey, () => {
      const list: Drawable[] = [
        this.createShapeBox(gen, box.x, box.y, box.width, box.height, style.edgeStyle, 8, {
          roughness: style.roughness * 0.75,
          stroke: theme.canvas.ink,
          strokeWidth: 1.4,
          fill: theme.canvas.surface,
          fillStyle: 'solid',
          seed,
        }),
        this.createShapeBox(gen, box.x + 1, box.y + 1, box.width - 2, headerH - 1, style.edgeStyle, 7, {
          roughness: style.roughness * 0.5,
          stroke: 'transparent',
          fill: theme.canvas.surfaceAlt,
          fillStyle: 'solid',
          seed: seed + 1,
        }),
        gen.line(box.x, box.y + headerH, box.x + box.width, box.y + headerH, {
          roughness: style.roughness * 0.65,
          stroke: theme.canvas.ink,
          strokeWidth: 1.3,
          seed: seed + 2,
        }),
      ];

      // Row dividers
      for (let r = 1; r < rows.length; r++) {
        const ry = box.y + headerH + r * rowH;
        list.push(
          gen.line(box.x + 2, ry, box.x + box.width - 2, ry, {
            roughness: style.roughness * 0.5,
            stroke: theme.canvas.subtleInk,
            strokeWidth: 0.9,
            seed: seed + 10 + r,
          })
        );
      }

      // Column dividers
      let cx = box.x;
      for (let c = 0; c < colWidths.length - 1; c++) {
        cx += colWidths[c];
        list.push(
          gen.line(cx, box.y + 2, cx, box.y + box.height - 2, {
            roughness: style.roughness * 0.5,
            stroke: theme.canvas.subtleInk,
            strokeWidth: 0.9,
            seed: seed + 40 + c,
          })
        );
      }
      return list;
    });

    for (const d of drawables) rc.draw(d);

    // Header labels
    ctx.font = getCanvasFont(style.fontFamily, 12.5, 700);
    ctx.fillStyle = theme.canvas.mutedInk;
    ctx.textBaseline = 'middle';
    let hx = box.x;
    for (let c = 0; c < colWidths.length; c++) {
      const colLabel = columns[c] ?? '';
      ctx.fillText(colLabel, hx + 10, box.y + headerH / 2 + 0.5, colWidths[c] - 18);
      hx += colWidths[c];
    }

    // Data cells
    ctx.font = getCanvasFont(style.fontFamily, 13, 400);
    ctx.fillStyle = theme.canvas.ink;
    rows.forEach((row, rIdx) => {
      let rx = box.x;
      const ry = box.y + headerH + rIdx * rowH + rowH / 2 + 0.5;
      for (let c = 0; c < colWidths.length; c++) {
        const cell = row[c] ?? '';
        ctx.fillText(cell, rx + 10, ry, colWidths[c] - 18);
        rx += colWidths[c];
      }
    });
  }

  private drawSelect(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    frameId: string,
    box: LayoutBox,
    state: StateMap,
    style: StyleConfig,
    theme: CanvasTheme,
    interaction: InteractionState,
    isFrameHover: boolean,
    seed: number
  ): void {
    const label = resolvePropString(box.node.props.label, state, '');
    const options = resolvePropStringArray(box.node.props.options, state);
    const bindKey = extractBindKey(box.node.props.bind);
    const currentVal = bindKey
      ? String(state[bindKey] ?? options[0] ?? 'Select...')
      : resolvePropString(box.node.props.value, state, options[0] ?? 'Select...');

    const isOpen =
      interaction.openSelectFrameId === frameId && interaction.openSelectId === box.nodeId;
    const isHovered = isFrameHover && interaction.hoveredId === box.nodeId;
    const trigger = box.selectTrigger ?? {
      x: box.x,
      y: label ? box.y + 22 : box.y,
      width: box.width,
      height: 38,
    };

    if (label) {
      ctx.fillStyle = theme.canvas.mutedInk;
      ctx.font = getCanvasFont(style.fontFamily, 12.5, 500);
      ctx.textBaseline = 'top';
      ctx.fillText(label, box.x, box.y + 2);
    }

    const cacheKey = `sel:${frameId}:${box.nodeId}:${trigger.x.toFixed(1)}:${trigger.y.toFixed(1)}:${trigger.width.toFixed(1)}:${isOpen}:${isHovered}:${style.roughness}:${style.edgeStyle}:${theme.id}:${seed}`;
    const drawables = this.getOrCreate(cacheKey, () => [
      this.createShapeBox(gen, trigger.x, trigger.y, trigger.width, trigger.height, style.edgeStyle, 8, {
        roughness: style.roughness * 0.85,
        stroke: isOpen ? theme.canvas.accent : isHovered ? theme.canvas.ink : theme.canvas.mutedInk,
        strokeWidth: isOpen ? 2 : 1.4,
        fill: theme.canvas.inputBg,
        fillStyle: 'solid',
        seed,
      }),
    ]);
    for (const d of drawables) rc.draw(d);

    ctx.fillStyle = theme.canvas.ink;
    ctx.font = getCanvasFont(style.fontFamily, 14, 500);
    ctx.textBaseline = 'middle';
    ctx.fillText(currentVal, trigger.x + 12, trigger.y + trigger.height / 2 + 0.5, trigger.width - 36);

    // Downward chevron
    const cx = trigger.x + trigger.width - 18;
    const cy = trigger.y + trigger.height / 2;
    ctx.strokeStyle = isOpen ? theme.canvas.accent : theme.canvas.mutedInk;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    if (isOpen) {
      ctx.moveTo(cx - 4.5, cy + 2);
      ctx.lineTo(cx, cy - 2.5);
      ctx.lineTo(cx + 4.5, cy + 2);
    } else {
      ctx.moveTo(cx - 4.5, cy - 2);
      ctx.lineTo(cx, cy + 2.5);
      ctx.lineTo(cx + 4.5, cy - 2);
    }
    ctx.stroke();
  }

  private drawSelectMenuOverlay(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    box: LayoutBox,
    state: StateMap,
    style: StyleConfig,
    theme: CanvasTheme,
    interaction: InteractionState,
    seed: number
  ): void {
    const regions = box.selectOptions ?? [];
    if (regions.length === 0) return;
    const bindKey = extractBindKey(box.node.props.bind);
    const currentVal = bindKey ? String(state[bindKey] ?? '') : '';

    const first = regions[0].rect;
    const totalH = regions.length * first.height + 8;
    const menuX = first.x - 2;
    const menuY = first.y - 4;
    const menuW = first.width + 4;

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.16)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = theme.canvas.surface;
    ctx.beginPath();
    ctx.roundRect(menuX, menuY, menuW, totalH, 9);
    ctx.fill();
    ctx.restore();

    rc.draw(
      this.createShapeBox(gen, menuX, menuY, menuW, totalH, style.edgeStyle, 9, {
        roughness: Math.min(1.2, style.roughness * 0.7),
        stroke: theme.canvas.accent,
        strokeWidth: 1.5,
        fill: theme.canvas.surface,
        fillStyle: 'solid',
        seed: seed + 55,
      })
    );

    for (const opt of regions) {
      const isSelected = opt.label === currentVal;
      const isHovered = interaction.hoveredSelectOptionIndex === opt.index;
      if (isSelected || isHovered) {
        ctx.fillStyle = isSelected ? theme.canvas.accentSoft : theme.canvas.surfaceHover;
        ctx.beginPath();
        ctx.roundRect(opt.rect.x + 3, opt.rect.y + 2, opt.rect.width - 6, opt.rect.height - 4, 6);
        ctx.fill();
      }
      ctx.fillStyle = isSelected ? theme.canvas.accent : theme.canvas.ink;
      ctx.font = getCanvasFont(style.fontFamily, 13.5, isSelected ? 700 : 400);
      ctx.textBaseline = 'middle';
      ctx.fillText(opt.label, opt.rect.x + 12, opt.rect.y + opt.rect.height / 2 + 0.5);
    }
  }

  private drawStepper(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    frameId: string,
    box: LayoutBox,
    state: StateMap,
    style: StyleConfig,
    theme: CanvasTheme,
    interaction: InteractionState,
    isFrameHover: boolean,
    seed: number
  ): void {
    const label = resolvePropString(box.node.props.label, state, 'Stepper');
    const unit = resolvePropString(box.node.props.unit, state, '');
    const prefix = resolvePropString(box.node.props.prefix, state, '');
    const bindKey = extractBindKey(box.node.props.bind);
    const val = bindKey
      ? Number(state[bindKey] ?? 0)
      : resolvePropNumber(box.node.props.value, state, 0);

    const regions = box.stepperRegions;
    if (!regions) return;

    const isDecHover =
      isFrameHover && interaction.hoveredId === box.nodeId && interaction.hoveredStepperPart === 'dec';
    const isIncHover =
      isFrameHover && interaction.hoveredId === box.nodeId && interaction.hoveredStepperPart === 'inc';

    ctx.fillStyle = theme.canvas.ink;
    ctx.font = getCanvasFont(style.fontFamily, 14.5, 500);
    ctx.textBaseline = 'middle';
    ctx.fillText(label, box.x, box.y + box.height / 2);

    const cacheKey = `step:${frameId}:${box.nodeId}:${regions.decRect.x.toFixed(1)}:${regions.decRect.y.toFixed(1)}:${isDecHover}:${isIncHover}:${style.roughness}:${style.edgeStyle}:${theme.id}:${seed}`;
    const drawables = this.getOrCreate(cacheKey, () => [
      this.createShapeBox(
        gen,
        regions.decRect.x,
        regions.decRect.y,
        regions.decRect.width,
        regions.decRect.height,
        style.edgeStyle,
        7,
        {
          roughness: style.roughness * 0.75,
          stroke: isDecHover ? theme.canvas.accent : theme.canvas.ink,
          strokeWidth: isDecHover ? 1.8 : 1.4,
          fill: isDecHover ? theme.canvas.accentSoft : theme.canvas.surfaceAlt,
          fillStyle: 'solid',
          seed,
        }
      ),
      this.createShapeBox(
        gen,
        regions.incRect.x,
        regions.incRect.y,
        regions.incRect.width,
        regions.incRect.height,
        style.edgeStyle,
        7,
        {
          roughness: style.roughness * 0.75,
          stroke: isIncHover ? theme.canvas.accent : theme.canvas.ink,
          strokeWidth: isIncHover ? 1.8 : 1.4,
          fill: isIncHover ? theme.canvas.accentSoft : theme.canvas.surfaceAlt,
          fillStyle: 'solid',
          seed: seed + 5,
        }
      ),
    ]);
    for (const d of drawables) rc.draw(d);

    ctx.font = getCanvasFont(style.fontFamily, 16, 700);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = theme.canvas.ink;
    ctx.fillText('−', regions.decRect.x + regions.decRect.width / 2, regions.decRect.y + regions.decRect.height / 2 + 0.5);
    ctx.fillText('+', regions.incRect.x + regions.incRect.width / 2, regions.incRect.y + regions.incRect.height / 2 + 0.5);

    ctx.fillStyle = theme.canvas.accent;
    ctx.font = getCanvasFont(style.fontFamily, 14.5, 700);
    ctx.fillText(
      `${prefix}${formatSmartNumber(val)}${unit}`,
      regions.valueRect.x + regions.valueRect.width / 2,
      regions.valueRect.y + regions.valueRect.height / 2 + 0.5
    );
    ctx.textAlign = 'left';
  }

  private drawDiagram(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    frameId: string,
    box: LayoutBox,
    state: StateMap,
    style: StyleConfig,
    theme: CanvasTheme,
    seed: number
  ): void {
    const mermaidSrc = resolvePropString(box.node.props.mermaid ?? box.node.props.code, state, '');
    const scene = this.getMermaidScene(mermaidSrc);

    const bgKey = `diag-bg:${frameId}:${box.nodeId}:${box.x.toFixed(1)}:${box.y.toFixed(1)}:${box.width.toFixed(1)}:${box.height.toFixed(1)}:${style.roughness}:${style.edgeStyle}:${theme.id}:${seed}`;
    const bgDrawables = this.getOrCreate(bgKey, () => [
      this.createShapeBox(gen, box.x, box.y, box.width, box.height, style.edgeStyle, 10, {
        roughness: style.roughness * 0.75,
        stroke: theme.canvas.subtleInk,
        strokeWidth: 1.2,
        fill: theme.canvas.surfaceAlt,
        fillStyle: 'solid',
        seed,
      }),
    ]);
    for (const d of bgDrawables) rc.draw(d);

    if (scene.nodes.length === 0) return;

    const pad = 12;
    const availW = Math.max(60, box.width - pad * 2);
    const availH = Math.max(60, box.height - pad * 2);
    const scale = Math.min(1, availW / Math.max(1, scene.width), availH / Math.max(1, scene.height));
    const offsetX = box.x + pad + (availW - scene.width * scale) / 2;
    const offsetY = box.y + pad + (availH - scene.height * scale) / 2;

    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    this.drawMermaidSceneDirect(ctx, rc, gen, scene, `${frameId}:${box.nodeId}`, style, theme, seed);
    ctx.restore();
  }

  public drawMermaidSceneDirect(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    scene: MermaidScene,
    cachePrefix: string,
    style: StyleConfig,
    theme: CanvasTheme,
    seed: number
  ): void {
    // 1. Lifelines
    for (let i = 0; i < scene.lifelines.length; i++) {
      const l = scene.lifelines[i];
      const key = `mmd-life:${cachePrefix}:${i}:${l.x}:${l.topY}:${l.bottomY}:${style.roughness}:${theme.id}:${seed}`;
      const ds = this.getOrCreate(key, () => [
        gen.line(l.x, l.topY, l.x, l.bottomY, {
          roughness: Math.min(1, style.roughness * 0.6),
          stroke: theme.canvas.subtleInk,
          strokeWidth: 1.3,
          strokeLineDash: [6, 5],
          seed: seed + i * 7,
        }),
      ]);
      for (const d of ds) rc.draw(d);
    }

    // 2. Edges
    for (let i = 0; i < scene.edges.length; i++) {
      const e = scene.edges[i];
      const key = `mmd-edge:${cachePrefix}:${i}:${e.startX}:${e.startY}:${e.endX}:${e.endY}:${e.style}:${style.roughness}:${theme.id}:${seed}`;
      const ds = this.getOrCreate(key, () => {
        const items: Drawable[] = [
          gen.line(e.startX, e.startY, e.endX, e.endY, {
            roughness: style.roughness * 0.75,
            stroke: theme.canvas.ink,
            strokeWidth: e.style === 'thick' ? 3 : 1.7,
            strokeLineDash: e.style === 'dashed' ? [6, 5] : undefined,
            seed: seed + i * 19 + 5,
          }),
        ];
        if (e.hasArrow) {
          const ang = Math.atan2(e.endY - e.startY, e.endX - e.startX);
          const hl = 11;
          items.push(
            gen.linearPath(
              [
                [e.endX - hl * Math.cos(ang - Math.PI / 6), e.endY - hl * Math.sin(ang - Math.PI / 6)],
                [e.endX, e.endY],
                [e.endX - hl * Math.cos(ang + Math.PI / 6), e.endY - hl * Math.sin(ang + Math.PI / 6)],
              ],
              {
                roughness: style.roughness * 0.5,
                stroke: theme.canvas.ink,
                strokeWidth: 1.7,
                seed: seed + i * 19 + 8,
              }
            )
          );
        }
        return items;
      });
      for (const d of ds) rc.draw(d);

      if (e.label) {
        const mx = (e.startX + e.endX) / 2;
        const my = (e.startY + e.endY) / 2 - (scene.kind === 'sequence' ? 11 : 0);
        ctx.font = getCanvasFont(style.fontFamily, 12, 600);
        const tw = ctx.measureText(e.label).width + 10;
        ctx.fillStyle = theme.canvas.surfaceAlt;
        ctx.beginPath();
        ctx.roundRect(mx - tw / 2, my - 9, tw, 18, 5);
        ctx.fill();
        ctx.fillStyle = theme.canvas.ink;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(e.label, mx, my);
        ctx.textAlign = 'left';
      }
    }

    // 3. Nodes
    for (let i = 0; i < scene.nodes.length; i++) {
      const n = scene.nodes[i];
      const bg = theme.isDark
        ? theme.canvas.surface
        : MERMAID_BG_COLORS[n.colorIndex % MERMAID_BG_COLORS.length];
      const st = theme.isDark
        ? theme.canvas.chartPalette[n.colorIndex % theme.canvas.chartPalette.length]
        : MERMAID_STROKE_COLORS[n.colorIndex % MERMAID_STROKE_COLORS.length];

      const key = `mmd-node:${cachePrefix}:${n.id}:${n.x}:${n.y}:${n.width}:${n.height}:${n.shape}:${style.roughness}:${style.fillStyle}:${theme.id}:${seed}`;
      const ds = this.getOrCreate(key, () => {
        const opts: RoughOptions = {
          roughness: style.roughness * 0.85,
          stroke: st,
          strokeWidth: 1.7,
          fill: bg,
          fillStyle: style.fillStyle === 'solid' ? 'solid' : 'solid',
          seed: seed + i * 23,
        };
        if (n.shape === 'diamond') {
          return [
            gen.polygon(
              [
                [n.x + n.width / 2, n.y],
                [n.x + n.width, n.y + n.height / 2],
                [n.x + n.width / 2, n.y + n.height],
                [n.x, n.y + n.height / 2],
              ],
              opts
            ),
          ];
        }
        if (n.shape === 'circle') {
          return [gen.ellipse(n.x + n.width / 2, n.y + n.height / 2, n.width, n.height, opts)];
        }
        return [
          this.createShapeBox(
            gen,
            n.x,
            n.y,
            n.width,
            n.height,
            n.shape === 'rect' ? 'sharp' : 'round',
            n.shape === 'stadium' ? 24 : 10,
            opts
          ),
        ];
      });
      for (const d of ds) rc.draw(d);

      ctx.fillStyle = theme.isDark ? theme.canvas.ink : '#1E1E1E';
      ctx.font = getCanvasFont(style.fontFamily, 13.5, 600);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(n.label, n.x + n.width / 2, n.y + n.height / 2 + 0.5, n.width - 14);
      ctx.textAlign = 'left';
    }
  }

  private drawStatRing(
    ctx: CanvasRenderingContext2D,
    rc: RoughCanvas,
    gen: RoughGenerator,
    frameId: string,
    box: LayoutBox,
    state: StateMap,
    style: StyleConfig,
    theme: CanvasTheme,
    seed: number
  ): void {
    const label = resolvePropString(box.node.props.label, state, 'Score');
    const max = resolvePropNumber(box.node.props.max, state, 100);
    const val = resolvePropNumber(box.node.props.value, state, 0);
    const suffix = resolvePropString(box.node.props.suffix, state, '%');
    const tone = resolvePropString(box.node.props.tone, state, 'accent');
    const color = this.resolveToneColor(tone, theme);

    const ratio = max > 0 ? Math.max(0, Math.min(1, val / max)) : 0;
    const radius = 38;
    const cx = box.x + box.width / 2;
    const cy = box.y + radius + 10;

    const cacheKey = `ring:${frameId}:${box.nodeId}:${cx.toFixed(1)}:${cy.toFixed(1)}:${ratio.toFixed(2)}:${style.roughness}:${theme.id}:${tone}:${seed}`;
    const drawables = this.getOrCreate(cacheKey, () => {
      const list: Drawable[] = [
        gen.circle(cx, cy, radius * 2, {
          roughness: style.roughness * 0.7,
          stroke: theme.canvas.subtleInk,
          strokeWidth: 7,
          seed,
        }),
      ];
      if (ratio > 0.01) {
        const startAng = -Math.PI / 2;
        const endAng = startAng + Math.PI * 2 * ratio;
        list.push(
          gen.arc(cx, cy, radius * 2, radius * 2, startAng, endAng, false, {
            roughness: style.roughness * 0.6,
            stroke: color,
            strokeWidth: 7.5,
            seed: seed + 5,
          })
        );
      }
      return list;
    });
    for (const d of drawables) rc.draw(d);

    ctx.fillStyle = theme.canvas.ink;
    ctx.font = getCanvasFont(style.fontFamily, 17, 700);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${formatSmartNumber(val)}${suffix}`, cx, cy + 1);

    ctx.fillStyle = theme.canvas.mutedInk;
    ctx.font = getCanvasFont(style.fontFamily, 12.5, 500);
    ctx.textBaseline = 'top';
    ctx.fillText(label, cx, cy + radius + 12);
    ctx.textAlign = 'left';
  }

  private resolveToneColor(tone: string, theme: CanvasTheme): string {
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
  }
}

function clipRayToBox(box: CanvasElement, targetX: number, targetY: number): Point {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const dx = targetX - cx;
  const dy = targetY - cy;
  if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) return { x: cx, y: cy };

  const halfW = box.width / 2 + 4;
  const halfH = box.height / 2 + 4;
  const tx = Math.abs(dx) > 0.001 ? halfW / Math.abs(dx) : Infinity;
  const ty = Math.abs(dy) > 0.001 ? halfH / Math.abs(dy) : Infinity;
  const t = Math.min(tx, ty);
  return { x: cx + dx * t, y: cy + dy * t };
}

export function extractBindKey(prop: unknown): string | null {
  if (typeof prop !== 'string') return null;
  const trimmed = prop.trim();
  if (!trimmed) return null;
  return trimmed.startsWith('@') ? trimmed.slice(1) : trimmed;
}
