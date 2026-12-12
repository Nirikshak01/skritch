import { CanvasElement, Point, StyleConfig } from './types';

export type MermaidNodeShape = 'rect' | 'round' | 'diamond' | 'circle' | 'stadium';

export interface MermaidNode {
  id: string;
  label: string;
  shape: MermaidNodeShape;
  x: number;
  y: number;
  width: number;
  height: number;
  colorIndex: number;
}

export interface MermaidEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  style: 'solid' | 'dashed' | 'thick' | 'line';
  hasArrow: boolean;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export interface MermaidLifeline {
  id: string;
  x: number;
  topY: number;
  bottomY: number;
}

export interface MermaidScene {
  kind: 'flowchart' | 'sequence';
  direction: 'TD' | 'LR';
  nodes: MermaidNode[];
  edges: MermaidEdge[];
  lifelines: MermaidLifeline[];
  width: number;
  height: number;
}

const NODE_COLORS = [
  '#FFE599', // skritch yellow
  '#D0EBFF', // sky
  '#D3F9D8', // mint
  '#FFF3BF', // amber
  '#FFE3E3', // coral
  '#F3D9FA', // violet
];

const STROKE_COLORS = [
  '#D99B1C',
  '#1971C2',
  '#2F9E44',
  '#E67700',
  '#E03131',
  '#9C36B5',
];

export const MERMAID_TEMPLATES: Array<{ id: string; name: string; code: string }> = [
  {
    id: 'flowchart-auth',
    name: 'Auth Flow (TD)',
    code: `flowchart TD
  A([User Visits App]) --> B{Has Session?}
  B -->|Yes| C[Load Dashboard]
  B -->|No| D[Show Login Form]
  D --> E(Verify Credentials)
  E -->|Valid| C
  E -.->|Invalid| F((Show Error))`,
  },
  {
    id: 'arch-lr',
    name: 'System Architecture (LR)',
    code: `graph LR
  Client([Browser Canvas]) --> API[Edge API Gateway]
  API --> Auth{JWT Auth}
  Auth -->|OK| Engine[OpenUI Parser]
  Engine --> Cache((Rough Cache))
  Engine ==> Renderer[HTML5 Canvas 2D]`,
  },
  {
    id: 'sequence-sse',
    name: 'SSE Streaming (Sequence)',
    code: `sequenceDiagram
  participant User as Designer
  participant App as Skritch
  participant LLM as BYOK Model
  User->>App: Enter UI Prompt
  App->>LLM: POST /chat/completions (stream)
  LLM-->>App: SSE Token Chunks
  App-->>User: Live Rough.js Ink Reveal`,
  },
];

/**
 * Parses Mermaid Flowchart (graph/flowchart TD/LR/TB) and Sequence Diagrams
 * into a clean 2D topological layout with zero external dependencies.
 */
export function parseMermaid(source: string): MermaidScene {
  const cleanLines = source
    .replace(/\\n/g, '\n')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('%%'));

  if (cleanLines.length === 0) {
    return { kind: 'flowchart', direction: 'TD', nodes: [], edges: [], lifelines: [], width: 400, height: 220 };
  }

  const header = cleanLines[0];
  if (/^sequenceDiagram/i.test(header)) {
    return parseSequenceDiagram(cleanLines.slice(1));
  }

  let direction: 'TD' | 'LR' = 'TD';
  const dirMatch = header.match(/^(?:graph|flowchart)\s+(TD|TB|LR|RL|BT)/i);
  const bodyLines = dirMatch ? cleanLines.slice(1) : cleanLines;
  if (dirMatch) {
    const dir = dirMatch[1].toUpperCase();
    direction = dir === 'LR' || dir === 'RL' ? 'LR' : 'TD';
  }

  return parseFlowchart(bodyLines, direction);
}

interface RawNodeInfo {
  id: string;
  label: string;
  shape: MermaidNodeShape;
  order: number;
}

interface RawEdgeInfo {
  from: string;
  to: string;
  label?: string;
  style: 'solid' | 'dashed' | 'thick' | 'line';
  hasArrow: boolean;
}

function parseNodeToken(raw: string): { id: string; label?: string; shape?: MermaidNodeShape } | null {
  const s = raw.trim();
  if (!s) return null;

  // Match shapes in order of longest delimiter first
  const patterns: Array<{ re: RegExp; shape: MermaidNodeShape }> = [
    { re: /^([a-zA-Z0-9_-]+)\s*\(\(\s*"?([^")]+)"?\s*\)\)$/, shape: 'circle' },
    { re: /^([a-zA-Z0-9_-]+)\s*\(\[\s*"?([^"\]]+)"?\s*\]\)$/, shape: 'stadium' },
    { re: /^([a-zA-Z0-9_-]+)\s*\[\[\s*"?([^"\]]+)"?\s*\]\]$/, shape: 'rect' },
    { re: /^([a-zA-Z0-9_-]+)\s*\[\(\s*"?([^")]+)"?\s*\)\]$/, shape: 'stadium' },
    { re: /^([a-zA-Z0-9_-]+)\s*\{\s*"?([^"}]+)"?\s*\}$/, shape: 'diamond' },
    { re: /^([a-zA-Z0-9_-]+)\s*\[\s*"?([^"\]]+)"?\s*\]$/, shape: 'rect' },
    { re: /^([a-zA-Z0-9_-]+)\s*\(\s*"?([^")]+)"?\s*\)$/, shape: 'round' },
    { re: /^([a-zA-Z0-9_-]+)$/, shape: 'rect' },
  ];

  for (const p of patterns) {
    const m = s.match(p.re);
    if (m) {
      return {
        id: m[1],
        label: m[2] !== undefined ? m[2].trim() : undefined,
        shape: m[2] !== undefined ? p.shape : undefined,
      };
    }
  }
  return null;
}

function parseFlowchart(lines: string[], direction: 'TD' | 'LR'): MermaidScene {
  const nodeMap = new Map<string, RawNodeInfo>();
  const edges: RawEdgeInfo[] = [];
  let nodeCounter = 0;

  const upsertNode = (token: { id: string; label?: string; shape?: MermaidNodeShape }) => {
    const existing = nodeMap.get(token.id);
    if (existing) {
      if (token.label) existing.label = token.label;
      if (token.shape) existing.shape = token.shape;
    } else {
      nodeMap.set(token.id, {
        id: token.id,
        label: token.label ?? token.id,
        shape: token.shape ?? 'rect',
        order: nodeCounter++,
      });
    }
  };

  // Edge regex supporting:
  // -->, -.->, ==>, ---, -->|label|, -- label -->, -. label .->, == label ==>
  const edgeRe =
    /^(.+?)\s*(?:--\s*([^->|]+?)\s*-->|-\.\s*([^.|]+?)\s*\.->|==\s*([^=|]+?)\s*==>|(-->|-\.->|==>|---)\s*(?:\|([^|]+)\|)?)\s*(.+)$/;

  for (const rawLine of lines) {
    // Support semicolon-separated statements on a single line
    const statements = rawLine.split(';').map((s) => s.trim()).filter(Boolean);
    for (const stmt of statements) {
      if (/^(subgraph|end|style|classDef|class|click)\b/i.test(stmt)) continue;

      const m = stmt.match(edgeRe);
      if (m) {
        const leftRaw = m[1].trim();
        const rightRaw = m[7].trim();
        const label = (m[2] || m[3] || m[4] || m[6] || '').trim() || undefined;
        let style: RawEdgeInfo['style'] = 'solid';
        let hasArrow = true;

        if (m[3] || m[5] === '-.->') {
          style = 'dashed';
        } else if (m[4] || m[5] === '==>') {
          style = 'thick';
        } else if (m[5] === '---') {
          style = 'line';
          hasArrow = false;
        }

        const leftNode = parseNodeToken(leftRaw);
        const rightNode = parseNodeToken(rightRaw);
        if (leftNode && rightNode) {
          upsertNode(leftNode);
          upsertNode(rightNode);
          edges.push({
            from: leftNode.id,
            to: rightNode.id,
            label,
            style,
            hasArrow,
          });
        }
        continue;
      }

      // Standalone node definition
      const solo = parseNodeToken(stmt);
      if (solo) {
        upsertNode(solo);
      }
    }
  }

  const rawNodes = Array.from(nodeMap.values());
  if (rawNodes.length === 0) {
    return { kind: 'flowchart', direction, nodes: [], edges: [], lifelines: [], width: 400, height: 200 };
  }

  // Topological rank assignment (longest path from sources, cycle-safe)
  const incoming = new Map<string, string[]>();
  const outgoing = new Map<string, string[]>();
  for (const n of rawNodes) {
    incoming.set(n.id, []);
    outgoing.set(n.id, []);
  }
  for (const e of edges) {
    if (e.from !== e.to) {
      outgoing.get(e.from)?.push(e.to);
      incoming.get(e.to)?.push(e.from);
    }
  }

  const rank = new Map<string, number>();
  const roots = rawNodes.filter((n) => (incoming.get(n.id)?.length ?? 0) === 0);
  const queue: string[] = (roots.length > 0 ? roots : [rawNodes[0]]).map((n) => n.id);
  for (const r of queue) rank.set(r, 0);

  let guard = 0;
  while (queue.length > 0 && guard < rawNodes.length * 8) {
    guard++;
    const curr = queue.shift()!;
    const currRank = rank.get(curr) ?? 0;
    for (const nxt of outgoing.get(curr) ?? []) {
      const nextRank = currRank + 1;
      if ((rank.get(nxt) ?? -1) < nextRank && nextRank < rawNodes.length) {
        rank.set(nxt, nextRank);
        queue.push(nxt);
      }
    }
  }
  for (const n of rawNodes) {
    if (!rank.has(n.id)) rank.set(n.id, 0);
  }

  // Group nodes by rank layer
  const layers = new Map<number, RawNodeInfo[]>();
  for (const n of rawNodes) {
    const r = rank.get(n.id) ?? 0;
    if (!layers.has(r)) layers.set(r, []);
    layers.get(r)!.push(n);
  }

  const sortedRanks = Array.from(layers.keys()).sort((a, b) => a - b);

  // Measure each node's box dimensions cleanly
  const sizeMap = new Map<string, { w: number; h: number }>();
  for (const n of rawNodes) {
    const textW = Math.max(70, n.label.length * 8.6);
    if (n.shape === 'diamond') {
      const w = Math.max(136, Math.min(220, textW + 58));
      const h = Math.max(76, Math.min(110, Math.round(w * 0.56)));
      sizeMap.set(n.id, { w, h });
    } else if (n.shape === 'circle') {
      const d = Math.max(82, Math.min(130, textW + 28));
      sizeMap.set(n.id, { w: d, h: d });
    } else {
      const w = Math.max(128, Math.min(230, textW + 36));
      const h = 54;
      sizeMap.set(n.id, { w, h });
    }
  }

  const gapMain = direction === 'TD' ? 74 : 92;
  const gapCross = direction === 'TD' ? 56 : 44;
  const pad = 28;

  const placedNodes = new Map<string, MermaidNode>();

  if (direction === 'TD') {
    // Compute layer widths so every layer is centered horizontally
    const layerWidths = sortedRanks.map((r) => {
      const items = layers.get(r)!;
      const sumW = items.reduce((acc, n) => acc + sizeMap.get(n.id)!.w, 0);
      return sumW + gapCross * Math.max(0, items.length - 1);
    });
    const maxLayerW = Math.max(...layerWidths, 280);
    let cursorY = pad;

    sortedRanks.forEach((r, layerIdx) => {
      const items = layers.get(r)!;
      const layerH = Math.max(...items.map((n) => sizeMap.get(n.id)!.h), 54);
      const thisW = layerWidths[layerIdx];
      let cursorX = pad + (maxLayerW - thisW) / 2;

      items.forEach((n) => {
        const { w, h } = sizeMap.get(n.id)!;
        placedNodes.set(n.id, {
          id: n.id,
          label: n.label,
          shape: n.shape,
          x: Math.round(cursorX),
          y: Math.round(cursorY + (layerH - h) / 2),
          width: w,
          height: h,
          colorIndex: r % NODE_COLORS.length,
        });
        cursorX += w + gapCross;
      });
      cursorY += layerH + gapMain;
    });

    const totalW = Math.round(maxLayerW + pad * 2);
    const totalH = Math.round(cursorY - gapMain + pad);

    return buildFlowchartEdges(placedNodes, edges, direction, totalW, totalH);
  } else {
    // Left-to-Right layout
    const layerHeights = sortedRanks.map((r) => {
      const items = layers.get(r)!;
      const sumH = items.reduce((acc, n) => acc + sizeMap.get(n.id)!.h, 0);
      return sumH + gapCross * Math.max(0, items.length - 1);
    });
    const maxLayerH = Math.max(...layerHeights, 180);
    let cursorX = pad;

    sortedRanks.forEach((r, layerIdx) => {
      const items = layers.get(r)!;
      const layerW = Math.max(...items.map((n) => sizeMap.get(n.id)!.w), 120);
      const thisH = layerHeights[layerIdx];
      let cursorY = pad + (maxLayerH - thisH) / 2;

      items.forEach((n) => {
        const { w, h } = sizeMap.get(n.id)!;
        placedNodes.set(n.id, {
          id: n.id,
          label: n.label,
          shape: n.shape,
          x: Math.round(cursorX + (layerW - w) / 2),
          y: Math.round(cursorY),
          width: w,
          height: h,
          colorIndex: r % NODE_COLORS.length,
        });
        cursorY += h + gapCross;
      });
      cursorX += layerW + gapMain;
    });

    const totalW = Math.round(cursorX - gapMain + pad);
    const totalH = Math.round(maxLayerH + pad * 2);

    return buildFlowchartEdges(placedNodes, edges, direction, totalW, totalH);
  }
}

function buildFlowchartEdges(
  placedNodes: Map<string, MermaidNode>,
  rawEdges: RawEdgeInfo[],
  direction: 'TD' | 'LR',
  width: number,
  height: number
): MermaidScene {
  const resolvedEdges: MermaidEdge[] = [];

  rawEdges.forEach((e, idx) => {
    const a = placedNodes.get(e.from);
    const b = placedNodes.get(e.to);
    if (!a || !b) return;

    const acx = a.x + a.width / 2;
    const acy = a.y + a.height / 2;
    const bcx = b.x + b.width / 2;
    const bcy = b.y + b.height / 2;

    const dx = bcx - acx;
    const dy = bcy - acy;

    let startX = acx;
    let startY = acy;
    let endX = bcx;
    let endY = bcy;

    if (Math.abs(dy) >= Math.abs(dx)) {
      if (dy >= 0) {
        startY = a.y + a.height;
        endY = b.y;
      } else {
        startY = a.y;
        endY = b.y + b.height;
      }
    } else {
      if (dx >= 0) {
        startX = a.x + a.width;
        endX = b.x;
      } else {
        startX = a.x;
        endX = b.x + b.width;
      }
    }

    resolvedEdges.push({
      id: `edge_${idx}_${e.from}_${e.to}`,
      from: e.from,
      to: e.to,
      label: e.label,
      style: e.style,
      hasArrow: e.hasArrow,
      startX: Math.round(startX),
      startY: Math.round(startY),
      endX: Math.round(endX),
      endY: Math.round(endY),
    });
  });

  return {
    kind: 'flowchart',
    direction,
    nodes: Array.from(placedNodes.values()),
    edges: resolvedEdges,
    lifelines: [],
    width,
    height,
  };
}

function parseSequenceDiagram(lines: string[]): MermaidScene {
  const participants = new Map<string, { id: string; label: string }>();
  const messages: Array<{
    from: string;
    to: string;
    label: string;
    dashed: boolean;
  }> = [];

  const ensureParticipant = (id: string, label?: string) => {
    if (!participants.has(id)) {
      participants.set(id, { id, label: label ?? id });
    } else if (label) {
      participants.get(id)!.label = label;
    }
  };

  for (const line of lines) {
    const pMatch = line.match(/^(?:participant|actor)\s+([a-zA-Z0-9_-]+)(?:\s+as\s+(.+))?$/i);
    if (pMatch) {
      ensureParticipant(pMatch[1], pMatch[2]?.trim());
      continue;
    }

    const msgMatch = line.match(
      /^([a-zA-Z0-9_-]+)\s*(-->>|->>|-->|->)\s*([a-zA-Z0-9_-]+)\s*:\s*(.+)$/
    );
    if (msgMatch) {
      const from = msgMatch[1];
      const arrow = msgMatch[2];
      const to = msgMatch[3];
      const label = msgMatch[4].trim();
      ensureParticipant(from);
      ensureParticipant(to);
      messages.push({
        from,
        to,
        label,
        dashed: arrow.startsWith('--'),
      });
    }
  }

  const pList = Array.from(participants.values());
  if (pList.length === 0) {
    return { kind: 'sequence', direction: 'LR', nodes: [], edges: [], lifelines: [], width: 420, height: 220 };
  }

  const boxW = 148;
  const boxH = 46;
  const colGap = 72;
  const pad = 28;
  const msgStepY = 58;
  const topY = pad;
  const bottomY = topY + boxH + 44 + Math.max(1, messages.length) * msgStepY;

  const nodes: MermaidNode[] = [];
  const lifelines: MermaidLifeline[] = [];
  const centerXMap = new Map<string, number>();

  pList.forEach((p, idx) => {
    const x = pad + idx * (boxW + colGap);
    const cx = x + boxW / 2;
    centerXMap.set(p.id, cx);
    nodes.push({
      id: p.id,
      label: p.label,
      shape: 'round',
      x,
      y: topY,
      width: boxW,
      height: boxH,
      colorIndex: idx % NODE_COLORS.length,
    });
    lifelines.push({
      id: `life_${p.id}`,
      x: cx,
      topY: topY + boxH,
      bottomY,
    });
  });

  const edges: MermaidEdge[] = messages.map((m, idx) => {
    const sx = centerXMap.get(m.from) ?? pad;
    const ex = centerXMap.get(m.to) ?? pad + 180;
    const y = topY + boxH + 40 + idx * msgStepY;
    return {
      id: `seq_${idx}`,
      from: m.from,
      to: m.to,
      label: m.label,
      style: m.dashed ? 'dashed' : 'solid',
      hasArrow: true,
      startX: sx,
      startY: y,
      endX: ex,
      endY: y,
    };
  });

  const totalW = pad * 2 + pList.length * boxW + Math.max(0, pList.length - 1) * colGap;
  const totalH = bottomY + pad;

  return {
    kind: 'sequence',
    direction: 'LR',
    nodes,
    edges,
    lifelines,
    width: totalW,
    height: totalH,
  };
}

/**
 * Converts a parsed Mermaid diagram directly into genuine editable Excalidraw-style
 * CanvasElement shapes, arrows, and lifelines so users can drag, recolor, resize, or delete them.
 */
export function mermaidToCanvasElements(
  mermaidCode: string,
  originX: number,
  originY: number,
  style: StyleConfig
): CanvasElement[] {
  const scene = parseMermaid(mermaidCode);
  const elements: CanvasElement[] = [];
  const nodeIdMap = new Map<string, string>();
  const batchPrefix = `mmd_${Date.now().toString(36)}`;

  // 1. Sequence lifelines (behind nodes/arrows)
  scene.lifelines.forEach((life, idx) => {
    elements.push({
      id: `${batchPrefix}_life_${idx}`,
      type: 'line',
      x: originX + life.x,
      y: originY + life.topY,
      width: 2,
      height: life.bottomY - life.topY,
      rotation: 0,
      strokeColor: '#868E96',
      backgroundColor: 'transparent',
      fillStyle: 'solid',
      strokeWidth: 1.4,
      strokeStyle: 'dashed',
      roughness: Math.min(1.2, style.roughness),
      edgeStyle: style.edgeStyle,
      opacity: 85,
      fontFamily: style.fontFamily,
      seed: style.seed + idx * 13 + 3,
      points: [
        { x: 0, y: 0 },
        { x: 0, y: life.bottomY - life.topY },
      ],
    });
  });

  // 2. Diagram Nodes -> editable rectangles, diamonds, ellipses
  scene.nodes.forEach((node, idx) => {
    const elId = `${batchPrefix}_n_${idx}`;
    nodeIdMap.set(node.id, elId);

    const elType: CanvasElement['type'] =
      node.shape === 'diamond'
        ? 'diamond'
        : node.shape === 'circle'
        ? 'ellipse'
        : 'rectangle';

    elements.push({
      id: elId,
      type: elType,
      x: originX + node.x,
      y: originY + node.y,
      width: node.width,
      height: node.height,
      rotation: 0,
      strokeColor: STROKE_COLORS[node.colorIndex % STROKE_COLORS.length],
      backgroundColor: NODE_COLORS[node.colorIndex % NODE_COLORS.length],
      fillStyle: style.fillStyle,
      strokeWidth: 2,
      strokeStyle: 'solid',
      roughness: style.roughness,
      edgeStyle: node.shape === 'rect' ? 'sharp' : 'round',
      opacity: 100,
      fontFamily: style.fontFamily,
      fontSize: 15,
      seed: style.seed + idx * 31 + 17,
      text: node.label,
    });
  });

  // 3. Diagram Edges -> editable arrows / lines with optional node bindings
  scene.edges.forEach((edge, idx) => {
    const minX = Math.min(edge.startX, edge.endX);
    const minY = Math.min(edge.startY, edge.endY);
    const dx = edge.endX - edge.startX;
    const dy = edge.endY - edge.startY;
    const startPt: Point = { x: edge.startX - minX, y: edge.startY - minY };
    const endPt: Point = { x: edge.endX - minX, y: edge.endY - minY };

    elements.push({
      id: `${batchPrefix}_e_${idx}`,
      type: edge.hasArrow ? 'arrow' : 'line',
      x: originX + minX,
      y: originY + minY,
      width: Math.max(4, Math.abs(dx)),
      height: Math.max(4, Math.abs(dy)),
      rotation: 0,
      strokeColor: style.strokeColor || '#1E1E1E',
      backgroundColor: 'transparent',
      fillStyle: 'solid',
      strokeWidth: edge.style === 'thick' ? 3.5 : 2,
      strokeStyle: edge.style === 'dashed' ? 'dashed' : 'solid',
      roughness: style.roughness,
      edgeStyle: style.edgeStyle,
      opacity: 100,
      fontFamily: style.fontFamily,
      fontSize: 13,
      seed: style.seed + idx * 43 + 91,
      points: [startPt, endPt],
      label: edge.label,
      startBindingId: scene.kind === 'flowchart' ? nodeIdMap.get(edge.from) : undefined,
      endBindingId: scene.kind === 'flowchart' ? nodeIdMap.get(edge.to) : undefined,
    });
  });

  return elements;
}
