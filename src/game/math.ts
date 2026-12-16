import type { Rect, Vector2 } from './types';

export function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Frame-rate independent exponential smoothing */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

/** Normalize a 2D input vector so diagonal movement matches cardinal speed */
export function normalizeVector(x: number, y: number): Vector2 {
  const lenSq = x * x + y * y;
  if (lenSq === 0) {
    return { x: 0, y: 0 };
  }
  if (lenSq <= 1 && (x === 0 || y === 0)) {
    return { x, y };
  }
  const len = Math.sqrt(lenSq);
  return { x: x / len, y: y / len };
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}
