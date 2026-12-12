import { Component, computed, effect, inject, signal } from '@angular/core';
import type { ECharts, EChartsCoreOption } from 'echarts/core';
import { NgxEchartsDirective } from 'ngx-echarts';
import { clock, num } from './format';
import { LabStore } from './lab.store';
import { quadratic } from './simpson';

const BLUE = '#1F4E8C';
const TERRACOTTA = '#C2562A';
const INK = '#1B2430';
const MUTED = '#5A6472';
const HAIRLINE = '#E4E7EB';
const FONT = '"Source Sans 3 Variable", system-ui, sans-serif';

/** Barra de zoom bajo el gráfico (solo en pantallas anchas; en el teléfono el zoom es táctil). */
const ZOOM_SLIDER = {
  type: 'slider',
  xAxisIndex: 0,
  filterMode: 'none',
  height: 26,
  bottom: 10,
  minValueSpan: 60 * 1000,
  brushSelect: false,
  showDetail: false,
  borderColor: HAIRLINE,
  backgroundColor: '#FFFFFF',
  fillerColor: 'rgba(31,78,140,0.08)',
  dataBackground: {
    lineStyle: { color: '#AEB6C1', width: 1 },
    areaStyle: { color: '#E4E7EB' },
  },
  selectedDataBackground: {
    lineStyle: { color: BLUE, width: 1 },
    areaStyle: { color: BLUE, opacity: 0.18 },
  },
  handleStyle: { color: '#FFFFFF', borderColor: '#8B94A1' },
  moveHandleStyle: { color: '#C3C9D1' },
  emphasis: { moveHandleStyle: { color: '#8B94A1' }, handleStyle: { borderColor: INK } },
};

type Point = [number, number | null];

/** Gráfico principal: mediciones, nodos, polinomios cuadráticos y área de Simpson. */
@Component({
  selector: 'app-irradiance-chart',
  imports: [NgxEchartsDirective],
  template: `
    <div
      echarts
      class="h-[340px] w-full touch-pan-y sm:h-[440px] md:touch-auto lg:h-[clamp(400px,54vh,580px)]"
      [options]="baseOptions"
      (chartInit)="onChartInit($event)"
      role="img"
      [attr.aria-label]="ariaLabel()"
    ></div>
  `,
})
export class IrradianceChart {
  private readonly store = inject(LabStore);
  private readonly chart = signal<ECharts | null>(null);

  /** Ventana visible del eje temporal, en segundos desde la medianoche. */
  private readonly view = signal<[number, number]>([7 * 3600, 21 * 3600]);
  readonly zoomed = signal(false);

  readonly ariaLabel = computed(() => {
    const day = this.store.day();
    return day
      ? `Irradiancia solar medida el ${day.date} y su aproximación por polinomios cuadráticos de Simpson.`
      : 'Gráfico de irradiancia solar.';
  });

  /**
   * Límites del eje temporal: los mismos extremos que ofrece el control del intervalo. Con el
   * intervalo completo no queda ninguna franja fuera de [a, b]; aparecen al achicarlo.
   */
  private readonly axisRange = computed<[number, number]>(() => {
    const hours = this.store.intervalHours();
    return hours.length ? [hours[0] * 3600, hours[hours.length - 1] * 3600] : [7 * 3600, 21 * 3600];
  });

  /** Tramo del eje que se está viendo: todo el eje, o la ventana elegida con el zoom. */
  private readonly visible = computed<[number, number]>(() =>
    this.zoomed() ? this.view() : this.axisRange(),
  );

  private readonly measurements = computed<Point[]>(() => {
    const day = this.store.day();
    if (!day) return [];
    const start = this.store.dayStart();
    const step = this.store.samplingSeconds();
    return day.values.map((value, i) => [(start + i * step) * 1000, value]);
  });

  /**
   * Polinomios muestreados dentro de la ventana visible. Cada punto se calcula con la
   * fórmula de Lagrange; la densidad de muestreo crece al hacer zoom para que la curva
   * dibujada sea siempre la parábola y no una poligonal entre nodos.
   */
  private readonly curve = computed(() => {
    const approximation = this.store.approximation();
    if (!approximation) return null;
    const { panels, stepSeconds: h, t0 } = approximation;
    const [from, to] = this.visible();
    const margin = (to - from) * 0.25;
    const clampIndex = (t: number) =>
      Math.min(panels.length - 1, Math.max(0, Math.floor((t - t0) / (2 * h))));
    const first = clampIndex(from - margin);
    const last = clampIndex(to + margin);
    const count = last - first + 1;
    let segments = Math.min(96, Math.max(2, Math.ceil(3000 / count)));
    if (segments % 2 !== 0) segments++; // el nodo central (s = 1) siempre es un punto de la curva

    const line: Point[] = [];
    const bounds: Point[] = [];
    const nodes: Point[] = [];
    for (let k = first; k <= last; k++) {
      const { t, y } = panels[k];
      for (let j = k === first ? 0 : 1; j <= segments; j++) {
        const s = (2 * j) / segments;
        line.push([(t[0] + s * h) * 1000, quadratic(y[0], y[1], y[2], s)]);
      }
      if (k === first) nodes.push([t[0] * 1000, y[0]]);
      nodes.push([t[1] * 1000, y[1]], [t[2] * 1000, y[2]]);
      if (count <= 120) {
        if (k === first) bounds.push([t[0] * 1000, 0], [t[0] * 1000, y[0]], [t[0] * 1000, null]);
        bounds.push([t[2] * 1000, 0], [t[2] * 1000, y[2]], [t[2] * 1000, null]);
      }
    }
    return { line, bounds, nodes };
  });

  /** Curva de la región seleccionada, muestreada finamente. */
  private readonly selectedCurve = computed<Point[]>(() => {
    const panel = this.store.selectedPanel();
    const approximation = this.store.approximation();
    if (!panel || !approximation) return [];
    const segments = 96;
    const points: Point[] = [];
    for (let j = 0; j <= segments; j++) {
      const s = (2 * j) / segments;
      points.push([
        (panel.t[0] + s * approximation.stepSeconds) * 1000,
        quadratic(panel.y[0], panel.y[1], panel.y[2], s),
      ]);
    }
    return points;
  });

  /**
   * Escala vertical. Vista completa: desde 0 (o desde el mínimo de los polinomios, si alguno
   * es negativo) hasta el máximo del día. Con zoom: se ajusta a lo que se ve en la ventana.
   */
  private readonly yRange = computed(() => {
    const values = this.store.day()?.values ?? [];
    const panels = this.store.approximation()?.panels ?? [];
    const [from, to] = this.visible();
    const zoomed = this.zoomed();
    let min = zoomed ? Infinity : 0;
    let max = zoomed ? -Infinity : 0;

    const start = this.store.dayStart();
    const step = this.store.samplingSeconds();
    const first = zoomed ? Math.max(0, Math.floor((from - start) / step)) : 0;
    const last = zoomed
      ? Math.min(values.length - 1, Math.ceil((to - start) / step))
      : values.length - 1;
    for (let i = first; i <= last; i++) {
      if (values[i] > max) max = values[i];
      if (values[i] < min) min = values[i];
    }
    for (const panel of panels) {
      if (zoomed && (panel.t[2] < from || panel.t[0] > to)) continue;
      if (panel.max > max) max = panel.max;
      if (panel.min < min) min = panel.min;
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 100 };

    // Paso "redondo" (1, 2, 2,5 o 5 × 10ᵏ) para unas seis divisiones.
    const span = Math.max(max - min, 1);
    const magnitude = 10 ** Math.floor(Math.log10(span / 6));
    const ratio = span / 6 / magnitude;
    const tick =
      (ratio > 5 ? 10 : ratio > 2.5 ? 5 : ratio > 2 ? 2.5 : ratio > 1 ? 2 : 1) * magnitude;
    return {
      min: Math.floor(min / tick) * tick,
      max: Math.max(Math.ceil(max / tick) * tick, min + tick),
    };
  });

  /**
   * Pantalla angosta (teléfono): sin barra de zoom y con márgenes mínimos. El zoom se hace
   * pellizcando con dos dedos y el gráfico se desplaza arrastrando.
   */
  private readonly compact =
    typeof matchMedia === 'function' && matchMedia('(max-width: 767px)').matches;

  readonly baseOptions: EChartsCoreOption = {
    useUTC: true, // los instantes se representan como hora local del sensor, sin conversión
    animation: false,
    textStyle: { fontFamily: FONT, color: INK },
    grid: this.compact
      ? { left: 44, right: 20, top: 30, bottom: 30 }
      : { left: 48, right: 18, top: 30, bottom: 78 },
    xAxis: {
      type: 'time',
      min: 7 * 3600 * 1000,
      max: 21 * 3600 * 1000,
      axisLine: { lineStyle: { color: '#9AA3AF' } },
      axisTick: { lineStyle: { color: '#9AA3AF' } },
      axisLabel: { formatter: '{HH}:{mm}', color: MUTED, fontSize: 13, hideOverlap: true },
      splitLine: { show: false },
      axisPointer: { label: { show: false } },
    },
    yAxis: {
      type: 'value',
      // El título del eje (irradiancia, W/m²) está en el epígrafe de la figura.
      axisLabel: { color: MUTED, fontSize: 13, formatter: (value: number) => num(value, 0) },
      axisLine: { show: false },
      splitLine: { lineStyle: { color: HAIRLINE } },
    },
    tooltip: {
      show: !this.compact, // en el teléfono, tocar el gráfico solo selecciona la región
      trigger: 'axis',
      confine: true,
      backgroundColor: '#FFFFFF',
      borderColor: '#CBD1D9',
      borderWidth: 1,
      padding: [8, 12],
      textStyle: { color: INK, fontFamily: FONT, fontSize: 14 },
      extraCssText: 'box-shadow: 0 2px 10px rgba(27,36,48,.10); border-radius: 6px;',
      axisPointer: { type: 'line', snap: true, lineStyle: { color: '#8B94A1', width: 1 } },
      formatter: (params: unknown) => this.tooltip(params as TooltipItem[]),
    },
    dataZoom: [
      {
        type: 'inside',
        xAxisIndex: 0,
        filterMode: 'none',
        zoomOnMouseWheel: 'ctrl', // sin Ctrl, la rueda desplaza la página (el gesto de pellizco sí hace zoom)
        moveOnMouseMove: true,
        moveOnMouseWheel: false,
        preventDefaultMouseMove: false,
        minValueSpan: 60 * 1000,
      },
      ...(this.compact ? [] : [ZOOM_SLIDER]),
    ],
    series: [
      {
        id: 'measurements',
        name: 'Mediciones originales',
        type: 'line',
        data: [],
        showSymbol: false,
        symbol: 'circle',
        symbolSize: 7,
        lineStyle: { color: BLUE, width: 1.4 },
        itemStyle: { color: BLUE, borderColor: '#FFFFFF', borderWidth: 2 },
        emphasis: { disabled: true },
        z: 3,
      },
      {
        // Sin datos propios: solo lleva las marcas del intervalo [a, b].
        id: 'interval',
        type: 'line',
        data: [],
        silent: true,
        markLine: { data: [] },
        markArea: { data: [] },
      },
      {
        id: 'area',
        type: 'line',
        data: [],
        silent: true,
        showSymbol: false,
        lineStyle: { width: 0 },
        areaStyle: { color: TERRACOTTA, opacity: 0.17, origin: 0 },
        emphasis: { disabled: true },
        z: 1,
      },
      {
        id: 'bounds',
        type: 'line',
        data: [],
        silent: true,
        showSymbol: false,
        lineStyle: { color: TERRACOTTA, width: 1, opacity: 0.45 },
        emphasis: { disabled: true },
        z: 2,
      },
      {
        id: 'selected',
        type: 'line',
        data: [],
        silent: true,
        showSymbol: false,
        lineStyle: { color: TERRACOTTA, width: 3 },
        areaStyle: { color: TERRACOTTA, opacity: 0.34, origin: 0 },
        emphasis: { disabled: true },
        z: 4,
      },
      {
        id: 'polynomials',
        name: 'Polinomios cuadráticos',
        type: 'line',
        data: [],
        showSymbol: false,
        lineStyle: { color: TERRACOTTA, width: 2 },
        itemStyle: { color: TERRACOTTA },
        emphasis: { disabled: true },
        z: 5,
      },
      {
        id: 'nodes',
        name: 'Nodos de integración',
        type: 'scatter',
        data: [],
        silent: true,
        symbol: 'circle',
        itemStyle: { color: TERRACOTTA, borderColor: '#FFFFFF', borderWidth: 2 },
        emphasis: { disabled: true },
        z: 6,
      },
    ],
  };

  constructor() {
    // Mediciones originales (todas, sin submuestreo ni suavizado).
    effect(() => {
      const chart = this.chart();
      if (!chart) return;
      const data = this.store.showMeasurements() ? this.measurements() : [];
      const [min, max] = this.axisRange();
      chart.setOption({
        xAxis: { min: min * 1000, max: max * 1000 },
        series: [{ id: 'measurements', data }],
      });
    });

    // Intervalo de integración [a, b].
    effect(() => {
      const chart = this.chart();
      if (!chart || !this.store.day()) return;
      const [min, max] = this.axisRange();
      const a = this.store.startHour() * 3600;
      const b = this.store.endHour() * 3600;
      const outside = { itemStyle: { color: 'rgba(27,36,48,0.05)' } };
      chart.setOption({
        series: [
          {
            id: 'interval',
            markArea: {
              silent: true,
              data: [
                [{ xAxis: min * 1000, ...outside }, { xAxis: a * 1000 }],
                [{ xAxis: b * 1000, ...outside }, { xAxis: max * 1000 }],
              ],
            },
            markLine: {
              silent: true,
              symbol: 'none',
              lineStyle: { color: MUTED, width: 1, type: [5, 4] },
              label: { color: INK, fontFamily: FONT, fontSize: 13, position: 'end', distance: 6 },
              data: [
                // El rótulo de a arranca en su línea y el de b termina en la suya, así ninguno
                // se sale del gráfico cuando el intervalo llega al borde del eje.
                {
                  xAxis: a * 1000,
                  label: { formatter: `a = ${clock(a)}`, padding: [0, 0, 0, 62] },
                },
                {
                  xAxis: b * 1000,
                  label: { formatter: `b = ${clock(b)}`, padding: [0, 62, 0, 0] },
                },
              ],
            },
          },
        ],
      });
    });

    // Nodos, polinomios y área de Simpson.
    effect(() => {
      const chart = this.chart();
      if (!chart) return;
      const curve = this.curve();
      const nodeCount = curve?.nodes.length ?? 0;
      const nodeSize =
        nodeCount <= 40
          ? 10
          : nodeCount <= 130
            ? 8
            : nodeCount <= 400
              ? 5
              : nodeCount <= 1500
                ? 3.5
                : 2;
      chart.setOption({
        yAxis: this.yRange(),
        series: [
          { id: 'area', data: curve && this.store.showArea() ? curve.line : [] },
          { id: 'bounds', data: curve && this.store.showArea() ? curve.bounds : [] },
          { id: 'polynomials', data: curve && this.store.showPolynomials() ? curve.line : [] },
          {
            id: 'nodes',
            data: curve && this.store.showNodes() ? curve.nodes : [],
            symbolSize: nodeSize,
            itemStyle: { borderWidth: nodeSize >= 8 ? 2 : nodeSize >= 5 ? 1 : 0 },
          },
        ],
      });
    });

    // Marcas del eje temporal. Vista completa: una cada dos horas, las mismas que el control del
    // intervalo. Con zoom: las elige ECharts según la ventana visible.
    effect(() => {
      const chart = this.chart();
      if (!chart) return;
      const customValues = this.zoomed()
        ? null
        : this.store.intervalHours().map((hour) => hour * 3600 * 1000);
      chart.setOption({ xAxis: { axisLabel: { customValues }, axisTick: { customValues } } });
    });

    // Región seleccionada.
    effect(() => {
      this.chart()?.setOption({ series: [{ id: 'selected', data: this.selectedCurve() }] });
    });
  }

  onChartInit(chart: ECharts): void {
    // Zoom: recalcula el muestreo de los polinomios para la ventana visible.
    chart.on('datazoom', (event: unknown) => {
      type Zoom = { start?: number; end?: number; startValue?: number; endValue?: number };
      const payload = event as Zoom & { batch?: Zoom[] };
      const zoom = payload.batch?.[0] ?? payload;
      const [min, max] = this.axisRange();
      let from: number;
      let to: number;
      if (zoom.start !== undefined && zoom.end !== undefined) {
        from = min + ((max - min) * zoom.start) / 100;
        to = min + ((max - min) * zoom.end) / 100;
      } else if (zoom.startValue !== undefined && zoom.endValue !== undefined) {
        from = zoom.startValue / 1000;
        to = zoom.endValue / 1000;
      } else {
        return;
      }
      this.view.set([from, to]);
      this.zoomed.set(to - from < (max - min) * 0.999);
    });

    // Clic o toque en el área del gráfico: selecciona la región de Simpson que contiene ese instante.
    chart.getZr().on('click', (event: { offsetX: number; offsetY: number }) => {
      const pixel = [event.offsetX, event.offsetY];
      if (!chart.containPixel({ gridIndex: 0 }, pixel)) return;
      const approximation = this.store.approximation();
      if (!approximation) return;
      const seconds = chart.convertFromPixel({ gridIndex: 0 }, pixel)[0] / 1000;
      const offset = seconds - approximation.t0;
      const index = Math.floor(offset / (2 * approximation.stepSeconds));
      if (offset < 0 || index >= approximation.panels.length) return;
      this.store.togglePanel(index);
    });

    // El lienzo no se redibuja solo cuando termina de cargar la tipografía.
    document.fonts?.ready.then(() => chart.resize());

    this.chart.set(chart);
  }

  resetZoom(): void {
    this.chart()?.dispatchAction({ type: 'dataZoom', start: 0, end: 100 });
  }

  private tooltip(items: TooltipItem[]): string {
    if (!items.length) return '';
    const measurement = items.find((item) => item.seriesId === 'measurements');
    const seconds = Math.round(((measurement?.value[0] ?? items[0].axisValue) as number) / 1000);
    const row = (color: string, label: string, value: number) =>
      `<div style="display:flex;align-items:center;gap:8px;margin-top:3px">` +
      `<span style="width:10px;height:10px;border-radius:50%;background:${color}"></span>` +
      `<span style="color:${MUTED}">${label}</span>` +
      `<span style="margin-left:auto;padding-left:14px;font-variant-numeric:tabular-nums">` +
      `<b>${num(value, 1)}</b> W/m²</span></div>`;

    let html = `<div style="font-weight:600;font-variant-numeric:tabular-nums">${clock(seconds, true)}</div>`;
    if (measurement) html += row(BLUE, 'Medición', measurement.value[1] as number);

    const approximation = this.store.approximation();
    if (approximation) {
      const { panels, stepSeconds: h, t0 } = approximation;
      const offset = seconds - t0;
      if (offset >= 0 && offset <= approximation.n * h) {
        const k = Math.min(panels.length - 1, Math.floor(offset / (2 * h)));
        const { t, y } = panels[k];
        html += row(
          TERRACOTTA,
          `Polinomio p<sub>${k + 1}</sub>`,
          quadratic(y[0], y[1], y[2], (seconds - t[0]) / h),
        );
        if (offset % h === 0) {
          html += `<div style="margin-top:4px;color:${MUTED}">Nodo t<sub>${offset / h}</sub> de la partición</div>`;
        }
      }
    }
    return html;
  }
}

interface TooltipItem {
  seriesId: string;
  axisValue: number;
  value: [number, number | null];
}
