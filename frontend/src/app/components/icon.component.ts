import { Component, input } from '@angular/core';

/** The few icons the site draws itself: one 24px grid, 2px round strokes, colour from the text. */
const PATHS: Record<string, string> = {
  star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z',
  menu: 'M4 7h16M4 12h16M4 17h16',
  send: 'M5 12h13M13 6l6 6-6 6',
  check: 'M5 12.5l4.5 4.5L19 7.5',
};

@Component({
  selector: 'gm-icon',
  standalone: true,
  host: { style: 'display:inline-flex' },
  template: `
    <svg class="i" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
         [attr.fill]="filled() ? 'currentColor' : 'none'"><path [attr.d]="d()" /></svg>
  `,
})
export class IconComponent {
  readonly name = input.required<keyof typeof PATHS>();
  readonly filled = input(false);
  d() { return PATHS[this.name()]; }
}
