import type { PartitionCheck } from './simpson';

/** Formato de números, horas y fechas en español, y sus equivalentes para KaTeX. */

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

/** Número con coma decimal y cantidad fija de decimales. */
export function num(value: number, decimals: number): string {
  // Evita mostrar "-0,00" cuando el valor redondea a cero.
  const rounded = Number(value.toFixed(decimals));
  return new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: false,
  })
    .format(rounded === 0 ? 0 : rounded)
    .replace('-', '\u2212');
}

/** Igual que `num`, para insertar en una expresión de KaTeX (coma decimal sin espacio). */
export function texNum(value: number, decimals: number): string {
  return num(value, decimals).replace(',', '{,}').replace('\u2212', '-');
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** Segundos desde la medianoche -> "HH:MM" o "HH:MM:SS" si hay segundos. */
export function clock(seconds: number, forceSeconds = false): string {
  const total = Math.round(seconds);
  const hh = Math.floor(total / 3600);
  const mm = Math.floor((total % 3600) / 60);
  const ss = total % 60;
  return ss !== 0 || forceSeconds ? `${pad(hh)}:${pad(mm)}:${pad(ss)}` : `${pad(hh)}:${pad(mm)}`;
}

/** "2025-07-13" -> "13 de julio de 2025". */
export function longDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  return `${day} de ${MONTHS[month - 1]} de ${year}`;
}

/** "2025-07-13" -> "13 jul 2025". */
export function shortDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  return `${day} ${MONTHS[month - 1].slice(0, 3)} ${year}`;
}

/** Paso de integración legible: 5 -> "5 s", 300 -> "5 min". */
export function stepLabel(seconds: number): string {
  return seconds < 60 ? `${seconds} s` : `${seconds / 60} min`;
}

/** Duración en horas legible: 14 -> "14 h". */
export function hoursLabel(seconds: number): string {
  return `${num(seconds / 3600, Number.isInteger(seconds / 3600) ? 0 : 1)} h`;
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

/** Paso en horas como fracción para KaTeX: 300 s -> "\tfrac{1}{12}", 7200 s -> "2". */
export function texHours(seconds: number): string {
  const divisor = gcd(seconds, 3600);
  const numerator = seconds / divisor;
  const denominator = 3600 / divisor;
  return denominator === 1 ? `${numerator}` : `\\tfrac{${numerator}}{${denominator}}`;
}

/** Motivo breve por el que una partición es o no aplicable: "n = 14", "n = 7, impar"… */
export function partitionReason(check: PartitionCheck): string {
  if (check.valid) return `n = ${check.n}`;
  if (check.reason === 'not-multiple') return 'no divide al intervalo';
  return check.n === 1 ? 'n = 1, menor que 2' : `n = ${check.n}, impar`;
}
