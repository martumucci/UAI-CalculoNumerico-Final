import { Component, computed, inject } from '@angular/core';
import { texHours, texNum } from '../format';
import { LabStore } from '../lab.store';
import { MathTex } from '../math';
import { SelectionSummary } from '../selection-summary';

/** Explicación de la regla de Simpson 1/3 compuesta y su aplicación a la selección actual. */
@Component({
  selector: 'app-simpson-rule',
  imports: [MathTex, SelectionSummary],
  templateUrl: './simpson-rule.html',
})
export class SimpsonRuleView {
  protected readonly store = inject(LabStore);

  protected readonly simpsonTex = String.raw`S_n=\frac{h}{3}\bigl[\,y_0+4y_1+2y_2+4y_3+\dots+2y_{n-2}+4y_{n-1}+y_n\bigr]`;
  /** La misma fórmula en dos renglones, para pantallas angostas. */
  protected readonly simpsonNarrowTex = String.raw`\begin{aligned}S_n=\frac{h}{3}\bigl[\,&y_0+4y_1+2y_2+4y_3+\dots\\[2pt]&+2y_{n-2}+4y_{n-1}+y_n\bigr]\end{aligned}`;
  protected readonly conditionsTex = String.raw`h=\frac{b-a}{n},\qquad t_i=a+i\,h,\qquad y_i=G(t_i)`;
  protected readonly lagrangeTex = String.raw`\int_{t_{2k-2}}^{t_{2k}} p_k(t)\,dt=\frac{h}{3}\bigl(y_{2k-2}+4\,y_{2k-1}+y_{2k}\bigr)`;

  /** Partición e irradiación con los valores elegidos en el laboratorio. */
  protected readonly currentTex = computed(() => {
    const approximation = this.store.approximation();
    const irradiation = this.store.irradiation();
    if (!approximation || irradiation === null) return null;
    const h = approximation.stepSeconds;
    const hours = this.store.intervalSeconds() / 3600;
    const hText = h < 60 ? `${h}\\ \\text{s}` : `${h / 60}\\ \\text{min}`;
    return {
      partition: String.raw`h=${hText}=${texHours(h)}\ \text{h},\qquad n=\frac{b-a}{h}=\frac{${hours}\ \text{h}}{${texHours(h)}\ \text{h}}=${approximation.n}`,
      irradiation: String.raw`H\approx S_{${approximation.n}}=${texNum(approximation.wattHours, 1)}\ \mathrm{Wh/m^2}=${texNum(irradiation, 3)}\ \mathrm{kWh/m^2}`,
    };
  });
}
