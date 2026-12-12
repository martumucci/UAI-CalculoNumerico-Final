import { Component, inject } from '@angular/core';
import { num, partitionReason, stepLabel } from '../format';
import { LabStore } from '../lab.store';
import { MathTex } from '../math';
import { SelectionSummary } from '../selection-summary';

/** Comparación del resultado con la referencia numérica de mayor resolución. */
@Component({
  selector: 'app-analysis',
  imports: [MathTex, SelectionSummary],
  templateUrl: './analysis.html',
})
export class AnalysisView {
  protected readonly store = inject(LabStore);
  protected readonly num = num;
  protected readonly stepLabel = stepLabel;
  protected readonly reason = partitionReason;
}
