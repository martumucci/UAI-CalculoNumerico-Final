import { Component, ElementRef, effect, inject, input } from '@angular/core';
import katex from 'katex';

/** Renderiza una expresión LaTeX con KaTeX: <app-math tex="..." /> o <app-math tex="..." display />. */
@Component({
  selector: 'app-math',
  template: '',
  host: { '[class.math-display]': 'display()' },
})
export class MathTex {
  readonly tex = input.required<string>();
  readonly display = input(false, { transform: (value: boolean | string) => value !== false });

  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    effect(() => {
      katex.render(this.tex(), element, {
        displayMode: this.display(),
        throwOnError: false,
      });
    });
  }
}
