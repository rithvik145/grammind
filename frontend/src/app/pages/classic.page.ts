import { Component, Input, OnChanges, OnDestroy, inject } from '@angular/core';
import { Classic } from '../core/classic.service';

/** Route placeholder: shows the matching page of the always-loaded classic app (Home, Plan, Passport...). */
@Component({ standalone: true, template: '' })
export class ClassicPage implements OnChanges, OnDestroy {
  private classic = inject(Classic);
  @Input() page = 'home';   // bound from the route's data

  ngOnChanges() { this.classic.show(this.page); }
  ngOnDestroy() { this.classic.hide(); }
}
