import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { Api, errorText } from '../core/api.service';
import { InterestRow, STAGES } from '../core/models';
import { InrPipe } from '../core/pipes';

@Component({
  standalone: true,
  imports: [FormsModule, DatePipe, InrPipe],
  template: `
    <h1>Interest tracker</h1>
    <p class="sub">Every offer moves through four stages: New, Under Review, Matched, Closed. Each change notifies the other side.</p>

    <div class="row panel" role="tablist">
      <button type="button" role="tab" [attr.aria-selected]="tab() === 'made'" [class.go]="tab() === 'made'" (click)="tab.set('made')">My offers ({{ made().length }})</button>
      <button type="button" role="tab" [attr.aria-selected]="tab() === 'received'" [class.go]="tab() === 'received'" (click)="tab.set('received')">Offers on my business ({{ received().length }})</button>
    </div>
    @if (error()) { <p class="err" role="alert">{{ error() }}</p> }

    @if (tab() === 'made') {
      <div class="grid">
        @for (i of made(); track i.id) {
          <article class="card">
            <h3>{{ i.business }}</h3>
            <p class="muted">{{ i.district }}, {{ i.state }}</p>
            <p>{{ i.amount | inr }} as <b>{{ i.preference }}</b></p>
            <div class="stages" role="img" [attr.aria-label]="'Stage: ' + label(i.status)">
              @for (s of stages; track s.key) { <span [class.done]="idx(i.status) > $index" [class.cur]="idx(i.status) === $index">{{ s.label }}</span> }
            </div>
            @if (i.note) { <p><b>Note:</b> {{ i.note }}</p> }
            <small>Sent {{ i.ts | date: 'd MMM y' }}@if (i.statusUpdated) { &middot; updated {{ i.statusUpdated | date: 'd MMM, h:mm a' }} }</small>
          </article>
        } @empty { <p class="muted">You have not offered support yet. Browse the Marketplace to start.</p> }
      </div>
    } @else {
      <div class="grid">
        @for (i of received(); track i.id) {
          <article class="card">
            <h3>{{ i.supporter }} offers {{ i.amount | inr }}</h3>
            <p class="muted">for {{ i.business }} as <b>{{ i.preference }}</b> &middot; {{ i.ts | date: 'd MMM y' }}</p>
            <div class="stages" role="img" [attr.aria-label]="'Stage: ' + label(i.status)">
              @for (s of stages; track s.key) { <span [class.done]="idx(i.status) > $index" [class.cur]="idx(i.status) === $index">{{ s.label }}</span> }
            </div>
            <div class="row">
              <label class="f"><span>Move to</span>
                <select [ngModel]="pending[i.id] ?? i.status" (ngModelChange)="pending[i.id] = $event">@for (s of stages; track s.key) { <option [value]="s.key">{{ s.label }}</option> }</select></label>
              <label class="f grow"><span>Note to investor (optional)</span><input maxlength="300" [ngModel]="notes[i.id] ?? i.note ?? ''" (ngModelChange)="notes[i.id] = $event"></label>
              <button class="go" type="button" (click)="update(i)" [disabled]="(pending[i.id] ?? i.status) === i.status && (notes[i.id] ?? i.note ?? '') === (i.note ?? '')">Update</button>
            </div>
          </article>
        } @empty { <p class="muted">No investor has offered yet. Once your listing is approved, offers appear here.</p> }
      </div>
    }
  `,
})
export class InterestsPage implements OnInit {
  private api = inject(Api);
  readonly stages = STAGES;
  readonly tab = signal<'made' | 'received'>('made');
  readonly made = signal<InterestRow[]>([]);
  readonly received = signal<InterestRow[]>([]);
  readonly error = signal('');
  pending: Record<number, string | undefined> = {};
  notes: Record<number, string | undefined> = {};

  async ngOnInit() { await this.load(); if (!this.made().length && this.received().length) this.tab.set('received'); }

  async load() {
    this.error.set('');
    try {
      const [m, r] = await Promise.all([this.api.made(), this.api.received()]);
      this.made.set(m); this.received.set(r);
    } catch (e) { this.error.set(errorText(e)); }
  }
  idx(s: string) { return STAGES.findIndex(x => x.key === s); }
  label(s: string) { return STAGES.find(x => x.key === s)?.label ?? s; }

  async update(i: InterestRow) {
    try {
      await this.api.setStatus(i.id, this.pending[i.id] ?? i.status, this.notes[i.id] ?? i.note ?? '');
      delete this.pending[i.id]; delete this.notes[i.id];
      await this.load();
    } catch (e) { this.error.set(errorText(e)); }
  }
}
