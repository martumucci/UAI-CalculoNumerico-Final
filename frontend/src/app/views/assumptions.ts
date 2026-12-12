import { Component } from '@angular/core';
import { MathTex } from '../math';

/** Supuestos y limitaciones del modelo de estimación. */
@Component({
  selector: 'app-assumptions',
  imports: [MathTex],
  template: `
    <div class="max-w-[46rem] pt-8">
      <p class="font-serif text-[1.08rem] leading-relaxed">
        La estimación <app-math tex="E \\approx \\eta \\cdot A \\cdot H" /> es un modelo
        deliberadamente simple. Sirve para mostrar el uso de la integración numérica, no para
        dimensionar una instalación real.
      </p>
      <ul class="mt-6 space-y-4">
        @for (item of items; track item.title) {
          <li class="border-l-2 border-hairline pl-4">
            <p class="font-semibold">{{ item.title }}</p>
            <p class="mt-0.5 text-muted">{{ item.detail }}</p>
          </li>
        }
      </ul>
    </div>
  `,
})
export class AssumptionsView {
  protected readonly items = [
    {
      title: 'Eficiencia constante',
      detail:
        'La eficiencia η se supone fija: no depende de la temperatura de los paneles ni del nivel de irradiancia.',
    },
    {
      title: 'Irradiancia sobre el plano de los paneles',
      detail: 'Se supone que los paneles tienen la misma inclinación y orientación que el sensor.',
    },
    {
      title: 'Sin otras pérdidas',
      detail:
        'No se consideran las pérdidas del inversor, el cableado, la suciedad ni las sombras.',
    },
    {
      title: 'Mediciones puntuales',
      detail:
        'Los nodos son valores instantáneos, con la incertidumbre propia del instrumento. Con nubosidad variable, el resultado depende de qué instantes toma cada partición.',
    },
    {
      title: 'Sin valor exacto de comparación',
      detail:
        'No se conoce la función continua G(t). Las diferencias se miden respecto de una referencia numérica de mayor resolución, no respecto de un valor exacto.',
    },
    {
      title: 'Estimación con fines didácticos',
      detail: 'Los resultados no son predicciones de producción eléctrica.',
    },
  ];
}
