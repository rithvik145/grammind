import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorText, Query } from '../core/api.service';
import { Preset } from '../core/models';

interface Field { key: string; label: string; type: 'text' | 'number' | 'select'; options?: string[]; hint?: string; }

const FIELDS: Record<string, Field[]> = {
  listings: [
    { key: 'q', label: 'Search', type: 'text' }, { key: 'state', label: 'State', type: 'text' }, { key: 'district', label: 'District', type: 'text' },
    { key: 'sector', label: 'Sector', type: 'select', options: ['', 'agri', 'dairy', 'poultry', 'food', 'manufacturing', 'service', 'trade', 'handicraft', 'textile'] },
    { key: 'risk', label: 'Risk', type: 'select', options: ['', 'Low', 'Moderate', 'High'] },
    { key: 'minFunding', label: 'Needs at least (Rs)', type: 'number' }, { key: 'maxFunding', label: 'Needs at most (Rs)', type: 'number' },
    { key: 'sort', label: 'Sort', type: 'select', options: ['newest', 'funding_asc', 'funding_desc', 'dscr'] },
  ],
  interests: [
    { key: 'status', label: 'Stage', type: 'select', options: ['', 'NEW', 'UNDER_REVIEW', 'MATCHED', 'CLOSED'] },
    { key: 'state', label: 'State', type: 'text' }, { key: 'district', label: 'District', type: 'text' },
    { key: 'minAmount', label: 'Amount at least (Rs)', type: 'number' }, { key: 'maxAmount', label: 'Amount at most (Rs)', type: 'number' },
  ],
  census: [
    { key: 'level', label: 'Level', type: 'select', options: ['district', 'subdistrict'] },
    { key: 'state', label: 'State', type: 'text' }, { key: 'district', label: 'District (for sub-districts)', type: 'text' },
    { key: 'places', label: 'Compare only these (comma separated)', type: 'text', hint: 'e.g. Thane, Pune, Nashik' },
    { key: 'sort', label: 'Sort', type: 'select', options: ['score', 'population', 'listings', 'demand', 'name'] },
    { key: 'limit', label: 'Rows', type: 'number' },
  ],
};

const TITLES: Record<string, string> = {
  listings: 'Listings', interests: 'Investor interests (yours)', census: 'Census 2011 comparison',
};

@Component({
  standalone: true,
  imports: [FormsModule],
  template: `
    <h1>Reports &amp; export</h1>
    <p class="sub">Filter, preview and download as CSV, Excel or PDF. Save the filters as a preset to reuse them.</p>

    <div class="split">
      <section>
        <form class="card panel" (ngSubmit)="refresh()">
          <div class="row">
            <label class="f"><span>Report</span>
              <select name="rep" [ngModel]="report()" (ngModelChange)="setReport($event)">@for (r of reports; track r) { <option [value]="r">{{ titles[r] }}</option> }</select></label>
            <label class="f"><span>Format</span>
              <select name="fmt" [(ngModel)]="format"><option value="csv">CSV (opens in Excel)</option><option value="xlsx">Excel (.xlsx)</option><option value="pdf">PDF</option></select></label>
          </div>
          <div class="row" style="margin-top:10px">
            @for (f of fields(); track f.key) {
              <label class="f"><span>{{ f.label }}</span>
                @if (f.type === 'select') {
                  <select [name]="f.key" [(ngModel)]="filters[f.key]">@for (o of f.options; track o) { <option [value]="o">{{ o || 'Any' }}</option> }</select>
                } @else {
                  <input [name]="f.key" [type]="f.type" [placeholder]="f.hint ?? ''" [(ngModel)]="filters[f.key]">
                }</label>
            }
          </div>
          <div class="row" style="margin-top:12px">
            <button class="ghost" type="submit">Preview</button>
            <button class="go" type="button" (click)="download()" [disabled]="busy()">Download {{ format.toUpperCase() }}</button>
            <button class="ghost" type="button" (click)="reset()">Clear filters</button>
          </div>
          @if (msg()) { <p class="ok" role="status" style="margin-top:8px">{{ msg() }}</p> }
          @if (error()) { <p class="err" role="alert" style="margin-top:8px">{{ error() }}</p> }
        </form>

        @if (pv(); as p) {
          <div class="card">
            <h2>{{ p.title }} <small>- {{ p.total }} rows</small></h2>
            <p class="muted">{{ p.subtitle }}</p>
            <div class="tablewrap"><table>
              <thead><tr>@for (c of p.columns; track $index) { <th>{{ c }}</th> }</tr></thead>
              <tbody>@for (r of p.rows; track $index) { <tr>@for (v of r; track $index) { <td>{{ v ?? '' }}</td> }</tr> }</tbody></table></div>
            @if (p.total > p.rows.length) { <p class="muted">Showing the first {{ p.rows.length }}. The download has all {{ p.total }}.</p> }
          </div>
        }
      </section>

      <aside class="card" aria-label="Saved presets">
        <h2>Saved presets</h2>
        <div class="row tight" style="margin-bottom:10px">
          <label class="f grow"><span class="sr">Preset name</span><input name="pn" [(ngModel)]="presetName" maxlength="60" placeholder="Name this filter set"></label>
          <button class="go" type="button" (click)="savePreset()" [disabled]="!presetName.trim()">Save</button>
        </div>
        @for (p of presets(); track p.id) {
          <div class="row tight" style="margin-bottom:6px;align-items:center">
            <button class="ghost grow" type="button" style="text-align:left" (click)="apply(p)">{{ p.name }} <small>{{ titles[p.report] }} / {{ p.format }}</small></button>
            <button class="ghost danger" type="button" (click)="removePreset(p)" [attr.aria-label]="'Delete preset ' + p.name">&times;</button>
          </div>
        } @empty { <p class="muted">No presets yet.</p> }
      </aside>
    </div>
  `,
})
export class ReportsPage implements OnInit {
  private api = inject(Api);
  readonly reports = ['listings', 'interests', 'census'];
  readonly titles = TITLES;
  readonly report = signal('listings');
  readonly fields = signal<Field[]>(FIELDS['listings']);
  readonly pv = signal<{ title: string; subtitle: string; columns: string[]; total: number; rows: unknown[][] } | null>(null);
  readonly presets = signal<Preset[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly msg = signal('');
  filters: Record<string, string> = {};
  format = 'csv';
  presetName = '';

  ngOnInit() { this.setReport('listings'); this.loadPresets(); }

  setReport(r: string) {
    this.report.set(r);
    this.fields.set(FIELDS[r]);
    this.reset(false);
    this.refresh();
  }

  reset(refresh = true) {
    this.filters = {};
    for (const f of this.fields()) this.filters[f.key] = f.type === 'select' ? (f.options?.[0] ?? '') : '';
    if (this.report() === 'census') this.filters['limit'] = '50';
    if (refresh) this.refresh();
  }

  private query(): Query {
    const q: Query = {};
    for (const [k, v] of Object.entries(this.filters)) if (v !== '' && v !== null && v !== undefined) q[k] = String(v);
    return q;
  }

  async refresh() {
    this.error.set(''); this.msg.set('');
    try { this.pv.set(await this.api.preview(this.report(), this.query())); }
    catch (e) { this.pv.set(null); this.error.set(errorText(e)); }
  }

  async download() {
    this.busy.set(true); this.error.set(''); this.msg.set('');
    try {
      const n = await this.api.download(this.report(), this.format, this.query());
      this.msg.set(`Downloaded ${n} rows as ${this.format.toUpperCase()}.`);
    } catch (e) { this.error.set(errorText(e)); } finally { this.busy.set(false); }
  }

  async loadPresets() { try { this.presets.set(await this.api.presets()); } catch { /* optional */ } }

  async savePreset() {
    this.error.set('');
    try {
      await this.api.savePreset({ name: this.presetName.trim(), report: this.report(), format: this.format, filters: this.query() });
      this.presetName = '';
      this.msg.set('Preset saved.');
      this.loadPresets();
    } catch (e) { this.error.set(errorText(e)); }
  }

  apply(p: Preset) {
    this.report.set(p.report);
    this.fields.set(FIELDS[p.report]);
    this.reset(false);
    Object.assign(this.filters, p.filters);
    this.format = p.format;
    this.refresh();
  }

  async removePreset(p: Preset) {
    try { await this.api.deletePreset(p.id); this.loadPresets(); } catch (e) { this.error.set(errorText(e)); }
  }
}
