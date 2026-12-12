import { Component, computed, inject } from '@angular/core';
import { LabStore } from './lab.store';
import { Navigation, VIEWS } from './nav';
import { AnalysisView } from './views/analysis';
import { AssumptionsView } from './views/assumptions';
import { DataView } from './views/data';
import { HomeView } from './views/home';
import { SimpsonRuleView } from './views/simpson-rule';

/** Marco de la aplicación: íconos de navegación, encabezado y vista activa. */
@Component({
  selector: 'app-root',
  imports: [HomeView, SimpsonRuleView, AnalysisView, DataView, AssumptionsView],
  templateUrl: './app.html',
})
export class App {
  protected readonly store = inject(LabStore);
  protected readonly nav = inject(Navigation);
  protected readonly views = VIEWS;
  protected readonly current = computed(() => VIEWS.find((view) => view.id === this.nav.view())!);
}
