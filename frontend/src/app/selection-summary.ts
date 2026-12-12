import { Component, inject } from '@angular/core';
import { clock, longDate, stepLabel } from './format';
import { LabStore } from './lab.store';
import { MathTex } from './math';
import { Navigation } from './nav';

/** Recuerda qué día, intervalo y paso están elegidos en el laboratorio. */
@Component({
  selector: 'app-selection-summary',
  imports: [MathTex],
  template: `
    @if (store.day(); as day) {
      <p class="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-muted">
        <span>
          Selección actual: <span class="text-ink">{{ longDate(day.date) }}</span> ·
          <app-math tex="[a,\\,b]" /> =
          <span class="text-ink tabular-nums"
            >[{{ clock(store.startHour() * 3600) }}, {{ clock(store.endHour() * 3600) }}]</span
          >
          ·
          <span class="whitespace-nowrap">
            <app-math tex="h" /> =
            <span class="text-ink tabular-nums">{{ stepLabel(store.stepSeconds()) }}</span>
          </span>
        </span>
        <button type="button" class="link" (click)="nav.go('inicio')">
          Cambiar en el laboratorio
        </button>
      </p>
    }
  `,
})
export class SelectionSummary {
  protected readonly store = inject(LabStore);
  protected readonly nav = inject(Navigation);
  protected readonly clock = clock;
  protected readonly longDate = longDate;
  protected readonly stepLabel = stepLabel;
}
