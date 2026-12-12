import {
  ComponentType,
  OpenUINode,
  ParseResult,
  ParseWarning,
  PropPrimitive,
  PropValue,
  StateValue,
} from './types';
import { splitTopLevel } from './state';

const VALID_TYPES = new Set<ComponentType>([
  'Stack',
  'Row',
  'Grid',
  'Card',
  'Button',
  'Toggle',
  'Slider',
  'Checkbox',
  'Tabs',
  'Input',
  'Metric',
  'Progress',
  'BarChart',
  'Sparkline',
  'Badge',
  'Divider',
  'Text',
  'Table',
  'Select',
  'Stepper',
  'Diagram',
  'StatRing',
]);

const TYPE_ALIASES: Record<string, ComponentType> = {
  stack: 'Stack',
  vstack: 'Stack',
  column: 'Stack',
  col: 'Stack',
  row: 'Row',
  hstack: 'Row',
  grid: 'Grid',
  card: 'Card',
  panel: 'Card',
  button: 'Button',
  btn: 'Button',
  toggle: 'Toggle',
  switch: 'Toggle',
  slider: 'Slider',
  range: 'Slider',
  checkbox: 'Checkbox',
  check: 'Checkbox',
  tabs: 'Tabs',
  input: 'Input',
  textfield: 'Input',
  metric: 'Metric',
  kpi: 'Metric',
  stat: 'Metric',
  progress: 'Progress',
  progressbar: 'Progress',
  barchart: 'BarChart',
  bar: 'BarChart',
  chart: 'BarChart',
  sparkline: 'Sparkline',
  linechart: 'Sparkline',
  badge: 'Badge',
  tag: 'Badge',
  divider: 'Divider',
  hr: 'Divider',
  text: 'Text',
  heading: 'Text',
  label: 'Text',
  table: 'Table',
  datatable: 'Table',
  select: 'Select',
  dropdown: 'Select',
  stepper: 'Stepper',
  counter: 'Stepper',
  diagram: 'Diagram',
  mermaid: 'Diagram',
  flowchart: 'Diagram',
  statring: 'StatRing',
  ring: 'StatRing',
  gauge: 'StatRing',
  donut: 'StatRing',
};

/**
 * Fault-tolerant line-by-line OpenUI Lang parser designed for live SSE streaming.
 * Supports nested arrays (e.g. Table rows=[[...]]), escaped newlines in Diagram(mermaid="..."),
 * and gracefully skips incomplete lines while streaming.
 */
export function parseOpenUI(source: string): ParseResult {
  const initialState: Record<string, StateValue> = {};
  const nodes = new Map<string, OpenUINode>();
  const nodeOrder: string[] = [];
  const warnings: ParseWarning[] = [];

  const lines = source.split(/\r?\n/);

  for (let idx = 0; idx < lines.length; idx++) {
    const lineNumber = idx + 1;
    const raw = lines[idx].trim();
    if (!raw || raw.startsWith('//') || raw.startsWith('#') || raw.startsWith('```')) {
      continue;
    }

    // 1. State declarations: state key = value
    const stateMatch = raw.match(/^state\s+([a-zA-Z_][\w]*)\s*=\s*(.+)$/);
    if (stateMatch) {
      const key = stateMatch[1];
      const valRaw = stateMatch[2].trim();
      const parsedVal = parseStateLiteral(valRaw);
      if (parsedVal !== null) {
        initialState[key] = parsedVal;
      }
      continue;
    }

    // 2. Component definitions: id = Type(props...)
    const compMatch = raw.match(/^([a-zA-Z_][\w]*)\s*=\s*([a-zA-Z_][\w]*)\s*\((.*)\)\s*;?$/);
    if (!compMatch) {
      if (idx < lines.length - 1) {
        warnings.push({ line: lineNumber, message: `Skipped unparsed line` });
      }
      continue;
    }

    const id = compMatch[1];
    const rawType = compMatch[2];
    const argsBody = compMatch[3].trim();
    const resolvedType = resolveComponentType(rawType);

    if (!resolvedType) {
      warnings.push({ line: lineNumber, message: `Unknown component "${rawType}"` });
      continue;
    }

    const { props, children } = parsePropsAndChildren(argsBody);
    const node: OpenUINode = {
      id,
      type: resolvedType,
      props,
      children,
      lineNumber,
    };

    if (!nodes.has(id)) {
      nodeOrder.push(id);
    }
    nodes.set(id, node);
  }

  // Determine root node: explicit "root" id, or first node not referenced as a child
  let rootId: string | null = null;
  if (nodes.has('root')) {
    rootId = 'root';
  } else if (nodeOrder.length > 0) {
    const referenced = new Set<string>();
    for (const node of nodes.values()) {
      for (const childId of node.children) {
        referenced.add(childId);
      }
    }
    const unreferenced = nodeOrder.find((id) => !referenced.has(id));
    rootId = unreferenced ?? nodeOrder[0];
  }

  const telemetry = computeTelemetry(source, nodes, initialState);

  return {
    initialState,
    nodes,
    nodeOrder,
    rootId,
    warnings,
    telemetry,
  };
}

function resolveComponentType(raw: string): ComponentType | null {
  if (VALID_TYPES.has(raw as ComponentType)) {
    return raw as ComponentType;
  }
  return TYPE_ALIASES[raw.toLowerCase()] ?? null;
}

function parseStateLiteral(raw: string): StateValue | null {
  const s = raw.replace(/;$/, '').trim();
  if (!s) return null;

  if (
    (s.startsWith('"') && s.endsWith('"') && s.length >= 2) ||
    (s.startsWith("'") && s.endsWith("'") && s.length >= 2)
  ) {
    return unescapeQuotes(s.slice(1, -1));
  }
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    return parseFloat(s);
  }
  if (s.startsWith('"') || s.startsWith("'")) {
    return null;
  }
  return s;
}

function parsePropsAndChildren(argsBody: string): {
  props: Record<string, PropValue>;
  children: string[];
} {
  const props: Record<string, PropValue> = {};
  let children: string[] = [];

  if (!argsBody) return { props, children };

  const segments = splitTopLevel(argsBody, ',');

  for (const seg of segments) {
    const trimmed = seg.trim();
    if (!trimmed) continue;

    const eqIdx = findTopLevelEquals(trimmed);
    if (eqIdx === -1) {
      if (!('content' in props) && !('label' in props)) {
        const val = parsePropValue(trimmed);
        if (!Array.isArray(val)) {
          props.content = val;
        }
      }
      continue;
    }

    const key = trimmed.slice(0, eqIdx).trim();
    const valStr = trimmed.slice(eqIdx + 1).trim();

    if (key === 'children') {
      children = parseIdArray(valStr);
    } else {
      props[key] = parsePropValue(valStr);
    }
  }

  return { props, children };
}

function findTopLevelEquals(str: string): number {
  let quote: '"' | "'" | null = null;
  let depthParen = 0;
  let depthBracket = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (quote) {
      if (ch === quote && str[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '(') depthParen++;
    else if (ch === ')') depthParen = Math.max(0, depthParen - 1);
    else if (ch === '[') depthBracket++;
    else if (ch === ']') depthBracket = Math.max(0, depthBracket - 1);
    else if (ch === '=' && depthParen === 0 && depthBracket === 0) {
      return i;
    }
  }
  return -1;
}

function parseIdArray(raw: string): string[] {
  const inner = raw.startsWith('[') && raw.endsWith(']') ? raw.slice(1, -1) : raw;
  return splitTopLevel(inner, ',')
    .map((s) => s.trim().replace(/^["']|["']$/g, ''))
    .filter(Boolean);
}

function parsePropValue(raw: string): PropValue {
  const s = raw.trim();
  if (s.startsWith('[') && s.endsWith(']')) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    const parts = splitTopLevel(inner, ',').map((p) => p.trim()).filter(Boolean);

    // Check for 2D array (e.g., Table rows=[["A", "1"], ["B", "2"]])
    if (parts.length > 0 && parts.every((p) => p.startsWith('[') && p.endsWith(']'))) {
      return parts.map((rowStr) => {
        const rowInner = rowStr.slice(1, -1).trim();
        if (!rowInner) return [];
        return splitTopLevel(rowInner, ',')
          .map((cell) => parsePrimitive(cell.trim()))
          .filter((cell): cell is PropPrimitive => cell !== null);
      });
    }

    return parts
      .map((item) => parsePrimitive(item))
      .filter((item): item is PropPrimitive => item !== null);
  }
  return parsePrimitive(s) ?? '';
}

function parsePrimitive(raw: string): PropPrimitive | null {
  if (!raw) return null;
  if (
    (raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2) ||
    (raw.startsWith("'") && raw.endsWith("'") && raw.length >= 2)
  ) {
    return unescapeQuotes(raw.slice(1, -1));
  }
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(raw)) return parseFloat(raw);
  return raw;
}

function unescapeQuotes(s: string): string {
  return s.replace(/\\"/g, '"').replace(/\\'/g, "'").replace(/\\n/g, '\n');
}

function computeTelemetry(
  source: string,
  nodes: Map<string, OpenUINode>,
  initialState: Record<string, StateValue>
) {
  const componentCount = nodes.size;
  const stateCount = Object.keys(initialState).length;
  const trimmed = source.trim();
  if (!trimmed || componentCount === 0) {
    return {
      componentCount: 0,
      stateCount,
      openuiTokens: 0,
      jsonAstTokens: 0,
      tokensSavedPct: 0,
    };
  }

  const openuiTokens = Math.max(1, Math.ceil(trimmed.length / 3.8));

  const equivalentJson = JSON.stringify(
    {
      schemaVersion: '1.0',
      state: Object.entries(initialState).map(([key, defaultValue]) => ({
        key,
        type: typeof defaultValue,
        defaultValue,
      })),
      elements: Array.from(nodes.values()).map((n) => ({
        id: n.id,
        componentType: n.type,
        properties: n.props,
        childElementIds: n.children,
      })),
    },
    null,
    2
  );

  const jsonAstTokens = Math.max(openuiTokens + 1, Math.ceil(equivalentJson.length / 3.6));
  const tokensSavedPct = Math.max(
    0,
    Math.min(95, Math.round(((jsonAstTokens - openuiTokens) / jsonAstTokens) * 100))
  );

  return {
    componentCount,
    stateCount,
    openuiTokens,
    jsonAstTokens,
    tokensSavedPct,
  };
}
