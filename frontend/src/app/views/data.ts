import { Component, computed, inject, signal } from '@angular/core';
import { clock, longDate, num, shortDate, stepLabel } from '../format';
import { LabStore } from '../lab.store';
import { simpsonComposite } from '../simpson';

/** Fuente de los datos, días disponibles y tabla para recorrer las mediciones. */
@Component({
  selector: 'app-data',
  templateUrl: './data.html',
})
export class DataView {
  protected readonly store = inject(LabStore);
  protected readonly num = num;
  protected readonly clock = clock;
  protected readonly longDate = longDate;
  protected readonly shortDate = shortDate;
  protected readonly stepLabel = stepLabel;

  /** Cada cuántos segundos se lista una medición en la tabla. */
  protected readonly resolutions = [5, 60, 300, 900, 3600];
  protected readonly resolution = signal(300);

  /** Resumen de cada día disponible. */
  protected readonly summary = computed(() => {
    const start = this.store.dayStart();
    const step = this.store.samplingSeconds();
    // Mayor intervalo de horas en punto con mediciones en ambos extremos.
    const lastIndex = (Math.floor(this.store.dayEnd() / 3600) * 3600 - start) / step;
    return (this.store.dataset()?.days ?? []).map((day, index) => {
      let maxIndex = 0;
      day.values.forEach((value, i) => {
        if (value > day.values[maxIndex]) maxIndex = i;
      });
      return {
        index,
        date: day.date,
        season: day.season,
        profile: day.profile,
        max: day.values[maxIndex],
        maxTime: start + maxIndex * step,
        irradiation: simpsonComposite(day.values.slice(0, lastIndex + 1), step / 3600) / 1000,
      };
    });
  });

  protected readonly summaryInterval = computed(
    () =>
      `${clock(this.store.dayStart())} y ${clock(Math.floor(this.store.dayEnd() / 3600) * 3600)}`,
  );

  /** Filas de la tabla: mediciones originales del día completo, tomadas cada `resolution` segundos. */
  protected readonly rows = computed(() => {
    const values = this.store.day()?.values ?? [];
    const start = this.store.dayStart();
    const stride = this.resolution() / this.store.samplingSeconds();
    let max = 0;
    for (const value of values) if (value > max) max = value;
    const rows: { seconds: number; value: number; share: number }[] = [];
    for (let i = 0; i < values.length; i += stride) {
      rows.push({
        seconds: start + i * this.store.samplingSeconds(),
        value: values[i],
        share: max > 0 ? (values[i] / max) * 100 : 0,
      });
    }
    return rows;
  });
}
