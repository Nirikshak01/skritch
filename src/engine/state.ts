import { PropValue, StateValue } from './types';

export type StateMap = Record<string, StateValue>;

export class ReactiveStateStore {
  private initial: StateMap = {};
  private current: StateMap = {};
  private listeners = new Set<() => void>();

  syncInitial(nextInitial: StateMap, preserveExisting = true): void {
    const updated: StateMap = { ...nextInitial };
    if (preserveExisting) {
      for (const key of Object.keys(nextInitial)) {
        if (
          key in this.current &&
          (!(key in this.initial) || this.current[key] !== this.initial[key])
        ) {
          updated[key] = this.current[key];
        }
      }
      // Preserve runtime-created keys if still referenced
      for (const key of Object.keys(this.current)) {
        if (!(key in updated)) {
          updated[key] = this.current[key];
        }
      }
    }
    this.initial = { ...nextInitial };
    this.current = updated;
    this.emit();
  }

  resetAll(nextInitial?: StateMap): void {
    if (nextInitial) {
      this.initial = { ...nextInitial };
    }
    this.current = { ...this.initial };
    this.emit();
  }

  getAll(): StateMap {
    return this.current;
  }

  get(key: string): StateValue | undefined {
    return this.current[key];
  }

  set(key: string, value: StateValue): void {
    if (this.current[key] === value) return;
    this.current = { ...this.current, [key]: value };
    this.emit();
  }

  toggle(key: string): void {
    const val = this.current[key];
    this.set(key, !Boolean(val));
  }

  inc(key: string, delta: number): void {
    const cur = Number(this.current[key] ?? 0);
    const next = Math.round((cur + delta) * 1000) / 1000;
    this.set(key, next);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  runAction(actionExpr: string): boolean {
    if (!actionExpr) return false;
    const parts = splitTopLevel(actionExpr, ';');
    let changed = false;

    for (const rawPart of parts) {
      const part = rawPart.trim();
      if (!part) continue;

      const match = part.match(/^([a-zA-Z_][\w]*)\((.*)\)$/);
      if (!match) continue;

      const fn = match[1].toLowerCase();
      const args = splitTopLevel(match[2], ',').map((a) => a.trim()).filter(Boolean);

      if (fn === 'toggle' && args.length >= 1) {
        const key = stripAt(args[0]);
        this.toggle(key);
        changed = true;
      } else if (fn === 'set' && args.length >= 2) {
        const key = stripAt(args[0]);
        const val = parseActionValue(args[1], this.current);
        this.set(key, val);
        changed = true;
      } else if (fn === 'inc' && args.length >= 1) {
        const key = stripAt(args[0]);
        const delta = args[1] !== undefined ? Number(evaluateNumber(args[1], this.current)) : 1;
        this.inc(key, Number.isFinite(delta) ? delta : 1);
        changed = true;
      } else if (fn === 'dec' && args.length >= 1) {
        const key = stripAt(args[0]);
        const delta = args[1] !== undefined ? Number(evaluateNumber(args[1], this.current)) : 1;
        this.inc(key, Number.isFinite(delta) ? -delta : -1);
        changed = true;
      } else if (fn === 'reset') {
        this.resetAll();
        changed = true;
      } else if (fn === 'clear' && args.length >= 1) {
        const key = stripAt(args[0]);
        this.set(key, '');
        changed = true;
      }
    }

    return changed;
  }
}

function stripAt(token: string): string {
  return token.replace(/^@/, '').replace(/^["']|["']$/g, '').trim();
}

function parseActionValue(raw: string, state: StateMap): StateValue {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return interpolateString(trimmed.slice(1, -1), state);
  }
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (trimmed.startsWith('@') && /^[a-zA-Z_][\w]*$/.test(trimmed.slice(1))) {
    const val = state[trimmed.slice(1)];
    if (val !== undefined) return val;
  }
  const num = evaluateNumber(trimmed, state);
  if (num !== null && Number.isFinite(num)) return num;
  return interpolateString(trimmed, state);
}

export function splitTopLevel(input: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let depthParen = 0;
  let depthBracket = 0;
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      current += ch;
      if (ch === quote && input[i - 1] !== '\\') {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }
    if (ch === '(') depthParen++;
    else if (ch === ')') depthParen = Math.max(0, depthParen - 1);
    else if (ch === '[') depthBracket++;
    else if (ch === ']') depthBracket = Math.max(0, depthBracket - 1);

    if (ch === delimiter && depthParen === 0 && depthBracket === 0) {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.length > 0 || result.length > 0) {
    result.push(current);
  }
  return result;
}

/**
 * Resolves @stateKey and @{expr} inside strings.
 */
export function interpolateString(template: string, state: StateMap): string {
  if (!template.includes('@')) return template;

  // First replace @{expression}
  let out = template.replace(/@\{([^}]+)\}/g, (_match, expr: string) => {
    const num = evaluateNumber(expr.trim(), state);
    if (num !== null && Number.isFinite(num)) {
      return formatSmartNumber(num);
    }
    return '';
  });

  // Then replace @identifier
  out = out.replace(/@([a-zA-Z_][\w]*)/g, (_match, key: string) => {
    const val = state[key];
    if (val === undefined) return `@${key}`;
    if (typeof val === 'number') return formatSmartNumber(val);
    if (typeof val === 'boolean') return val ? 'On' : 'Off';
    return String(val);
  });

  return out;
}

export function formatSmartNumber(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (Math.abs(n - Math.round(n)) < 0.001) return String(Math.round(n));
  return String(Math.round(n * 10) / 10);
}

export function resolvePropString(
  value: PropValue | undefined,
  state: StateMap,
  fallback = ''
): string {
  if (value === undefined) return fallback;
  if (Array.isArray(value)) return value.map((v) => (Array.isArray(v) ? v.join(' ') : String(v))).join(', ');
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return formatSmartNumber(value);

  const str = value.trim();
  // Pure arithmetic expression starting with @ or containing math ops with @
  if (str.includes('@') && isLikelyPureExpression(str)) {
    const num = evaluateNumber(str, state);
    if (num !== null && Number.isFinite(num)) {
      return formatSmartNumber(num);
    }
  }
  return interpolateString(value, state);
}

export function resolvePropNumber(
  value: PropValue | undefined,
  state: StateMap,
  fallback = 0
): number {
  if (value === undefined) return fallback;
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (Array.isArray(value)) return fallback;

  const num = evaluateNumber(value, state);
  return num !== null && Number.isFinite(num) ? num : fallback;
}

export function resolvePropBoolean(
  value: PropValue | undefined,
  state: StateMap,
  fallback = false
): boolean {
  if (value === undefined) return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (Array.isArray(value)) return value.length > 0;

  const trimmed = value.trim();
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (trimmed.startsWith('@') && /^[a-zA-Z_][\w]*$/.test(trimmed.slice(1))) {
    return Boolean(state[trimmed.slice(1)]);
  }
  const num = evaluateNumber(trimmed, state);
  if (num !== null) return num !== 0;
  return fallback;
}

export function resolvePropNumberArray(
  value: PropValue | undefined,
  state: StateMap
): number[] {
  if (Array.isArray(value)) {
    return value.map((item) =>
      Array.isArray(item) ? 0 : resolvePropNumber(item, state, 0)
    );
  }
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((s) => resolvePropNumber(s.trim(), state, 0));
  }
  return [];
}

export function resolvePropStringArray(
  value: PropValue | undefined,
  state: StateMap
): string[] {
  if (Array.isArray(value)) {
    return value.map((item) =>
      Array.isArray(item) ? item.join(', ') : resolvePropString(item, state, '')
    );
  }
  if (typeof value === 'string') {
    return value.split(',').map((s) => interpolateString(s.trim(), state));
  }
  return [];
}

export function resolvePropStringMatrix(
  value: PropValue | undefined,
  state: StateMap
): string[][] {
  if (!Array.isArray(value)) return [];
  return value.map((row) => {
    if (Array.isArray(row)) {
      return row.map((cell) => resolvePropString(cell, state, ''));
    }
    return [resolvePropString(row, state, '')];
  });
}

function isLikelyPureExpression(str: string): boolean {
  const s = str.trim();
  if (/^@[a-zA-Z_][\w]*$/.test(s)) return true;
  // Contains only numbers, @vars, operators, parens, whitespace, and math function names
  return /^[\s0-9.@+\-*/^(),a-zA-Z_]+$/.test(s) && /[+\-*/^]/.test(s);
}

/**
 * CSP-safe recursive-descent math expression evaluator supporting:
 * - numbers, @stateVar (booleans coerce to 1/0)
 * - +, -, *, /, ^, unary +/-, parentheses
 * - functions: round, floor, ceil, abs, min, max, clamp
 */
export function evaluateNumber(expr: string, state: StateMap): number | null {
  const tokens = tokenizeExpr(expr);
  if (tokens.length === 0) return null;

  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const parseAddSub = (): number => {
    let left = parseMulDiv();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseMulDiv();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseMulDiv = (): number => {
    let left = parsePow();
    while (peek() === '*' || peek() === '/') {
      const op = consume();
      const right = parsePow();
      left = op === '*' ? left * right : right === 0 ? 0 : left / right;
    }
    return left;
  };

  const parsePow = (): number => {
    let base = parseUnary();
    if (peek() === '^') {
      consume();
      const exp = parsePow();
      base = Math.pow(base, exp);
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const tok = peek();
    if (tok === undefined) return NaN;

    if (tok === '(') {
      consume();
      const val = parseAddSub();
      if (peek() === ')') consume();
      return val;
    }

    if (tok.startsWith('@')) {
      consume();
      const key = tok.slice(1);
      const raw = state[key];
      if (typeof raw === 'number') return raw;
      if (typeof raw === 'boolean') return raw ? 1 : 0;
      if (typeof raw === 'string') {
        const parsed = parseFloat(raw);
        return Number.isFinite(parsed) ? parsed : 0;
      }
      return 0;
    }

    if (/^[0-9.]+$/.test(tok)) {
      consume();
      return parseFloat(tok);
    }

    if (/^[a-zA-Z_][\w]*$/.test(tok)) {
      consume();
      const fnName = tok.toLowerCase();
      if (peek() === '(') {
        consume();
        const args: number[] = [];
        if (peek() !== ')') {
          args.push(parseAddSub());
          while (peek() === ',') {
            consume();
            args.push(parseAddSub());
          }
        }
        if (peek() === ')') consume();
        switch (fnName) {
          case 'round':
            return Math.round(args[0] ?? 0);
          case 'floor':
            return Math.floor(args[0] ?? 0);
          case 'ceil':
            return Math.ceil(args[0] ?? 0);
          case 'abs':
            return Math.abs(args[0] ?? 0);
          case 'min':
            return Math.min(...args);
          case 'max':
            return Math.max(...args);
          case 'clamp':
            return Math.max(args[1] ?? 0, Math.min(args[2] ?? 100, args[0] ?? 0));
          default:
            return NaN;
        }
      }
      // Bare state variable fallback
      if (tok in state) {
        const raw = state[tok];
        if (typeof raw === 'number') return raw;
        if (typeof raw === 'boolean') return raw ? 1 : 0;
      }
      return NaN;
    }

    return NaN;
  };

  try {
    const val = parseAddSub();
    if (pos !== tokens.length || !Number.isFinite(val)) return null;
    return val;
  } catch {
    return null;
  }
}

function tokenizeExpr(expr: string): string[] {
  const tokens: string[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if ('+-*/^(),'.includes(ch)) {
      tokens.push(ch);
      i++;
      continue;
    }
    if (ch === '@') {
      let j = i + 1;
      while (j < expr.length && /[a-zA-Z0-9_]/.test(expr[j])) j++;
      if (j > i + 1) {
        tokens.push(expr.slice(i, j));
        i = j;
        continue;
      }
      return [];
    }
    if (/[0-9.]/.test(ch)) {
      let j = i;
      while (j < expr.length && /[0-9.]/.test(expr[j])) j++;
      tokens.push(expr.slice(i, j));
      i = j;
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let j = i;
      while (j < expr.length && /[a-zA-Z0-9_]/.test(expr[j])) j++;
      tokens.push(expr.slice(i, j));
      i = j;
      continue;
    }
    // Unexpected character: not a pure arithmetic expression
    return [];
  }
  return tokens;
}
