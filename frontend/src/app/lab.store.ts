import { Injectable, computed, signal } from '@angular/core';
import {
  PartitionCheck,
  SimpsonPanel,
  buildPanels,
  checkPartition,
  finestValidStride,
  pickNodes,
  simpsonComposite,
} from './simpson';

export interface Day {
  date: string;
  season: string;
  profile: string;
  values: number[];
}

export interface Dataset {
  source: {
    title: string;
    author: string;
    institution: string;
    version: string;
    year: number;
    doi: string;
    url: string;
    license: string;
    licenseUrl: string;
    changes: string;
  };
  site: { name: string; city: string; latitude: number; longitude: number; timezone: string };
  sensor: {
    id: string;
    model: string;
    serial: string;
    description: string;
    tiltDegrees: number;
    quantity: string;
    unit: string;
  };
  sampling: { stepSeconds: number; start: string; samplesPerDay: number; timeReference: string };
  days: Day[];
}

/** Resultado de Simpson para una partición válida. */
export interface Approximation {
  stepSeconds: number;
  n: number;
  /** Instante del primer nodo, en segundos desde la medianoche. */
  t0: number;
  nodes: number[];
  panels: SimpsonPanel[];
  /** Irradiación acumulada, en Wh/m². */
  wattHours: number;
}

/** Fila de la comparación entre tamaños de paso. */
export interface ComparisonRow {
  stepSeconds: number;
  check: PartitionCheck;
  /** Irradiación en kWh/m² (solo si la partición es válida). */
  kwh: number | null;
  /** |Sₙ − S_ref| en Wh/m². */
  absDiff: number | null;
  /** Diferencia relativa en %, indefinida si la referencia es 0. */
  relDiff: number | null;
  isReference: boolean;
}

/**
 * Tamaños de paso ofrecidos, de la partición más gruesa a la más fina (en segundos).
 * Todos dividen a dos horas en una cantidad par de subintervalos, de modo que cualquier
 * intervalo de duración par (ver `intervalHours`) cumple las condiciones de Simpson compuesto.
 */
export const STEP_OPTIONS = [3600, 1800, 900, 600, 300, 60, 5];

function toSeconds(hhmmss: string): number {
  const [h, m, s] = hhmmss.split(':').map(Number);
  return h * 3600 + m * 60 + s;
}

/** Valores iniciales de los filtros (fecha, paso e intervalo). */
const DEFAULT_FILTERS = { dayIndex: 0, stepSeconds: 3600, startHour: 7, endHour: 21 };

@Injectable({ providedIn: 'root' })
export class LabStore {
  // --- Datos -----------------------------------------------------------------
  readonly dataset = signal<Dataset | null>(null);
  readonly loadError = signal<string | null>(null);

  // --- Controles -------------------------------------------------------------
  readonly dayIndex = signal(DEFAULT_FILTERS.dayIndex);
  readonly stepSeconds = signal(DEFAULT_FILTERS.stepSeconds);
  readonly startHour = signal(DEFAULT_FILTERS.startHour);
  readonly endHour = signal(DEFAULT_FILTERS.endHour);
  /** Superficie total de paneles, en m². */
  readonly panelArea = signal(20);
  /** Eficiencia de conversión, en %. */
  readonly efficiency = signal(20);
  readonly selectedPanelIndex = signal<number | null>(null);

  readonly showMeasurements = signal(true);
  readonly showNodes = signal(true);
  readonly showPolynomials = signal(true);
  readonly showArea = signal(true);

  constructor() {
    // Ruta relativa al <base href>: funciona igual en local y bajo /<repositorio>/ en GitHub Pages.
    fetch('data/irradiance.json')
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<Dataset>;
      })
      .then((data) => this.dataset.set(data))
      .catch((error: unknown) => this.loadError.set(String(error)));
  }

  // --- Serie original --------------------------------------------------------
  readonly day = computed(() => this.dataset()?.days[this.dayIndex()] ?? null);
  /** Paso de muestreo original, en segundos. */
  readonly samplingSeconds = computed(() => this.dataset()?.sampling.stepSeconds ?? 5);
  /** Instante de la primera medición del día, en segundos desde la medianoche. */
  readonly dayStart = computed(() => toSeconds(this.dataset()?.sampling.start ?? '06:00:00'));
  /** Instante de la última medición del día. */
  readonly dayEnd = computed(
    () => this.dayStart() + ((this.day()?.values.length ?? 1) - 1) * this.samplingSeconds(),
  );
  /** Horas en punto que coinciden con una medición: extremos posibles del intervalo. */
  readonly hourOptions = computed(() => {
    const hours: number[] = [];
    for (let h = Math.ceil(this.dayStart() / 3600); h * 3600 <= this.dayEnd(); h++) hours.push(h);
    return hours;
  });

  /**
   * Extremos que ofrece el control del intervalo: una hora de por medio, terminando en la
   * última hora en punto con medición. Así b − a siempre es par (en horas) y n resulta par
   * con cualquiera de los pasos ofrecidos.
   */
  readonly intervalHours = computed(() => {
    const hours = this.hourOptions();
    const last = hours[hours.length - 1];
    return hours.filter((hour) => (last - hour) % 2 === 0);
  });

  // --- Partición -------------------------------------------------------------
  private index(seconds: number): number {
    return (seconds - this.dayStart()) / this.samplingSeconds();
  }
  readonly startIndex = computed(() => this.index(this.startHour() * 3600));
  readonly endIndex = computed(() => this.index(this.endHour() * 3600));
  readonly intervalSeconds = computed(() => (this.endHour() - this.startHour()) * 3600);

  private stride(stepSeconds: number): number {
    return stepSeconds / this.samplingSeconds();
  }

  /** ¿Es aplicable Simpson compuesto con el paso y el intervalo actuales? */
  readonly check = computed(() => this.checkStep(this.stepSeconds()));

  checkStep(stepSeconds: number): PartitionCheck {
    return checkPartition(this.startIndex(), this.endIndex(), this.stride(stepSeconds));
  }

  /** Irradiación en Wh/m² con el paso dado, o `null` si la partición no es válida. */
  private integrate(stepSeconds: number): number | null {
    const day = this.day();
    if (!day || !this.checkStep(stepSeconds).valid) return null;
    const nodes = pickNodes(
      day.values,
      this.startIndex(),
      this.endIndex(),
      this.stride(stepSeconds),
    );
    return simpsonComposite(nodes, stepSeconds / 3600);
  }

  private approximate(stepSeconds: number): Approximation | null {
    const day = this.day();
    const check = this.checkStep(stepSeconds);
    if (!day || !check.valid) return null;
    const nodes = pickNodes(
      day.values,
      this.startIndex(),
      this.endIndex(),
      this.stride(stepSeconds),
    );
    const t0 = this.startHour() * 3600;
    return {
      stepSeconds,
      n: check.n,
      t0,
      nodes,
      panels: buildPanels(nodes, t0, stepSeconds),
      wattHours: simpsonComposite(nodes, stepSeconds / 3600),
    };
  }

  /** Aproximación con el paso elegido; `null` si la combinación no es válida. */
  readonly approximation = computed(() => this.approximate(this.stepSeconds()));

  readonly selectedPanel = computed(() => {
    const index = this.selectedPanelIndex();
    const panels = this.approximation()?.panels;
    return index !== null && panels && index < panels.length ? panels[index] : null;
  });

  /** Algún polinomio toma valores negativos dentro de su región. */
  readonly hasNegativePolynomial = computed(
    () => this.approximation()?.panels.some((panel) => panel.min < -1e-9) ?? false,
  );

  // --- Resultados ------------------------------------------------------------
  /** Irradiación acumulada H, en kWh/m². */
  readonly irradiation = computed(() => {
    const approximation = this.approximation();
    return approximation ? approximation.wattHours / 1000 : null;
  });

  /** Energía eléctrica estimada E ≈ η·A·H, en kWh. */
  readonly energy = computed(() => {
    const irradiation = this.irradiation();
    return irradiation === null ? null : (this.efficiency() / 100) * this.panelArea() * irradiation;
  });

  // --- Referencia numérica de mayor resolución --------------------------------
  /** Paso (s) de la partición válida más fina para el intervalo actual. */
  readonly referenceStepSeconds = computed(() => {
    if (!this.day()) return null;
    const stride = finestValidStride(this.startIndex(), this.endIndex());
    return stride === null ? null : stride * this.samplingSeconds();
  });

  /** Irradiación de referencia, en Wh/m². */
  readonly referenceWattHours = computed(() => {
    const step = this.referenceStepSeconds();
    return step === null ? null : this.integrate(step);
  });

  readonly comparison = computed<ComparisonRow[]>(() => {
    const reference = this.referenceWattHours();
    const referenceStep = this.referenceStepSeconds();
    if (!this.day()) return [];
    return STEP_OPTIONS.map((stepSeconds) => {
      const check = this.checkStep(stepSeconds);
      const wattHours = this.integrate(stepSeconds);
      const absDiff =
        wattHours !== null && reference !== null ? Math.abs(wattHours - reference) : null;
      return {
        stepSeconds,
        check,
        kwh: wattHours === null ? null : wattHours / 1000,
        absDiff,
        relDiff: absDiff !== null && reference ? (absDiff / Math.abs(reference)) * 100 : null,
        isReference: stepSeconds === referenceStep,
      };
    });
  });

  readonly currentComparison = computed(
    () => this.comparison().find((row) => row.stepSeconds === this.stepSeconds()) ?? null,
  );

  // --- Acciones ---------------------------------------------------------------
  /** La fecha, el paso y el intervalo están en sus valores iniciales. */
  readonly filtersAtDefault = computed(
    () =>
      this.dayIndex() === DEFAULT_FILTERS.dayIndex &&
      this.stepSeconds() === DEFAULT_FILTERS.stepSeconds &&
      this.startHour() === DEFAULT_FILTERS.startHour &&
      this.endHour() === DEFAULT_FILTERS.endHour,
  );

  resetFilters(): void {
    this.dayIndex.set(DEFAULT_FILTERS.dayIndex);
    this.stepSeconds.set(DEFAULT_FILTERS.stepSeconds);
    this.startHour.set(DEFAULT_FILTERS.startHour);
    this.endHour.set(DEFAULT_FILTERS.endHour);
    this.selectedPanelIndex.set(null);
  }

  setDay(index: number): void {
    this.dayIndex.set(index);
  }

  setStep(stepSeconds: number): void {
    if (stepSeconds === this.stepSeconds()) return;
    this.stepSeconds.set(stepSeconds);
    this.selectedPanelIndex.set(null);
  }

  setInterval(startHour: number, endHour: number): void {
    if (startHour >= endHour) return;
    this.startHour.set(startHour);
    this.endHour.set(endHour);
    this.selectedPanelIndex.set(null);
  }

  togglePanel(index: number): void {
    this.selectedPanelIndex.update((current) => (current === index ? null : index));
  }

  movePanel(delta: number): void {
    const count = this.approximation()?.panels.length ?? 0;
    const current = this.selectedPanelIndex();
    if (count === 0 || current === null) return;
    this.selectedPanelIndex.set(Math.min(count - 1, Math.max(0, current + delta)));
  }
}
