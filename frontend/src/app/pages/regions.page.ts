import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorText } from '../core/api.service';
import { Net } from '../core/net.service';
import { RegionRow } from '../core/models';
import { IndianPipe, InrPipe } from '../core/pipes';

interface Tile { row: RegionRow; left: number; top: number; width: number; height: number; }
type Metric = 'score' | 'population' | 'listings' | 'interestAmount';

const W = 16, H = 9; // layout units, converted to percentages

function layout(items: { row: RegionRow; v: number }[], x: number, y: number, w: number, h: number): Tile[] {
  if (items.length === 0) return [];
  if (items.length === 1) return [{ row: items[0].row, left: x, top: y, width: w, height: h }];
  const total = items.reduce((a, b) => a + b.v, 0);
  let acc = 0, i = 0;
  while (i < items.length - 1 && acc + items[i].v < total / 2) { acc += items[i].v; i++; }
  if (i === 0) { acc = items[0].v; i = 1; }
  const f = total === 0 ? 0.5 : acc / total;
  const a = items.slice(0, i), b = items.slice(i);
  return w >= h
    ? [...layout(a, x, y, w * f, h), ...layout(b, x + w * f, y, w * (1 - f), h)]
    : [...layout(a, x, y, w, h * f), ...layout(b, x, y + h * f, w, h * (1 - f))];
}

@Component({
  standalone: true,
  imports: [FormsModule, IndianPipe, InrPipe],
  template: `
    <h1>Regions &amp; opportunity</h1>
    <p class="sub">Drill from state to district to sub-district. Scores combine Census 2011 population with live listings and investor interest.</p>

    <nav class="crumbs" aria-label="Region path">
      <button type="button" class="ghost" (click)="goIndia()" [disabled]="!state()">India</button>
      @if (state()) { <span aria-hidden="true">&rsaquo;</span>
        <button type="button" class="ghost" (click)="goState(state())" [disabled]="!district()">{{ state() }}</button> }
      @if (district()) { <span aria-hidden="true">&rsaquo;</span> <b>{{ district() }}</b> }
    </nav>

    @if (error()) { <p class="err" role="alert">{{ error() }}</p> }

    <div class="row panel">
      <label class="f"><span>Rank by</span>
        <select [ngModel]="metric()" (ngModelChange)="metric.set($event)">
          <option value="score">Opportunity score</option><option value="population">Population</option>
          <option value="listings">Approved listings</option><option value="interestAmount">Investor interest (Rs)</option></select></label>
      <label class="row tight" style="align-items:center;font-weight:600"><input type="checkbox" [checked]="showViz()" (change)="showViz.set(!showViz())"> Show map and charts</label>
      <span class="muted grow">{{ levelLabel() }} - {{ rows().length }} places</span>
    </div>

    @if (showViz() && rows().length) {
      <div class="split">
        <section aria-label="Region tile map">
          <div class="treemap" role="group" [attr.aria-label]="'Tile map of ' + levelLabel()">
            @for (t of tiles(); track t.row.name + t.row.district) {
              <button type="button" class="tile" [style.left.%]="t.left" [style.top.%]="t.top" [style.width.%]="t.width" [style.height.%]="t.height"
                      [style.--s]="t.row.score" [title]="t.row.name + ' - population ' + (t.row.population | indian) + ', score ' + t.row.score"
                      (click)="drill(t.row)" [attr.aria-label]="t.row.name + ', score ' + t.row.score + ', population ' + t.row.population">
                @if (t.width > 7 && t.height > 9) { {{ t.row.name }}<small>{{ t.row.score }}</small> }
              </button>
            }
          </div>
          <div class="legend"><span>Lower score</span><i></i><span>Higher score</span>
            <span>&middot; Tile size follows population (softened so small places stay visible). This is a tile map, not a boundary map.</span></div>
        </section>
        <section class="card" aria-label="Top places chart">
          <h2>Top 10 by {{ metricLabel() }}</h2>
          <div class="bars">
            @for (r of top(); track r.name + r.district) {
              <div class="bar">
                <button type="button" (click)="drill(r)" [title]="r.name">{{ r.name }}</button>
                <div class="track"><div class="fill" [style.width.%]="pct(r)"></div></div>
                <span class="val">{{ fmt(r) }}</span>
              </div>
            }
          </div>
        </section>
      </div>
    }

    @if (selected(); as r) {
      <section class="card panel" style="margin-top:16px" aria-live="polite">
        <h2>{{ r.name }}@if (r.level !== 'STATE') { <small>, {{ r.level === 'SUBDISTRICT' ? r.district + ', ' : '' }}{{ r.state }}</small> }</h2>
        <div class="row" style="gap:24px">
          <div><small>Population (2011)</small><div><b>{{ r.population | indian }}</b> ({{ r.share }}% of parent)</div></div>
          <div><small>Approved listings</small><div><b>{{ r.listings }}</b> asking {{ r.fundingAsked | inr }}</div></div>
          <div><small>Investor interest</small><div><b>{{ r.interests }}</b> offers, {{ r.interestAmount | inr }}</div></div>
          <div><small>Opportunity score</small><div><b>{{ r.score }}/100</b></div></div>
        </div>
        @if (r.components) {
          <p class="muted" style="margin-top:8px">Score parts: @for (c of components(r); track c[0]) { {{ c[0] }} {{ c[1] }}; }</p>
        }
      </section>
    }

    <div class="tablewrap" style="margin-top:12px"><table>
      <caption class="sr">{{ levelLabel() }} scorecard</caption>
      <thead><tr><th>Name</th><th class="n">Population</th><th class="n">Share %</th>@if (level() !== 'SUBDISTRICT') { <th class="n">{{ level() === 'STATE' ? 'Districts' : 'Sub-districts' }}</th> }
        <th class="n">Listings</th><th class="n">Interest</th><th class="n">Score</th></tr></thead>
      <tbody>
        @for (r of sorted(); track r.name + r.district) {
          <tr [class.best]="selected()?.name === r.name">
            <td>@if (r.level !== 'SUBDISTRICT') { <button type="button" class="ghost" (click)="drill(r)">{{ r.name }}</button> } @else { <button type="button" class="ghost" (click)="selected.set(r)">{{ r.name }}</button> }</td>
            <td class="n">{{ r.population | indian }}</td><td class="n">{{ r.share }}</td>
            @if (level() !== 'SUBDISTRICT') { <td class="n">{{ r.children }}</td> }
            <td class="n">{{ r.listings }}</td><td class="n">{{ r.interestAmount | inr }}</td><td class="n"><b>{{ r.score }}</b></td>
          </tr>
        }
      </tbody></table></div>
    @if (method()) { <p class="muted" style="margin-top:10px"><b>How the score works.</b> {{ method() }} Source: {{ source() }}.</p> }
  `,
})
export class RegionsPage implements OnInit {
  private api = inject(Api);
  private net = inject(Net);

  readonly state = signal('');
  readonly district = signal('');
  readonly rows = signal<RegionRow[]>([]);
  readonly metric = signal<Metric>('score');
  readonly showViz = signal(!this.net.lite());
  readonly selected = signal<RegionRow | null>(null);
  readonly error = signal('');
  readonly method = signal('');
  readonly source = signal('');

  readonly level = computed(() => (this.district() ? 'SUBDISTRICT' : this.state() ? 'DISTRICT' : 'STATE'));
  readonly levelLabel = computed(() => ({ STATE: 'States and union territories', DISTRICT: 'Districts of ' + this.state(), SUBDISTRICT: 'Sub-districts of ' + this.district() })[this.level()]);
  readonly metricLabel = computed(() => ({ score: 'opportunity score', population: 'population', listings: 'approved listings', interestAmount: 'investor interest' })[this.metric()]);

  readonly sorted = computed(() => {
    const m = this.metric();
    return [...this.rows()].sort((a, b) => (b[m] as number) - (a[m] as number) || b.population - a.population);
  });
  readonly top = computed(() => this.sorted().slice(0, 10));
  readonly tiles = computed(() => {
    const items = [...this.rows()].sort((a, b) => b.population - a.population).map(row => ({ row, v: Math.pow(Math.max(row.population, 1), 0.7) }));
    return layout(items, 0, 0, W, H).map(t => ({ ...t, left: t.left / W * 100, top: t.top / H * 100, width: t.width / W * 100, height: t.height / H * 100 }));
  });

  ngOnInit() { this.goIndia(); }

  private async load(fn: () => ReturnType<Api['states']>) {
    this.error.set(''); this.selected.set(null);
    try {
      const r = await fn();
      this.rows.set(r.rows); this.method.set(r.method); this.source.set(r.source);
    } catch (e) { this.error.set(errorText(e)); this.rows.set([]); }
  }

  goIndia() { this.state.set(''); this.district.set(''); return this.load(() => this.api.states()); }
  goState(s: string) { this.state.set(s); this.district.set(''); return this.load(() => this.api.districts(s)); }
  goDistrict(s: string, d: string) { this.state.set(s); this.district.set(d); return this.load(() => this.api.subdistricts(s, d)); }

  drill(r: RegionRow) {
    if (r.level === 'STATE') this.goState(r.name);
    else if (r.level === 'DISTRICT') this.goDistrict(r.state, r.name);
    else this.selected.set(r);
  }

  pct(r: RegionRow) {
    const max = Math.max(...this.top().map(x => x[this.metric()] as number), 1);
    return Math.max(2, (r[this.metric()] as number) / max * 100);
  }
  fmt(r: RegionRow) {
    const v = r[this.metric()] as number;
    return this.metric() === 'interestAmount' ? (v >= 100000 ? (v / 100000).toFixed(1) + ' L' : String(v)) : v.toLocaleString('en-IN');
  }
  components(r: RegionRow) { return Object.entries(r.components ?? {}); }
}
