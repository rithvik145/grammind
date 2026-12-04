import { Component, Input, OnChanges, signal } from '@angular/core';
import { inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, errorText } from '../core/api.service';
import { Listing, Scheme } from '../core/models';

interface Cell { text: string; best: boolean; }
interface CmpRow { label: string; cells: Cell[]; }
type Loc = Record<string, unknown>;

const inr = (v: unknown) => {
  if (v === null || v === undefined || v === '') return '-';
  const d = Number(v);
  if (d >= 10_000_000) return 'Rs ' + +(d / 10_000_000).toFixed(2) + ' crore';
  if (d >= 100_000) return 'Rs ' + +(d / 100_000).toFixed(2) + ' lakh';
  return 'Rs ' + d.toLocaleString('en-IN');
};
const num = (v: unknown) => (v === null || v === undefined ? '-' : Number(v).toLocaleString('en-IN'));

/** Marks the best value in a row: 'min' or 'max'. Ties and missing values are left unmarked. */
function mark(values: (number | null | undefined)[], texts: string[], best?: 'min' | 'max'): Cell[] {
  const nums = values.filter((v): v is number => typeof v === 'number' && !isNaN(v));
  const target = best && nums.length > 1 ? (best === 'min' ? Math.min(...nums) : Math.max(...nums)) : null;
  const distinct = new Set(nums).size > 1;
  return texts.map((t, i) => ({ text: t, best: target !== null && distinct && values[i] === target }));
}

@Component({
  standalone: true,
  imports: [RouterLink],
  template: `
    <h1>Side-by-side comparison</h1>
    <p class="sub">Green rows highlight the stronger value for that line. Pick items from the <a routerLink="/market">Marketplace</a>, <a routerLink="/schemes">Schemes</a> or your <a routerLink="/shortlist">Shortlist</a>.</p>
    @if (error()) { <p class="err" role="alert">{{ error() }}</p> }

    @if (listingRows().length) {
      <h2>Listings</h2>
      <div class="tablewrap"><table class="cmp">
        <thead><tr><th></th>@for (n of listingNames(); track $index) { <th>{{ n }}</th> }</tr></thead>
        <tbody>@for (r of listingRows(); track r.label) {
          <tr><td>{{ r.label }}</td>@for (c of r.cells; track $index) { <td [style.background]="c.best ? 'color-mix(in srgb, var(--green) 18%, transparent)' : null" [style.font-weight]="c.best ? 700 : null">{{ c.text }}</td> }</tr>
        }</tbody></table></div>
    }

    @if (schemeRows().length) {
      <h2 style="margin-top:20px">Schemes</h2>
      <div class="tablewrap"><table class="cmp">
        <thead><tr><th></th>@for (n of schemeNames(); track $index) { <th>{{ n }}</th> }</tr></thead>
        <tbody>@for (r of schemeRows(); track r.label) {
          <tr><td>{{ r.label }}</td>@for (c of r.cells; track $index) { <td [style.background]="c.best ? 'color-mix(in srgb, var(--green) 18%, transparent)' : null">{{ c.text }}</td> }</tr>
        }</tbody></table></div>
      <div class="row" style="margin-top:8px">@for (s of schemes(); track s.id) { @if (s.url) { <a class="ghost" [href]="s.url" target="_blank" rel="noopener noreferrer">{{ s.name.split(' - ')[0] }} official page</a> } }</div>
    }

    @if (!loading() && !listingRows().length && !schemeRows().length && !error()) { <p class="muted">Nothing to compare yet.</p> }
  `,
})
export class ComparePage implements OnChanges {
  private api = inject(Api);
  @Input() l?: string;
  @Input() s?: string;

  readonly loading = signal(false);
  readonly error = signal('');
  readonly listingNames = signal<string[]>([]);
  readonly listingRows = signal<CmpRow[]>([]);
  readonly schemes = signal<Scheme[]>([]);
  readonly schemeNames = signal<string[]>([]);
  readonly schemeRows = signal<CmpRow[]>([]);

  async ngOnChanges() {
    this.loading.set(true); this.error.set('');
    const ids = (v?: string) => (v ? v.split(',').filter(Boolean) : []);
    try {
      const r = await this.api.compare(ids(this.l), ids(this.s));
      this.buildListings(r.listings);
      this.buildSchemes(r.schemes);
    } catch (e) { this.error.set(errorText(e)); } finally { this.loading.set(false); }
  }

  private buildListings(items: { listing: Listing; location: Loc }[]) {
    this.listingNames.set(items.map(i => i.listing.businessType));
    if (!items.length) { this.listingRows.set([]); return; }
    const L = items.map(i => i.listing), C = items.map(i => i.location);
    const row = (label: string, vals: (number | null | undefined)[], text: (v: number | null | undefined) => string, best?: 'min' | 'max'): CmpRow =>
      ({ label, cells: mark(vals, vals.map(text), best) });
    const txt = (label: string, vals: string[]): CmpRow => ({ label, cells: vals.map(t => ({ text: t || '-', best: false })) });
    const n = (k: string) => C.map(c => (c[k] === undefined ? null : Number(c[k])));
    this.listingRows.set([
      txt('Location', L.map(l => [l.village, l.district, l.state].filter(Boolean).join(', '))),
      txt('Sector', L.map(l => l.sectors.join(', '))),
      row('Funding needed', L.map(l => l.fundingRequired), inr, 'min'),
      row('Owner contribution', L.map(l => l.ownerContribution ?? null), inr, 'max'),
      row('Monthly surplus', L.map(l => l.monthlySurplus ?? null), inr, 'max'),
      row('Repayment strength (DSCR)', L.map(l => l.dscr ?? null), v => (v == null ? '-' : String(v)), 'max'),
      row('Break-even (units)', L.map(l => l.breakEven ?? null), num, 'min'),
      txt('Risk', L.map(l => l.riskLevel ?? '')),
      txt('Decision', L.map(l => l.decisionKey ?? '')),
      row('Open investor interest', L.map(l => l.interests), v => String(v ?? 0)),
      row('District population (2011)', n('districtPopulation'), num),
      row('Sub-district population (2011)', n('subdistrictPopulation'), num),
      row('Share of state population %', n('shareOfState'), v => (v == null ? '-' : String(v))),
      row('Listings in district', n('listingsInDistrict'), v => (v == null ? '-' : String(v))),
      row('Investor interest in district', n('interestInDistrictRs'), inr),
      row('District opportunity score', n('opportunityScore'), v => (v == null ? '-' : v + '/100'), 'max'),
    ]);
  }

  private buildSchemes(items: Scheme[]) {
    this.schemes.set(items);
    this.schemeNames.set(items.map(s => s.name.split(' - ')[0]));
    if (!items.length) { this.schemeRows.set([]); return; }
    const t = (label: string, vals: string[]): CmpRow => ({ label, cells: vals.map(x => ({ text: x || '-', best: false })) });
    const list = (a: string[]) => (a.length ? a.join(', ') : '-');
    this.schemeRows.set([
      t('Type', items.map(s => s.kind.toLowerCase())),
      t('Agency', items.map(s => s.agency ?? '')),
      t('Benefit', items.map(s => s.benefit ?? '')),
      { label: 'Minimum funding', cells: mark(items.map(s => s.minFunding ?? null), items.map(s => (s.minFunding ? inr(s.minFunding) : 'None')), 'min') },
      { label: 'Maximum funding', cells: mark(items.map(s => s.maxFunding ?? null), items.map(s => (s.maxFunding ? inr(s.maxFunding) : 'No fixed limit')), 'max') },
      t('Sectors', items.map(s => list(s.sectors))),
      t('States', items.map(s => list(s.states))),
      t('Categories', items.map(s => list(s.categories))),
      t('Who can apply', items.map(s => s.eligibility ?? '')),
      t('Summary', items.map(s => s.summary ?? '')),
    ]);
  }
}
