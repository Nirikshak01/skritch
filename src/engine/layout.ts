import {
  BarHitRegion,
  CanvasFontFamily,
  LayoutBox,
  OpenUINode,
  ParseResult,
  SelectOptionRegion,
  TabHitRegion,
} from './types';
import {
  resolvePropNumber,
  resolvePropNumberArray,
  resolvePropString,
  resolvePropStringArray,
  resolvePropStringMatrix,
  StateMap,
} from './state';
import { parseMermaid } from './mermaid';

export function getCanvasFont(
  family: CanvasFontFamily,
  sizePx: number,
  weight: 400 | 500 | 600 | 700 = 400
): string {
  switch (family) {
    case 'hand':
      return `${weight} ${sizePx}px "Excalifont", "Shantell Sans", "Patrick Hand", cursive`;
    case 'code':
      return `${weight} ${sizePx}px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace`;
    case 'normal':
    default:
      return `${weight} ${sizePx}px "Inter", -apple-system, BlinkMacSystemFont, sans-serif`;
  }
}

export function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  if (!text) return [''];
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  const safeWidth = Math.max(40, maxWidth);

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= safeWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }

  return lines.length > 0 ? lines : [''];
}

export function getTextSizePx(sizeProp: string): number {
  switch (sizeProp) {
    case '2xl':
      return 28;
    case 'xl':
      return 23;
    case 'lg':
      return 18;
    case 'sm':
      return 13;
    case 'xs':
      return 11.5;
    case 'md':
    default:
      return 15;
  }
}

const INTRINSIC_INLINE_TYPES = new Set(['Button', 'Badge', 'Text']);

/**
 * Two-pass measure & arrange 2D canvas layout engine.
 * Supports explicit root width override (when resizing an OpenUI Frame on canvas).
 */
export function computeLayout(
  parsed: ParseResult,
  state: StateMap,
  ctx: CanvasRenderingContext2D,
  fontFamily: CanvasFontFamily,
  widthOverride?: number
): LayoutBox | null {
  if (!parsed.rootId) return null;
  const rootNode = parsed.nodes.get(parsed.rootId);
  if (!rootNode) return null;

  const rootWidth =
    widthOverride !== undefined && widthOverride > 280
      ? widthOverride
      : resolvePropNumber(rootNode.props.width, state, 820);
  const visited = new Set<string>();

  const measureAndArrange = (
    node: OpenUINode,
    x: number,
    y: number,
    availWidth: number
  ): LayoutBox => {
    if (visited.has(node.id)) {
      return { nodeId: node.id, node, x, y, width: availWidth, height: 0, children: [] };
    }
    visited.add(node.id);

    const explicitWidth =
      node.id !== parsed.rootId && node.props.width !== undefined
        ? Math.min(availWidth, Math.max(80, resolvePropNumber(node.props.width, state, availWidth)))
        : availWidth;

    let box: LayoutBox;

    switch (node.type) {
      case 'Stack':
        box = layoutStack(node, x, y, explicitWidth);
        break;
      case 'Card':
        box = layoutCard(node, x, y, explicitWidth);
        break;
      case 'Row':
        box = layoutRow(node, x, y, explicitWidth);
        break;
      case 'Grid':
        box = layoutGrid(node, x, y, explicitWidth);
        break;
      case 'Text':
        box = layoutText(node, x, y, explicitWidth);
        break;
      case 'Button':
        box = layoutButton(node, x, y, explicitWidth);
        break;
      case 'Badge':
        box = layoutBadge(node, x, y, explicitWidth);
        break;
      case 'Toggle':
        box = layoutToggle(node, x, y, explicitWidth);
        break;
      case 'Checkbox':
        box = layoutCheckbox(node, x, y, explicitWidth);
        break;
      case 'Slider':
        box = layoutSlider(node, x, y, explicitWidth);
        break;
      case 'Tabs':
        box = layoutTabs(node, x, y, explicitWidth);
        break;
      case 'Input':
        box = layoutInput(node, x, y, explicitWidth);
        break;
      case 'Metric':
        box = layoutMetric(node, x, y, explicitWidth);
        break;
      case 'Progress':
        box = layoutProgress(node, x, y, explicitWidth);
        break;
      case 'BarChart':
        box = layoutBarChart(node, x, y, explicitWidth);
        break;
      case 'Sparkline':
        box = layoutSparkline(node, x, y, explicitWidth);
        break;
      case 'Table':
        box = layoutTable(node, x, y, explicitWidth);
        break;
      case 'Select':
        box = layoutSelect(node, x, y, explicitWidth);
        break;
      case 'Stepper':
        box = layoutStepper(node, x, y, explicitWidth);
        break;
      case 'Diagram':
        box = layoutDiagram(node, x, y, explicitWidth);
        break;
      case 'StatRing':
        box = layoutStatRing(node, x, y, explicitWidth);
        break;
      case 'Divider':
        box = {
          nodeId: node.id,
          node,
          x,
          y,
          width: explicitWidth,
          height: 16,
          children: [],
        };
        break;
      default:
        box = {
          nodeId: node.id,
          node,
          x,
          y,
          width: explicitWidth,
          height: 32,
          children: [],
        };
    }

    visited.delete(node.id);
    return box;
  };

  const getChildNodes = (node: OpenUINode): OpenUINode[] => {
    const out: OpenUINode[] = [];
    for (const cid of node.children) {
      const child = parsed.nodes.get(cid);
      if (child) out.push(child);
    }
    return out;
  };

  const layoutStack = (
    node: OpenUINode,
    x: number,
    y: number,
    width: number
  ): LayoutBox => {
    const padding = resolvePropNumber(node.props.padding, state, 0);
    const gap = resolvePropNumber(node.props.gap, state, 14);
    const innerWidth = Math.max(60, width - padding * 2);
    const childNodes = getChildNodes(node);

    let cursorY = y + padding;
    const childBoxes: LayoutBox[] = [];

    for (let i = 0; i < childNodes.length; i++) {
      const childBox = measureAndArrange(childNodes[i], x + padding, cursorY, innerWidth);
      childBoxes.push(childBox);
      cursorY += childBox.height;
      if (i < childNodes.length - 1) {
        cursorY += gap;
      }
    }

    const totalHeight = Math.max(padding * 2, cursorY - y + padding);
    return {
      nodeId: node.id,
      node,
      x,
      y,
      width,
      height: totalHeight,
      children: childBoxes,
    };
  };

  const layoutCard = (
    node: OpenUINode,
    x: number,
    y: number,
    width: number
  ): LayoutBox => {
    const padding = resolvePropNumber(node.props.padding, state, 18);
    const gap = resolvePropNumber(node.props.gap, state, 12);
    const innerWidth = Math.max(60, width - padding * 2);
    const title = resolvePropString(node.props.title, state, '');
    const subtitle = resolvePropString(node.props.subtitle, state, '');

    let cursorY = y + padding;
    if (title) {
      cursorY += 24;
      if (subtitle) {
        cursorY += 18;
      }
      cursorY += 10;
    }

    const childNodes = getChildNodes(node);
    const childBoxes: LayoutBox[] = [];

    for (let i = 0; i < childNodes.length; i++) {
      const childBox = measureAndArrange(childNodes[i], x + padding, cursorY, innerWidth);
      childBoxes.push(childBox);
      cursorY += childBox.height;
      if (i < childNodes.length - 1) {
        cursorY += gap;
      }
    }

    const totalHeight = Math.max(48, cursorY - y + padding);
    return {
      nodeId: node.id,
      node,
      x,
      y,
      width,
      height: totalHeight,
      children: childBoxes,
    };
  };

  const layoutRow = (
    node: OpenUINode,
    x: number,
    y: number,
    width: number
  ): LayoutBox => {
    const gap = resolvePropNumber(node.props.gap, state, 12);
    const align = resolvePropString(node.props.align, state, 'start');
    const childNodes = getChildNodes(node);
    if (childNodes.length === 0) {
      return { nodeId: node.id, node, x, y, width, height: 0, children: [] };
    }

    const allInline = childNodes.every((c) => INTRINSIC_INLINE_TYPES.has(c.type));

    if (allInline) {
      const rows: LayoutBox[][] = [[]];
      let rowX = x;
      let currentRow = rows[0];

      for (const child of childNodes) {
        const intrinsic = measureIntrinsicWidth(child);
        const childW = Math.min(width, intrinsic);
        if (currentRow.length > 0 && rowX - x + childW > width) {
          currentRow = [];
          rows.push(currentRow);
          rowX = x;
        }
        const childBox = measureAndArrange(child, rowX, y, childW);
        currentRow.push(childBox);
        rowX += childBox.width + gap;
      }

      let cursorY = y;
      const flatChildren: LayoutBox[] = [];
      for (let r = 0; r < rows.length; r++) {
        const rowItems = rows[r];
        const rowH = Math.max(...rowItems.map((b) => b.height), 0);
        const totalRowW =
          rowItems.reduce((acc, b) => acc + b.width, 0) + gap * Math.max(0, rowItems.length - 1);

        let shiftX = 0;
        if (align === 'end' || align === 'right') {
          shiftX = Math.max(0, width - totalRowW);
        } else if (align === 'center') {
          shiftX = Math.max(0, (width - totalRowW) / 2);
        }

        const extraBetween =
          align === 'between' && rowItems.length > 1
            ? Math.max(0, (width - totalRowW) / (rowItems.length - 1))
            : 0;

        for (let i = 0; i < rowItems.length; i++) {
          const item = rowItems[i];
          const dy = cursorY - item.y + (rowH - item.height) / 2;
          const dx = shiftX + extraBetween * i;
          offsetBox(item, dx, dy);
          flatChildren.push(item);
        }

        cursorY += rowH;
        if (r < rows.length - 1) cursorY += gap;
      }

      return {
        nodeId: node.id,
        node,
        x,
        y,
        width,
        height: cursorY - y,
        children: flatChildren,
      };
    }

    if (align === 'between' && childNodes.length === 2) {
      const rightW = INTRINSIC_INLINE_TYPES.has(childNodes[1].type)
        ? Math.min(width * 0.45, measureIntrinsicWidth(childNodes[1]))
        : width * 0.35;
      const leftW = Math.max(80, width - rightW - gap);
      const leftBox = measureAndArrange(childNodes[0], x, y, leftW);
      const rightBox = measureAndArrange(childNodes[1], x + width - rightW, y, rightW);
      const rowH = Math.max(leftBox.height, rightBox.height);
      offsetBox(leftBox, 0, (rowH - leftBox.height) / 2);
      offsetBox(rightBox, 0, (rowH - rightBox.height) / 2);
      return {
        nodeId: node.id,
        node,
        x,
        y,
        width,
        height: rowH,
        children: [leftBox, rightBox],
      };
    }

    const hasInlineAndFlex =
      childNodes.some((c) => INTRINSIC_INLINE_TYPES.has(c.type)) &&
      childNodes.some((c) => !INTRINSIC_INLINE_TYPES.has(c.type));

    if (hasInlineAndFlex) {
      let fixedTotal = 0;
      let flexCount = 0;
      const widths: Array<number | null> = childNodes.map((c) => {
        if (INTRINSIC_INLINE_TYPES.has(c.type)) {
          const w = measureIntrinsicWidth(c);
          fixedTotal += w;
          return w;
        }
        flexCount++;
        return null;
      });
      const totalGap = gap * Math.max(0, childNodes.length - 1);
      const flexW = Math.max(120, (width - fixedTotal - totalGap) / Math.max(1, flexCount));

      let cursorX = x;
      const childBoxes: LayoutBox[] = [];
      let maxH = 0;
      for (let i = 0; i < childNodes.length; i++) {
        const w = widths[i] ?? flexW;
        const box = measureAndArrange(childNodes[i], cursorX, y, w);
        childBoxes.push(box);
        cursorX += box.width + gap;
        maxH = Math.max(maxH, box.height);
      }

      for (const b of childBoxes) {
        if (b.height < maxH) {
          const dy = b.node.type === 'Button' ? maxH - b.height : (maxH - b.height) / 2;
          offsetBox(b, 0, dy);
        }
      }

      return {
        nodeId: node.id,
        node,
        x,
        y,
        width,
        height: maxH,
        children: childBoxes,
      };
    }

    const minColWidth = 140;
    const maxColsThatFit = Math.max(1, Math.floor((width + gap) / (minColWidth + gap)));
    const cols = Math.min(childNodes.length, maxColsThatFit);
    const colWidth = (width - gap * (cols - 1)) / cols;

    let cursorY = y;
    const allBoxes: LayoutBox[] = [];

    for (let i = 0; i < childNodes.length; i += cols) {
      const slice = childNodes.slice(i, i + cols);
      const rowBoxes: LayoutBox[] = [];
      let rowH = 0;
      for (let c = 0; c < slice.length; c++) {
        const childBox = measureAndArrange(slice[c], x + c * (colWidth + gap), cursorY, colWidth);
        rowBoxes.push(childBox);
        rowH = Math.max(rowH, childBox.height);
      }
      for (const rb of rowBoxes) {
        if (rb.node.type === 'Card' || rb.node.type === 'Metric') {
          rb.height = rowH;
        }
        allBoxes.push(rb);
      }
      cursorY += rowH;
      if (i + cols < childNodes.length) cursorY += gap;
    }

    return {
      nodeId: node.id,
      node,
      x,
      y,
      width,
      height: cursorY - y,
      children: allBoxes,
    };
  };

  const layoutGrid = (
    node: OpenUINode,
    x: number,
    y: number,
    width: number
  ): LayoutBox => {
    const cols = Math.max(1, Math.min(6, Math.round(resolvePropNumber(node.props.cols, state, 2))));
    const gap = resolvePropNumber(node.props.gap, state, 14);
    const childNodes = getChildNodes(node);
    const colWidth = (width - gap * (cols - 1)) / cols;

    let cursorY = y;
    const allBoxes: LayoutBox[] = [];

    for (let i = 0; i < childNodes.length; i += cols) {
      const rowSlice = childNodes.slice(i, i + cols);
      const rowBoxes: LayoutBox[] = [];
      let rowH = 0;

      for (let c = 0; c < rowSlice.length; c++) {
        const cellX = x + c * (colWidth + gap);
        const childBox = measureAndArrange(rowSlice[c], cellX, cursorY, colWidth);
        rowBoxes.push(childBox);
        rowH = Math.max(rowH, childBox.height);
      }

      for (const rb of rowBoxes) {
        if (rb.node.type === 'Card' || rb.node.type === 'Metric') {
          rb.height = rowH;
        }
        allBoxes.push(rb);
      }

      cursorY += rowH;
      if (i + cols < childNodes.length) {
        cursorY += gap;
      }
    }

    return {
      nodeId: node.id,
      node,
      x,
      y,
      width,
      height: cursorY - y,
      children: allBoxes,
    };
  };

  const layoutText = (
    node: OpenUINode,
    x: number,
    y: number,
    width: number
  ): LayoutBox => {
    const text = resolvePropString(
      node.props.content ?? node.props.text ?? node.props.label,
      state,
      ''
    );
    const sizeStr = resolvePropString(node.props.size, state, 'md');
    const weightStr = resolvePropString(node.props.weight, state, 'normal');
    const sizePx = getTextSizePx(sizeStr);
    const weight = weightStr === 'bold' || sizeStr === 'xl' || sizeStr === '2xl' ? 700 : 400;

    ctx.font = getCanvasFont(fontFamily, sizePx, weight);
    const lines = wrapText(ctx, text, width);
    const lineHeight = Math.round(sizePx * 1.42);
    const height = Math.max(lineHeight, lines.length * lineHeight);

    return {
      nodeId: node.id,
      node,
      x,
      y,
      width,
      height,
      children: [],
      lines,
    };
  };

  const layoutButton = (
    node: OpenUINode,
    x: number,
    y: number,
    availWidth: number
  ): LayoutBox => {
    const label = resolvePropString(node.props.label ?? node.props.text, state, 'Button');
    const fullWidth = Boolean(node.props.fullWidth);
    ctx.font = getCanvasFont(fontFamily, 14, 600);
    const textW = ctx.measureText(label).width;
    const width = fullWidth
      ? availWidth
      : Math.min(availWidth, Math.max(88, Math.ceil(textW + 34)));

    return {
      nodeId: node.id,
      node,
      x,
      y,
      width,
      height: 38,
      children: [],
    };
  };

  const layoutBadge = (
    node: OpenUINode,
    x: number,
    y: number,
    availWidth: number
  ): LayoutBox => {
    const label = resolvePropString(node.props.label ?? node.props.text, state, 'Badge');
    ctx.font = getCanvasFont(fontFamily, 12.5, 600);
    const textW = ctx.measureText(label).width;
    const width = Math.min(availWidth, Math.max(54, Math.ceil(textW + 22)));

    return {
      nodeId: node.id,
      node,
      x,
      y,
      width,
      height: 27,
      children: [],
    };
  };

  const layoutToggle = (
    node: OpenUINode,
    x: number,
    y: number,
    width: number
  ): LayoutBox => ({
    nodeId: node.id,
    node,
    x,
    y,
    width,
    height: 34,
    children: [],
  });

  const layoutCheckbox = (
    node: OpenUINode,
    x: number,
    y: number,
    width: number
  ): LayoutBox => {
    const label = resolvePropString(node.props.label ?? node.props.text, state, 'Task');
    ctx.font = getCanvasFont(fontFamily, 14.5, 400);
    const lines = wrapText(ctx, label, Math.max(60, width - 34));
    const height = Math.max(30, lines.length * 21 + 6);

    return {
      nodeId: node.id,
      node,
      x,
      y,
      width,
      height,
      children: [],
      lines,
    };
  };

  const layoutSlider = (
    node: OpenUINode,
    x: number,
    y: number,
    width: number
  ): LayoutBox => {
    const height = 52;
    return {
      nodeId: node.id,
      node,
      x,
      y,
      width,
      height,
      children: [],
      sliderTrack: {
        x: x + 6,
        y: y + 32,
        width: Math.max(40, width - 12),
        height: 16,
      },
    };
  };

  const layoutTabs = (
    node: OpenUINode,
    x: number,
    y: number,
    width: number
  ): LayoutBox => {
    const options = resolvePropStringArray(node.props.options, state);
    const count = Math.max(1, options.length);
    const height = 40;
    const pad = 4;
    const tabW = (width - pad * 2) / count;

    const tabRegions: TabHitRegion[] = options.map((label, index) => ({
      index,
      label,
      rect: {
        x: x + pad + index * tabW,
        y: y + pad,
        width: tabW,
        height: height - pad * 2,
      },
    }));

    return {
      nodeId: node.id,
      node,
      x,
      y,
      width,
      height,
      children: [],
      tabRegions,
    };
  };

  const layoutInput = (
    node: OpenUINode,
    x: number,
    y: number,
    width: number
  ): LayoutBox => {
    const label = resolvePropString(node.props.label, state, '');
    const height = label ? 62 : 40;
    return {
      nodeId: node.id,
      node,
      x,
      y,
      width,
      height,
      children: [],
    };
  };

  const layoutMetric = (
    node: OpenUINode,
    x: number,
    y: number,
    width: number
  ): LayoutBox => {
    const delta = resolvePropString(node.props.delta ?? node.props.sub, state, '');
    const height = delta ? 92 : 76;
    return {
      nodeId: node.id,
      node,
      x,
      y,
      width,
      height,
      children: [],
    };
  };

  const layoutProgress = (
    node: OpenUINode,
    x: number,
    y: number,
    width: number
  ): LayoutBox => ({
    nodeId: node.id,
    node,
    x,
    y,
    width,
    height: 46,
    children: [],
  });

  const layoutBarChart = (
    node: OpenUINode,
    x: number,
    y: number,
    width: number
  ): LayoutBox => {
    const height = resolvePropNumber(node.props.height, state, 210);
    const title = resolvePropString(node.props.title, state, '');
    const data = resolvePropNumberArray(node.props.data, state);
    const labels = resolvePropStringArray(node.props.labels, state);

    const topPad = title ? 44 : 24;
    const bottomPad = 32;
    const leftPad = 14;
    const rightPad = 14;
    const plotW = Math.max(60, width - leftPad - rightPad);
    const plotH = Math.max(60, height - topPad - bottomPad);
    const maxVal = Math.max(1, ...data.map((d) => Math.abs(d)));

    const barRegions: BarHitRegion[] = [];
    const count = data.length;
    if (count > 0) {
      const slotW = plotW / count;
      const barW = Math.max(16, Math.min(64, slotW * 0.56));
      for (let i = 0; i < count; i++) {
        const val = data[i];
        const barH = Math.max(4, (Math.max(0, val) / maxVal) * plotH);
        const bx = x + leftPad + i * slotW + (slotW - barW) / 2;
        const by = y + topPad + (plotH - barH);
        barRegions.push({
          index: i,
          label: labels[i] ?? `#${i + 1}`,
          value: val,
          rect: { x: bx, y: by, width: barW, height: barH },
        });
      }
    }

    return {
      nodeId: node.id,
      node,
      x,
      y,
      width,
      height,
      children: [],
      barRegions,
    };
  };

  const layoutSparkline = (
    node: OpenUINode,
    x: number,
    y: number,
    width: number
  ): LayoutBox => {
    const height = resolvePropNumber(node.props.height, state, 86);
    return {
      nodeId: node.id,
      node,
      x,
      y,
      width,
      height,
      children: [],
    };
  };

  const layoutTable = (
    node: OpenUINode,
    x: number,
    y: number,
    width: number
  ): LayoutBox => {
    const columns = resolvePropStringArray(node.props.columns, state);
    const rows = resolvePropStringMatrix(node.props.rows, state);
    const colCount = Math.max(1, columns.length, ...rows.map((r) => r.length));
    const colW = width / colCount;
    const headerH = 34;
    const rowH = 32;
    const totalH = headerH + Math.max(1, rows.length) * rowH;

    return {
      nodeId: node.id,
      node,
      x,
      y,
      width,
      height: totalH,
      children: [],
      tableColWidths: Array.from({ length: colCount }, () => colW),
      tableRowHeights: [headerH, ...rows.map(() => rowH)],
    };
  };

  const layoutSelect = (
    node: OpenUINode,
    x: number,
    y: number,
    width: number
  ): LayoutBox => {
    const label = resolvePropString(node.props.label, state, '');
    const options = resolvePropStringArray(node.props.options, state);
    const triggerY = label ? y + 22 : y;
    const triggerH = 38;
    const totalH = label ? 62 : 40;
    const optH = 32;

    const selectOptions: SelectOptionRegion[] = options.map((opt, index) => ({
      index,
      label: opt,
      rect: {
        x: x + 2,
        y: triggerY + triggerH + 4 + index * optH,
        width: width - 4,
        height: optH,
      },
    }));

    return {
      nodeId: node.id,
      node,
      x,
      y,
      width,
      height: totalH,
      children: [],
      selectTrigger: { x, y: triggerY, width, height: triggerH },
      selectOptions,
    };
  };

  const layoutStepper = (
    node: OpenUINode,
    x: number,
    y: number,
    width: number
  ): LayoutBox => {
    const height = 38;
    const btnSize = 32;
    const valW = 54;
    const ctrlTotal = btnSize * 2 + valW + 8;
    const startX = x + Math.max(0, width - ctrlTotal);
    const cy = y + (height - btnSize) / 2;

    return {
      nodeId: node.id,
      node,
      x,
      y,
      width,
      height,
      children: [],
      stepperRegions: {
        decRect: { x: startX, y: cy, width: btnSize, height: btnSize },
        valueRect: { x: startX + btnSize + 4, y: cy, width: valW, height: btnSize },
        incRect: { x: startX + btnSize + valW + 8, y: cy, width: btnSize, height: btnSize },
      },
    };
  };

  const layoutDiagram = (
    node: OpenUINode,
    x: number,
    y: number,
    width: number
  ): LayoutBox => {
    const mermaidSrc = resolvePropString(node.props.mermaid ?? node.props.code, state, '');
    const explicitH = node.props.height !== undefined ? resolvePropNumber(node.props.height, state, 220) : null;
    let height = explicitH ?? 220;
    if (!explicitH && mermaidSrc) {
      const scene = parseMermaid(mermaidSrc);
      const scale = Math.min(1, (width - 20) / Math.max(1, scene.width));
      height = Math.max(150, Math.min(380, Math.round(scene.height * scale + 28)));
    }
    return {
      nodeId: node.id,
      node,
      x,
      y,
      width,
      height,
      children: [],
    };
  };

  const layoutStatRing = (
    node: OpenUINode,
    x: number,
    y: number,
    width: number
  ): LayoutBox => {
    const size = Math.min(width, 128);
    return {
      nodeId: node.id,
      node,
      x,
      y,
      width,
      height: Math.max(118, size),
      children: [],
    };
  };

  const measureIntrinsicWidth = (node: OpenUINode): number => {
    if (node.type === 'Button') {
      const label = resolvePropString(node.props.label ?? node.props.text, state, 'Button');
      ctx.font = getCanvasFont(fontFamily, 14, 600);
      return Math.max(88, Math.ceil(ctx.measureText(label).width + 34));
    }
    if (node.type === 'Badge') {
      const label = resolvePropString(node.props.label ?? node.props.text, state, 'Badge');
      ctx.font = getCanvasFont(fontFamily, 12.5, 600);
      return Math.max(54, Math.ceil(ctx.measureText(label).width + 22));
    }
    if (node.type === 'Text') {
      const text = resolvePropString(
        node.props.content ?? node.props.text ?? node.props.label,
        state,
        ''
      );
      const sizePx = getTextSizePx(resolvePropString(node.props.size, state, 'md'));
      ctx.font = getCanvasFont(fontFamily, sizePx, 400);
      return Math.ceil(ctx.measureText(text).width + 4);
    }
    return 180;
  };

  return measureAndArrange(rootNode, 0, 0, rootWidth);
}

export function offsetBox(box: LayoutBox, dx: number, dy: number): void {
  if (dx === 0 && dy === 0) return;
  box.x += dx;
  box.y += dy;
  if (box.sliderTrack) {
    box.sliderTrack.x += dx;
    box.sliderTrack.y += dy;
  }
  if (box.tabRegions) {
    for (const t of box.tabRegions) {
      t.rect.x += dx;
      t.rect.y += dy;
    }
  }
  if (box.barRegions) {
    for (const b of box.barRegions) {
      b.rect.x += dx;
      b.rect.y += dy;
    }
  }
  if (box.stepperRegions) {
    box.stepperRegions.decRect.x += dx;
    box.stepperRegions.decRect.y += dy;
    box.stepperRegions.valueRect.x += dx;
    box.stepperRegions.valueRect.y += dy;
    box.stepperRegions.incRect.x += dx;
    box.stepperRegions.incRect.y += dy;
  }
  if (box.selectTrigger) {
    box.selectTrigger.x += dx;
    box.selectTrigger.y += dy;
  }
  if (box.selectOptions) {
    for (const o of box.selectOptions) {
      o.rect.x += dx;
      o.rect.y += dy;
    }
  }
  for (const child of box.children) {
    offsetBox(child, dx, dy);
  }
}

export function flattenLayoutBoxes(root: LayoutBox | null): LayoutBox[] {
  if (!root) return [];
  const list: LayoutBox[] = [];
  const walk = (box: LayoutBox) => {
    list.push(box);
    for (const child of box.children) {
      walk(child);
    }
  };
  walk(root);
  return list;
}
