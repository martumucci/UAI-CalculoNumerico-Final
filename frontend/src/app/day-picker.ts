import { Component, inject } from '@angular/core';
import { shortDate } from './format';
import { LabStore } from './lab.store';

/** Selector de fecha: todos los días disponibles a la vista, uno por columna de la grilla. */
@Component({
  selector: 'app-day-picker',
  template: `
    <div
      class="grid grid-flow-col grid-cols-2 grid-rows-3 gap-x-3 gap-y-2 md:grid-flow-row md:grid-cols-3 md:grid-rows-none md:gap-x-8 md:gap-y-3 xl:grid-cols-6"
    >
      @for (day of store.dataset()?.days; track day.date; let index = $index) {
        <button
          type="button"
          class="choice px-3 py-2 text-left"
          [class.choice-active]="index === store.dayIndex()"
          [attr.aria-pressed]="index === store.dayIndex()"
          (click)="store.setDay(index)"
        >
          <span class="flex flex-wrap items-baseline justify-between gap-x-2">
            <span class="font-semibold tabular-nums">{{ shortDate(day.date) }}</span>
            <span class="text-sm opacity-70">{{ day.season }}</span>
          </span>
          <span class="block text-sm opacity-80">{{ day.profile }}</span>
        </button>
      }
    </div>
  `,
})
export class DayPicker {
  protected readonly store = inject(LabStore);
  protected readonly shortDate = shortDate;
}
