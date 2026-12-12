/**
 * Regla de Simpson 1/3 compuesta y polinomios interpoladores cuadráticos.
 * Funciones puras, sin dependencias: todo el cálculo numérico de la aplicación está acá.
 */

/**
 * Sₙ = (h/3)·[y₀ + 4y₁ + 2y₂ + 4y₃ + … + 2yₙ₋₂ + 4yₙ₋₁ + yₙ]
 *
 * @param y valores en n+1 nodos equiespaciados (n par, n ≥ 2)
 * @param h distancia entre nodos consecutivos
 */
export function simpsonComposite(y: ArrayLike<number>, h: number): number {
  const n = y.length - 1;
  if (n < 2 || n % 2 !== 0) {
    throw new RangeError(`Simpson 1/3 compuesto requiere n par y n ≥ 2 (n = ${n}).`);
  }
  let odd = 0;
  let even = 0;
  for (let i = 1; i < n; i += 2) odd += y[i];
  for (let i = 2; i < n; i += 2) even += y[i];
  return (h / 3) * (y[0] + 4 * odd + 2 * even + y[n]);
}

/**
 * Polinomio interpolador de Lagrange de grado ≤ 2 por (t₀,y₀), (t₀+h,y₁), (t₀+2h,y₂),
 * evaluado en t = t₀ + s·h con s ∈ [0, 2]:
 *
 *   p(s) = y₀·(s−1)(s−2)/2 − y₁·s(s−2) + y₂·s(s−1)/2
 */
export function quadratic(y0: number, y1: number, y2: number, s: number): number {
  return (y0 * (s - 1) * (s - 2)) / 2 - y1 * s * (s - 2) + (y2 * s * (s - 1)) / 2;
}

/** Integral exacta del polinomio cuadrático sobre sus dos subintervalos: (h/3)(y₀ + 4y₁ + y₂). */
export function panelArea(y0: number, y1: number, y2: number, h: number): number {
  return (h / 3) * (y0 + 4 * y1 + y2);
}

/** Mínimo y máximo del polinomio cuadrático en s ∈ [0, 2] (extremos y vértice). */
export function quadraticRange(y0: number, y1: number, y2: number): { min: number; max: number } {
  let min = Math.min(y0, y2);
  let max = Math.max(y0, y2);
  // p(s) = a·s² + b·s + y0
  const a = (y0 - 2 * y1 + y2) / 2;
  const b = (-3 * y0 + 4 * y1 - y2) / 2;
  if (a !== 0) {
    const vertex = -b / (2 * a);
    if (vertex > 0 && vertex < 2) {
      const value = y0 - (b * b) / (4 * a);
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  return { min, max };
}

/** Una región de Simpson: dos subintervalos consecutivos y su polinomio cuadrático. */
export interface SimpsonPanel {
  /** Posición de la región, desde 0. Usa los nodos 2k, 2k+1 y 2k+2. */
  index: number;
  /** Instantes de los tres nodos, en segundos desde la medianoche. */
  t: [number, number, number];
  /** Irradiancia medida en los tres nodos, en W/m². */
  y: [number, number, number];
  /** Contribución a la integral, en Wh/m². */
  area: number;
  /** Mínimo y máximo del polinomio dentro de la región, en W/m². */
  min: number;
  max: number;
}

export type PartitionCheck =
  | { valid: true; n: number }
  | { valid: false; reason: 'empty' | 'not-multiple' | 'odd'; n: number | null };

/**
 * ¿Se puede aplicar Simpson 1/3 compuesto con paso `stride` (en muestras) entre los
 * índices `start` y `end` de la serie original?
 */
export function checkPartition(start: number, end: number, stride: number): PartitionCheck {
  const length = end - start;
  if (length <= 0) return { valid: false, reason: 'empty', n: null };
  if (length % stride !== 0) return { valid: false, reason: 'not-multiple', n: null };
  const n = length / stride;
  if (n % 2 !== 0) return { valid: false, reason: 'odd', n };
  return { valid: true, n };
}

/** Nodos de integración: mediciones originales tomadas cada `stride` muestras, sin modificar. */
export function pickNodes(
  values: ArrayLike<number>,
  start: number,
  end: number,
  stride: number,
): number[] {
  const nodes: number[] = [];
  for (let i = start; i <= end; i += stride) nodes.push(values[i]);
  return nodes;
}

/**
 * Regiones de Simpson para una lista de nodos.
 * @param t0Seconds instante del primer nodo (s desde medianoche)
 * @param hSeconds paso entre nodos, en segundos
 */
export function buildPanels(nodes: number[], t0Seconds: number, hSeconds: number): SimpsonPanel[] {
  const hHours = hSeconds / 3600;
  const panels: SimpsonPanel[] = [];
  for (let i = 0; i + 2 < nodes.length; i += 2) {
    const [y0, y1, y2] = [nodes[i], nodes[i + 1], nodes[i + 2]];
    const start = t0Seconds + i * hSeconds;
    panels.push({
      index: i / 2,
      t: [start, start + hSeconds, start + 2 * hSeconds],
      y: [y0, y1, y2],
      area: panelArea(y0, y1, y2, hHours),
      ...quadraticRange(y0, y1, y2),
    });
  }
  return panels;
}

/**
 * Menor paso (en muestras) para el que Simpson compuesto es aplicable entre `start` y `end`:
 * la referencia numérica de mayor resolución disponible. `null` si no existe.
 */
export function finestValidStride(start: number, end: number): number | null {
  const length = end - start;
  for (let stride = 1; stride * 2 <= length; stride++) {
    if (checkPartition(start, end, stride).valid) return stride;
  }
  return null;
}
