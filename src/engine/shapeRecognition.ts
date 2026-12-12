import { CanvasElement, Point, StyleConfig } from './types';

/**
 * Draw-to-Shape Engine (Shift+X):
 * Analyzes a raw hand-drawn stroke and auto-snaps it into a clean
 * Rectangle, Diamond, Ellipse, Arrow, or Line CanvasElement.
 */
export function recognizeDrawnShape(
  worldPoints: Point[],
  style: StyleConfig
): CanvasElement | null {
  if (worldPoints.length < 3) return null;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let pathLength = 0;

  for (let i = 0; i < worldPoints.length; i++) {
    const p = worldPoints[i];
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
    if (i > 0) {
      pathLength += Math.hypot(p.x - worldPoints[i - 1].x, p.y - worldPoints[i - 1].y);
    }
  }

  const width = maxX - minX;
  const height = maxY - minY;
  const diag = Math.hypot(width, height);
  if (diag < 18 || pathLength < 20) return null;

  const start = worldPoints[0];
  const end = worldPoints[worldPoints.length - 1];
  const startEndDist = Math.hypot(end.x - start.x, end.y - start.y);
  const closureRatio = startEndDist / diag;

  const baseElement = {
    id: `el_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    rotation: 0,
    strokeColor: style.strokeColor,
    backgroundColor: style.backgroundColor,
    fillStyle: style.fillStyle,
    strokeWidth: style.strokeWidth,
    strokeStyle: style.strokeStyle,
    roughness: style.roughness,
    edgeStyle: style.edgeStyle,
    opacity: style.opacity,
    fontFamily: style.fontFamily,
    seed: Math.floor(Math.random() * 90000) + 1000,
  };

  // 1. Open stroke -> Straight Line or Arrow
  const straightness = startEndDist / Math.max(1, pathLength);
  if (closureRatio > 0.42 && straightness > 0.72) {
    // Detect quick flick/hook at the end -> Arrow, otherwise Line if very straight
    const isArrow = straightness < 0.95 || pathLength > startEndDist * 1.07;
    const relStart: Point = { x: start.x - minX, y: start.y - minY };
    const relEnd: Point = { x: end.x - minX, y: end.y - minY };
    return {
      ...baseElement,
      type: isArrow ? 'arrow' : 'line',
      x: minX,
      y: minY,
      width: Math.max(4, width),
      height: Math.max(4, height),
      backgroundColor: 'transparent',
      points: [relStart, relEnd],
    };
  }

  // 2. Closed (or mostly closed) shape -> Distinguish Ellipse vs Diamond vs Rectangle
  const cx = minX + width / 2;
  const cy = minY + height / 2;
  const rx = Math.max(1, width / 2);
  const ry = Math.max(1, height / 2);

  // Measure average normalized distance to ellipse perimeter vs diamond perimeter vs rectangle perimeter
  let ellipseErr = 0;
  let diamondErr = 0;
  let rectErr = 0;

  for (const p of worldPoints) {
    const nx = Math.abs(p.x - cx) / rx;
    const ny = Math.abs(p.y - cy) / ry;

    // On unit ellipse: nx^2 + ny^2 = 1 -> sqrt(nx^2 + ny^2) = 1
    ellipseErr += Math.abs(Math.hypot(nx, ny) - 1);
    // On unit diamond (L1 norm): nx + ny = 1
    diamondErr += Math.abs(nx + ny - 1);
    // On unit rectangle (L-inf norm): max(nx, ny) = 1
    rectErr += Math.abs(Math.max(nx, ny) - 1);
  }

  const n = worldPoints.length;
  ellipseErr /= n;
  diamondErr /= n;
  rectErr /= n;

  // Bias slightly away from accidental diamonds unless clearly L1-shaped
  let detected: 'rectangle' | 'diamond' | 'ellipse' = 'rectangle';
  if (diamondErr + 0.035 < ellipseErr && diamondErr + 0.035 < rectErr) {
    detected = 'diamond';
  } else if (ellipseErr < rectErr * 0.92) {
    detected = 'ellipse';
  } else {
    detected = 'rectangle';
  }

  return {
    ...baseElement,
    type: detected,
    x: Math.round(minX),
    y: Math.round(minY),
    width: Math.max(36, Math.round(width)),
    height: Math.max(36, Math.round(height)),
  };
}
