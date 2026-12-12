import { describe, expect, it } from 'vitest';
import {
  buildPanels,
  checkPartition,
  finestValidStride,
  panelArea,
  pickNodes,
  quadratic,
  quadraticRange,
  simpsonComposite,
} from './simpson';

/** n+1 nodos equiespaciados de f en [a, b]. */
function sample(f: (x: number) => number, a: number, b: number, n: number): number[] {
  return Array.from({ length: n + 1 }, (_, i) => f(a + (i * (b - a)) / n));
}

describe('simpsonComposite', () => {
  it('es exacta para polinomios de grado ≤ 3', () => {
    // ∫₀² (x³ − 2x² + 3x − 1) dx = 4 − 16/3 + 6 − 2 = 8/3
    const f = (x: number) => x ** 3 - 2 * x ** 2 + 3 * x - 1;
    for (const n of [2, 4, 10]) {
      expect(simpsonComposite(sample(f, 0, 2, n), 2 / n)).toBeCloseTo(8 / 3, 12);
    }
  });

  it('aproxima ∫₀^π sen x dx = 2 con error O(h⁴)', () => {
    const error = (n: number) =>
      Math.abs(simpsonComposite(sample(Math.sin, 0, Math.PI, n), Math.PI / n) - 2);
    expect(error(10)).toBeLessThan(1.2e-4);
    expect(error(100)).toBeLessThan(1.1e-8);
    // Al dividir h por 2 el error se divide aproximadamente por 2⁴ = 16.
    expect(error(20) / error(40)).toBeGreaterThan(15.5);
    expect(error(20) / error(40)).toBeLessThan(16.5);
  });

  it('aproxima ∫₀¹ eˣ dx = e − 1 dentro de la cota teórica del error', () => {
    // |error| ≤ (b − a)·h⁴/180 · máx|f⁗| = h⁴/180 · e
    const h = 1 / 20;
    const error = Math.abs(simpsonComposite(sample(Math.exp, 0, 1, 20), h) - (Math.E - 1));
    expect(error).toBeGreaterThan(0);
    expect(error).toBeLessThan((h ** 4 / 180) * Math.E);
  });

  it('reproduce un ejemplo calculado a mano', () => {
    // h = 0,5; nodos 0, 1, 4, 9, 16  ->  (0,5/3)·(0 + 4·1 + 2·4 + 4·9 + 16) = 32/3
    expect(simpsonComposite([0, 1, 4, 9, 16], 0.5)).toBeCloseTo(32 / 3, 12);
  });

  it('rechaza n impar o n < 2', () => {
    expect(() => simpsonComposite([1, 2, 3, 4], 1)).toThrow(RangeError);
    expect(() => simpsonComposite([1, 2], 1)).toThrow(RangeError);
    expect(() => simpsonComposite([1], 1)).toThrow(RangeError);
  });
});

describe('polinomio cuadrático de Lagrange', () => {
  it('interpola los tres nodos', () => {
    expect(quadratic(3, -7, 11, 0)).toBe(3);
    expect(quadratic(3, -7, 11, 1)).toBe(-7);
    expect(quadratic(3, -7, 11, 2)).toBe(11);
  });

  it('reproduce una parábola conocida', () => {
    // q(x) = 2x² − 3x + 5 con nodos en x = 1, 1,5 y 2 (h = 0,5)
    const q = (x: number) => 2 * x * x - 3 * x + 5;
    for (const s of [0.25, 0.8, 1.3, 1.9]) {
      expect(quadratic(q(1), q(1.5), q(2), s)).toBeCloseTo(q(1 + 0.5 * s), 12);
    }
  });

  it('su integral numérica coincide con (h/3)(y₀ + 4y₁ + y₂)', () => {
    const [y0, y1, y2, h] = [120.5, 843.2, 410.9, 0.25];
    // Regla del punto medio muy fina sobre el polinomio dibujado.
    const m = 200_000;
    let sum = 0;
    for (let i = 0; i < m; i++) sum += quadratic(y0, y1, y2, (2 * (i + 0.5)) / m);
    const integral = sum * ((2 * h) / m);
    expect(integral).toBeCloseTo(panelArea(y0, y1, y2, h), 6);
  });

  it('detecta valores negativos entre nodos no negativos', () => {
    // Nodos 0, 0, 100: p(s) = 50·s(s−1), mínimo −12,5 en s = 0,5.
    const range = quadraticRange(0, 0, 100);
    expect(range.min).toBeCloseTo(-12.5, 12);
    expect(range.max).toBe(100);
    expect(quadraticRange(1, 2, 3)).toEqual({ min: 1, max: 3 });
  });
});

describe('partición y regiones', () => {
  it('valida las condiciones de Simpson compuesto', () => {
    expect(checkPartition(0, 720, 60)).toEqual({ valid: true, n: 12 });
    expect(checkPartition(0, 5040, 720)).toEqual({ valid: false, reason: 'odd', n: 7 });
    expect(checkPartition(0, 2160, 1440)).toEqual({
      valid: false,
      reason: 'not-multiple',
      n: null,
    });
    expect(checkPartition(0, 1440, 1440)).toEqual({ valid: false, reason: 'odd', n: 1 });
    expect(checkPartition(10, 10, 1)).toEqual({ valid: false, reason: 'empty', n: null });
  });

  it('toma los nodos de la serie original sin modificarlos', () => {
    const values = Array.from({ length: 25 }, (_, i) => i * i);
    expect(pickNodes(values, 4, 20, 4)).toEqual([16, 64, 144, 256, 400]);
  });

  it('la suma de las regiones coincide con la fórmula compuesta', () => {
    const nodes = sample((x) => 900 * Math.sin(x) ** 2 + 40 * Math.cos(7 * x), 0, 3, 24);
    const hSeconds = 450;
    const panels = buildPanels(nodes, 25_200, hSeconds);
    expect(panels).toHaveLength(12);
    expect(panels[0].t).toEqual([25_200, 25_650, 26_100]);
    expect(panels[11].t[2]).toBe(25_200 + 24 * hSeconds);
    const total = panels.reduce((sum, panel) => sum + panel.area, 0);
    expect(total).toBeCloseTo(simpsonComposite(nodes, hSeconds / 3600), 9);
  });

  it('encuentra la referencia de mayor resolución válida', () => {
    expect(finestValidStride(0, 720)).toBe(1);
    expect(finestValidStride(0, 7)).toBeNull(); // longitud impar: ninguna partición par
    expect(finestValidStride(0, 6)).toBe(1);
    expect(finestValidStride(0, 1)).toBeNull();
  });
});

describe('unidades', () => {
  it('irradiancia constante de 1000 W/m² durante 2 h = 2 kWh/m²', () => {
    const hSeconds = 300;
    const nodes = new Array(2 * 12 + 1).fill(1000);
    const wattHours = simpsonComposite(nodes, hSeconds / 3600);
    expect(wattHours).toBeCloseTo(2000, 9);
    expect(wattHours / 1000).toBeCloseTo(2, 12);
    // E = η·A·H: 20 % · 10 m² · 2 kWh/m² = 4 kWh
    expect(0.2 * 10 * (wattHours / 1000)).toBeCloseTo(4, 12);
  });
});
