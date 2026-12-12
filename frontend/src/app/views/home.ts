import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { IrradianceChart } from '../chart';
import { DayPicker } from '../day-picker';
import { clock, hoursLabel, longDate, num, stepLabel, texHours, texNum } from '../format';
import { LabStore, STEP_OPTIONS } from '../lab.store';
import { MathTex } from '../math';

/** Inicio: planteo del problema y laboratorio interactivo. */
@Component({
  selector: 'app-home',
  imports: [IrradianceChart, DayPicker, MathTex],
  templateUrl: './home.html',
})
export class HomeView {
  protected readonly store = inject(LabStore);
  protected readonly chart = viewChild(IrradianceChart);

  protected readonly num = num;
  protected readonly clock = clock;
  protected readonly longDate = longDate;
  protected readonly stepLabel = stepLabel;
  protected readonly hoursLabel = hoursLabel;

  /** Filtros (fecha, paso e intervalo): visibles u ocultos. */
  protected readonly filtersOpen = signal(true);

  protected readonly integralTex = String.raw`H=\int_{a}^{b} G(t)\,dt\;\approx\;S_n`;
  protected readonly energyTex = String.raw`E\;\approx\;\eta\cdot A\cdot H`;

  // --- Paso h (slider de valores discretos) ---------------------------------------
  /** Pasos ofrecidos, de menor a mayor. */
  protected readonly stepValues = [...STEP_OPTIONS].reverse();
  protected readonly stepIndex = computed(() => this.stepValues.indexOf(this.store.stepSeconds()));

  protected setStepIndex(event: Event): void {
    this.store.setStep(this.stepValues[this.numberOf(event)]);
  }

  // --- Intervalo [a, b] (slider de dos extremos) ------------------------------------
  protected readonly startIndex = computed(() =>
    this.store.intervalHours().indexOf(this.store.startHour()),
  );
  protected readonly endIndex = computed(() =>
    this.store.intervalHours().indexOf(this.store.endHour()),
  );

  /** Tramo elegido, como porcentajes de la pista del slider. */
  protected readonly intervalFill = computed(() => {
    const last = this.store.intervalHours().length - 1;
    return { left: (this.startIndex() / last) * 100, right: (1 - this.endIndex() / last) * 100 };
  });

  protected setStartIndex(event: Event): void {
    const input = event.target as HTMLInputElement;
    const index = Math.min(Number(input.value), this.endIndex() - 1); // a < b
    input.value = String(index);
    this.store.setInterval(this.store.intervalHours()[index], this.store.endHour());
  }

  protected setEndIndex(event: Event): void {
    const input = event.target as HTMLInputElement;
    const index = Math.max(Number(input.value), this.startIndex() + 1); // a < b
    input.value = String(index);
    this.store.setInterval(this.store.startHour(), this.store.intervalHours()[index]);
  }

  /** Explicación cuando el paso elegido no es compatible con el intervalo. */
  protected readonly invalidMessage = computed(() => {
    const check = this.store.check();
    if (check.valid) return null;
    const h = stepLabel(this.store.stepSeconds());
    const interval = `[${clock(this.store.startHour() * 3600)}, ${clock(this.store.endHour() * 3600)}]`;
    const length = hoursLabel(this.store.intervalSeconds());
    if (check.reason === 'not-multiple') {
      return `El intervalo ${interval} dura ${length}, que no es múltiplo de h = ${h}: el extremo b no coincide con un nodo de la partición.`;
    }
    if (check.n === 1) {
      return `Con h = ${h}, el intervalo ${interval} tiene un solo subintervalo (n = 1). Simpson 1/3 necesita al menos dos.`;
    }
    return `Con h = ${h}, el intervalo ${interval} (${length}) queda dividido en n = ${check.n} subintervalos. Simpson 1/3 compuesto necesita que n sea par, porque cada polinomio cuadrático cubre dos subintervalos.`;
  });

  /** E ≈ η·A·H con los valores actuales. */
  protected readonly currentEnergyTex = computed(() => {
    const irradiation = this.store.irradiation();
    const energy = this.store.energy();
    if (irradiation === null || energy === null) return null;
    const eta = this.store.efficiency() / 100;
    return String.raw`\begin{aligned}E\approx\eta\,A\,H&=${texNum(eta, Number.isInteger(eta * 100) ? 2 : 3)}\cdot ${texNum(this.store.panelArea(), 0)}\ \mathrm{m^2}\cdot ${texNum(irradiation, 3)}\ \mathrm{kWh/m^2}\\[3pt]&=${texNum(energy, 2)}\ \mathrm{kWh}\end{aligned}`;
  });

  /** Fórmula local de Simpson para la región seleccionada. */
  protected readonly panelTex = computed(() => {
    const panel = this.store.selectedPanel();
    const approximation = this.store.approximation();
    if (!panel || !approximation) return null;
    const i = 2 * panel.index;
    const k = panel.index + 1;
    const h = texHours(approximation.stepSeconds);
    const factor = h === '1' ? String.raw`\frac{1}{3}` : String.raw`\frac{1}{3}\cdot ${h}`;
    const [y0, y1, y2] = panel.y.map((value) => texNum(value, 1));
    return String.raw`\begin{aligned}\int_{t_{${i}}}^{t_{${i + 2}}} p_{${k}}(t)\,dt&=\frac{h}{3}\,\bigl(y_{${i}}+4\,y_{${i + 1}}+y_{${i + 2}}\bigr)\\[4pt]&=${factor}\,\bigl(${y0}+4\cdot ${y1}+${y2}\bigr)\\[4pt]&=${texNum(panel.area, 2)}\ \mathrm{Wh/m^2}\end{aligned}`;
  });

  /** Porcentaje de la integral total que aporta la región seleccionada. */
  protected readonly panelShare = computed(() => {
    const panel = this.store.selectedPanel();
    const total = this.store.approximation()?.wattHours;
    return panel && total ? (panel.area / total) * 100 : null;
  });

  protected numberOf(event: Event): number {
    return Number((event.target as HTMLInputElement | HTMLSelectElement).value);
  }
}
