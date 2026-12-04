import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, errorText, Query } from '../core/api.service';
import { Preset } from '../core/models';

/** One choice in a list: the value sent to the server and the words people see. */
interface Opt { v: string; l: string; }
/**
 * How a filter is shown. Everything is picked from a list except the free-text search:
 * state and district lists come from the Census data, "places" is a tick list of the chosen state's districts.
 */
interface Field { key: string; label: string; type: 'business' | 'select' | 'state' | 'district' | 'places'; options?: Opt[]; }

const o = (v: string, l: string): Opt => ({ v, l });
const ANY = o('', 'Any');
const RUPEES: Opt[] = [o('10000', 'Rs 10,000'), o('25000', 'Rs 25,000'), o('50000', 'Rs 50,000'), o('100000', 'Rs 1 lakh'),
  o('200000', 'Rs 2 lakh'), o('500000', 'Rs 5 lakh'), o('1000000', 'Rs 10 lakh'), o('2500000', 'Rs 25 lakh'), o('5000000', 'Rs 50 lakh')];

const FIELDS: Record<string, Field[]> = {
  listings: [
    { key: 'q', label: 'Business', type: 'business' },
    { key: 'state', label: 'State', type: 'state' }, { key: 'district', label: 'District', type: 'district' },
    { key: 'sector', label: 'Sector', type: 'select', options: [ANY, o('agri', 'Agriculture'), o('dairy', 'Dairy'), o('poultry', 'Poultry'),
      o('food', 'Food processing'), o('manufacturing', 'Manufacturing'), o('service', 'Services'), o('trade', 'Trade / shop'),
      o('handicraft', 'Handicraft'), o('textile', 'Textile')] },
    { key: 'risk', label: 'Risk', type: 'select', options: [ANY, o('Low', 'Low'), o('Moderate', 'Moderate'), o('High', 'High')] },
    { key: 'minFunding', label: 'Needs at least', type: 'select', options: [ANY, ...RUPEES] },
    { key: 'maxFunding', label: 'Needs at most', type: 'select', options: [ANY, ...RUPEES] },
    { key: 'sort', label: 'Sort by', type: 'select', options: [o('newest', 'Newest first'), o('funding_asc', 'Smallest funding first'),
      o('funding_desc', 'Largest funding first'), o('dscr', 'Best repayment cover first')] },
  ],
  interests: [
    { key: 'status', label: 'Stage', type: 'select', options: [ANY, o('NEW', 'New'), o('UNDER_REVIEW', 'Under review'), o('MATCHED', 'Matched'), o('CLOSED', 'Closed')] },
    { key: 'state', label: 'State', type: 'state' }, { key: 'district', label: 'District', type: 'district' },
    { key: 'minAmount', label: 'Amount at least', type: 'select', options: [ANY, ...RUPEES] },
    { key: 'maxAmount', label: 'Amount at most', type: 'select', options: [ANY, ...RUPEES] },
  ],
  census: [
    { key: 'level', label: 'Compare', type: 'select', options: [o('district', 'Districts'), o('subdistrict', 'Sub-districts (blocks / taluks)')] },
    { key: 'state', label: 'State', type: 'state' }, { key: 'district', label: 'District', type: 'district' },
    { key: 'sort', label: 'Sort by', type: 'select', options: [o('score', 'Opportunity score'), o('population', 'Population'),
      o('listings', 'Listings'), o('demand', 'Demand'), o('name', 'Name (A to Z)')] },
    { key: 'limit', label: 'Rows', type: 'select', options: [o('10', '10'), o('25', '25'), o('50', '50'), o('100', '100'), o('500', '500')] },
    { key: 'places', label: 'Places to compare', type: 'places' },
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
    <p class="sub">Pick what you want to see, preview it, and download as CSV, Excel or PDF. Save your choices as a preset to reuse them.</p>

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
              @switch (f.type) {
                @case ('state') {
                  <label class="f"><span>{{ f.label }}</span>
                    <select [name]="f.key" [ngModel]="filters[f.key]" (ngModelChange)="pickState($event)">
                      <option value="">All states</option>
                      @for (s of states(); track s) { <option [value]="s">{{ s }}</option> }
                    </select></label>
                }
                @case ('district') {
                  <!-- census by districts: the districts are ticked below, so no separate district question -->
                  @if (report() !== 'census' || filters['level'] === 'subdistrict') {
                  <label class="f"><span>{{ f.label }}</span>
                    <select [name]="f.key" [ngModel]="filters[f.key]" (ngModelChange)="pickDistrict($event)" [disabled]="!filters['state']">
                      <option value="">{{ filters['state'] ? 'All districts' : 'Pick a state first' }}</option>
                      @for (d of districts(); track d) { <option [value]="d">{{ d }}</option> }
                    </select></label>
                  }
                }
                @case ('places') {
                  <div class="places">
                    <label class="f"><span>{{ f.label }}</span>
                      <select #add (change)="addPlace(add.value); add.value = ''" [disabled]="!placeList().length" aria-label="Add a place to compare">
                        <option value="">{{ !placeList().length
                          ? (filters['level'] === 'subdistrict' ? 'Pick a state and district first' : 'Pick a state first')
                          : picked().length ? 'Add another place...' : 'All places (pick to narrow down)' }}</option>
                        @for (p of placeList(); track p) { @if (!picked().includes(p)) { <option [value]="p">{{ p }}</option> } }
                      </select></label>
                    @if (picked().length) {
                      <div class="chips">
                        @for (p of picked(); track p) {
                          <span class="chip">{{ p }}<button type="button" (click)="togglePlace(p)" [attr.aria-label]="'Remove ' + p">&times;</button></span>
                        }
                        <button type="button" class="ghost small" (click)="setPlaces([])">Clear all</button>
                      </div>
                    }
                  </div>
                }
                @case ('select') {
                  <label class="f"><span>{{ f.label }}</span>
                    <select [name]="f.key" [ngModel]="filters[f.key]" (ngModelChange)="set(f.key, $event)">
                      @for (x of f.options; track x.v) { <option [value]="x.v">{{ x.l }}</option> }
                    </select></label>
                }
                @default {
                  <label class="f"><span>{{ f.label }}</span>
                    <select [name]="f.key" [ngModel]="filters[f.key]" (ngModelChange)="set(f.key, $event)">
                      <option value="">All businesses</option>
                      @for (b of businesses(); track b) { <option [value]="b">{{ b }}</option> }
                    </select></label>
                }
              }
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
  styles: [`
    .places{flex:1 1 100%;min-width:0;display:flex;flex-direction:column;gap:8px}
    .chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
    .chip{display:inline-flex;align-items:center;gap:4px;padding:3px 4px 3px 12px;border-radius:99px;border:1.5px solid var(--green);font-size:14px;font-weight:600}
    .chip button{border:0;background:transparent;padding:0 6px;font-size:18px;line-height:1;cursor:pointer;color:inherit}
    button.small{padding:3px 10px;font-size:13px}
  `],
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
  readonly states = signal<string[]>([]);
  /** today's states and districts (Telangana, Ladakh and newer districts included), for listings and interests */
  private today: { state: string; districts: string[] }[] = [];
  /** Census 2011 names, for the census report: its data uses the 2011 states and districts */
  private censusStates: string[] = [];
  private seq = 0;
  readonly districts = signal<string[]>([]);
  /** districts (or sub-districts) that can be ticked for the census comparison */
  readonly placeList = signal<string[]>([]);
  readonly picked = signal<string[]>([]);
  /** business names for the Business dropdown (approved listings) */
  readonly businesses = signal<string[]>([]);
  filters: Record<string, string> = {};
  format = 'csv';
  presetName = '';

  async ngOnInit() {
    this.setReport('listings');
    this.loadPresets();
    await Promise.all([
      fetch('/data/states.json').then(r => r.json()).then(d => { this.today = d; }).catch(() => { /* lists stay empty */ }),
      this.api.states().then(r => { this.censusStates = r.rows.map(x => x.name).sort((a, b) => a.localeCompare(b)); }).catch(() => { /* lists stay empty */ }),
      this.api.listings({}).then(l => { this.businesses.set([...new Set(l.map(x => x.businessType).filter(Boolean))].sort((a, b) => a.localeCompare(b))); }).catch(() => { /* list stays empty */ }),
    ]);
    this.fillStates();
  }

  private fillStates() {
    this.states.set(this.report() === 'census' ? this.censusStates : this.today.map(s => s.state));
  }

  private async districtsOf(state: string): Promise<string[]> {
    if (!state) return [];
    if (this.report() !== 'census') return this.today.find(s => s.state === state)?.districts ?? [];
    try { return (await this.api.districts(state)).rows.map(r => r.name).sort((a, b) => a.localeCompare(b)); } catch { return []; }
  }

  setReport(r: string) {
    this.report.set(r);
    this.fields.set(FIELDS[r]);
    this.fillStates();
    this.reset(false);
    this.refresh();
  }

  reset(refresh = true) {
    this.filters = {};
    for (const f of this.fields()) this.filters[f.key] = f.type === 'select' ? (f.options?.[0]?.v ?? '') : '';
    if (this.report() === 'census') this.filters['limit'] = '50';
    this.districts.set([]); this.placeList.set([]); this.picked.set([]);
    if (refresh) this.refresh();
  }

  set(key: string, v: string) {
    this.filters[key] = v;
    if (key === 'level') {
      this.picked.set([]); this.filters['places'] = '';
      if (v === 'district') this.filters['district'] = '';
      this.loadPlaces().then(() => this.refresh());
      return;
    }
    this.refresh();
  }

  async pickState(s: string) {
    this.filters['state'] = s;
    this.filters['district'] = '';
    this.districts.set([]);
    this.setPlaces([], false);
    this.districts.set(await this.districtsOf(s));
    await this.loadPlaces();
    this.refresh();
  }

  async pickDistrict(d: string) {
    this.filters['district'] = d;
    this.setPlaces([], false);
    await this.loadPlaces();
    this.refresh();
  }

  /** what the census tick list shows: the state's districts, or the district's sub-districts */
  private async loadPlaces() {
    if (this.report() !== 'census') return;
    const s = this.filters['state'], d = this.filters['district'];
    if (this.filters['level'] === 'subdistrict') {
      if (!s || !d) { this.placeList.set([]); return; }
      try { this.placeList.set((await this.api.subdistricts(s, d)).rows.map(r => r.name).sort((a, b) => a.localeCompare(b))); } catch { this.placeList.set([]); }
    } else {
      this.placeList.set(s ? this.districts() : []);
    }
  }

  addPlace(p: string) {
    if (p && !this.picked().includes(p)) this.setPlaces([...this.picked(), p]);
  }

  togglePlace(p: string) {
    const now = this.picked();
    this.setPlaces(now.includes(p) ? now.filter(x => x !== p) : [...now, p]);
  }

  setPlaces(list: string[], refresh = true) {
    // ticking every place is the same as ticking none
    const all = list.length && list.length === this.placeList().length;
    this.picked.set(all ? [...list] : list);
    this.filters['places'] = all ? '' : list.join(',');
    if (refresh) this.refresh();
  }

  private query(): Query {
    const q: Query = {};
    for (const [k, v] of Object.entries(this.filters)) if (v !== '' && v !== null && v !== undefined) q[k] = String(v);
    return q;
  }

  async refresh() {
    this.error.set(''); this.msg.set('');
    // only the newest request may update the preview: quick clicks can answer out of order
    const n = ++this.seq;
    try { const r = await this.api.preview(this.report(), this.query()); if (n === this.seq) this.pv.set(r); }
    catch (e) { if (n === this.seq) { this.pv.set(null); this.error.set(errorText(e)); } }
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

  async apply(p: Preset) {
    this.report.set(p.report);
    this.fields.set(FIELDS[p.report]);
    this.fillStates();
    this.reset(false);
    const saved = { ...p.filters } as Record<string, string>;
    Object.assign(this.filters, saved);
    this.format = p.format;
    // fill the dependent lists so the saved district and places show as chosen
    this.districts.set(await this.districtsOf(saved['state'] ?? ''));
    await this.loadPlaces();
    this.picked.set(saved['places'] ? saved['places'].split(',').map(x => x.trim()).filter(Boolean) : []);
    this.refresh();
  }

  async removePreset(p: Preset) {
    try { await this.api.deletePreset(p.id); this.loadPresets(); } catch (e) { this.error.set(errorText(e)); }
  }
}
