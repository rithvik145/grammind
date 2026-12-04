import { Component, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Api, errorText } from '../core/api.service';
import { Listing, Scheme } from '../core/models';
import { InrPipe } from '../core/pipes';

@Component({
  standalone: true,
  imports: [InrPipe, RouterLink],
  template: `
    <h1>Your shortlist</h1>
    <p class="sub">Listings and schemes you saved. Tick up to four of each and compare them side by side.</p>
    @if (error()) { <p class="err" role="alert">{{ error() }}</p> }

    <div class="card panel row">
      <span class="grow"><b>{{ pl().length }}</b> listings and <b>{{ ps().length }}</b> schemes ticked</span>
      <button class="go" type="button" [disabled]="pl().length + ps().length < 2" (click)="compare()">Compare selected</button>
    </div>

    <h2>Listings ({{ listings().length }})</h2>
    <div class="grid">
      @for (l of listings(); track l.id) {
        <article class="card">
          <h3>{{ l.businessType }}</h3>
          <p class="muted">{{ l.district }}, {{ l.state }} &middot; needs {{ l.fundingRequired | inr }}</p>
          <div class="row tight">
            <label class="row tight" style="align-items:center"><input type="checkbox" [checked]="pl().includes(l.id)" (change)="toggle(pl, l.id)"> Compare</label>
            <span class="grow"></span>
            <button class="ghost danger" type="button" (click)="remove('listing', l.id)">Remove</button>
          </div>
        </article>
      } @empty { <p class="muted">No saved listings. Tap the star on a card in the <a routerLink="/market">Marketplace</a>.</p> }
    </div>

    <h2 style="margin-top:20px">Schemes ({{ schemes().length }})</h2>
    <div class="grid">
      @for (s of schemes(); track s.id) {
        <article class="card">
          <h3>{{ s.name }}</h3>
          <p class="muted">{{ s.benefit }}</p>
          <div class="row tight">
            <label class="row tight" style="align-items:center"><input type="checkbox" [checked]="ps().includes(s.id)" (change)="toggle(ps, s.id)"> Compare</label>
            <span class="grow"></span>
            <button class="ghost danger" type="button" (click)="remove('scheme', s.id)">Remove</button>
          </div>
        </article>
      } @empty { <p class="muted">No saved schemes. Star one on the <a routerLink="/schemes">Schemes</a> page.</p> }
    </div>
  `,
})
export class ShortlistPage implements OnInit {
  private api = inject(Api);
  private router = inject(Router);
  readonly listings = signal<Listing[]>([]);
  readonly schemes = signal<Scheme[]>([]);
  readonly pl = signal<string[]>([]);
  readonly ps = signal<string[]>([]);
  readonly error = signal('');

  async ngOnInit() { await this.load(); }

  async load() {
    try {
      const r = await this.api.loadShortlist();
      this.listings.set(r.listings); this.schemes.set(r.schemes);
      this.pl.update(p => p.filter(id => r.listingIds.includes(id)));
      this.ps.update(p => p.filter(id => r.schemeIds.includes(id)));
    } catch (e) { this.error.set(errorText(e)); }
  }

  toggle(sig: { (): string[]; set(v: string[]): void }, id: string) {
    const p = sig();
    sig.set(p.includes(id) ? p.filter(x => x !== id) : p.length < 4 ? [...p, id] : p);
  }

  async remove(type: 'listing' | 'scheme', id: string) {
    try { await this.api.toggleSaved(type, id); await this.load(); } catch (e) { this.error.set(errorText(e)); }
  }

  compare() { this.router.navigate(['/compare'], { queryParams: { l: this.pl().join(',') || null, s: this.ps().join(',') || null } }); }
}
