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

  /**
   * Filas de la tabla: mediciones originales tomadas cada `resolution` segundos, desde la
   * primera distinta de cero hasta la última (para no abrir la tabla con una pantalla entera
   * de ceros de antes del amanecer).
   */
  protected readonly rows = computed(() => {
    const values = this.store.day()?.values ?? [];
    const start = this.store.dayStart();
    const step = this.store.samplingSeconds();
    const stride = this.resolution() / step;
    let max = 0;
    for (const value of values) if (value > max) max = value;
    const rows: { seconds: number; value: number; share: number }[] = [];
    for (let i = 0; i < values.length; i += stride) {
      rows.push({
        seconds: start + i * step,
        value: values[i],
        share: max > 0 ? (values[i] / max) * 100 : 0,
      });
    }
    const first = rows.findIndex((row) => row.value > 0);
    if (first < 0) return rows; // día sin irradiancia: se lista completo
    let last = rows.length - 1;
    while (!(rows[last].value > 0)) last--;
    return rows.slice(first, last + 1);
  });
}
