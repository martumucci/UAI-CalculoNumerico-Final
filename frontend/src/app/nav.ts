import { Injectable, signal } from '@angular/core';

export type ViewId = 'inicio' | 'simpson' | 'analisis' | 'datos' | 'supuestos';

export interface ViewInfo {
  id: ViewId;
  /** Texto del ícono (tooltip y lectores de pantalla). */
  label: string;
  title: string;
  subtitle: string;
}

export const VIEWS: ViewInfo[] = [
  {
    id: 'inicio',
    label: 'Inicio: problema y laboratorio',
    title: 'Solar Energy Lab',
    subtitle: 'Integración numérica mediante Simpson 1/3 compuesto',
  },
  {
    id: 'simpson',
    label: 'Regla de Simpson',
    title: 'Regla de Simpson 1/3 compuesta',
    subtitle: 'Fundamento del método de integración',
  },
  {
    id: 'analisis',
    label: 'Análisis de la aproximación',
    title: 'Análisis de la aproximación',
    subtitle: 'Comparación con la referencia numérica de mayor resolución',
  },
  {
    id: 'datos',
    label: 'Datos',
    title: 'Datos',
    subtitle: 'Mediciones de irradiancia solar de la ETSIDI-UPM, Madrid',
  },
  {
    id: 'supuestos',
    label: 'Supuestos y limitaciones',
    title: 'Supuestos y limitaciones',
    subtitle: 'Alcance del modelo de estimación',
  },
];

function fromHash(): ViewId {
  const id = window.location.hash.replace('#', '');
  return VIEWS.some((view) => view.id === id) ? (id as ViewId) : 'inicio';
}

/** Vista activa. Se refleja en el fragmento de la URL (#simpson, #datos…) para poder enlazarla. */
@Injectable({ providedIn: 'root' })
export class Navigation {
  readonly view = signal<ViewId>(fromHash());

  constructor() {
    window.addEventListener('hashchange', () => this.view.set(fromHash()));
  }

  go(id: ViewId): void {
    if (id === this.view()) return;
    this.view.set(id);
    window.history.pushState(null, '', id === 'inicio' ? window.location.pathname : `#${id}`);
    window.scrollTo({ top: 0 });
  }
}
