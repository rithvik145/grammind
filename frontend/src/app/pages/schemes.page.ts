import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api, errorText } from '../core/api.service';
import { Match, Scheme } from '../core/models';
import { InrPipe, IndianPipe } from '../core/pipes';
import { IconComponent } from '../components/icon.component';

@Component({
  standalone: true,
  imports: [FormsModule, InrPipe, IndianPipe, IconComponent],
  template: `
    <h1>Scheme &amp; subsidy matcher</h1>
    <p class="sub">Tell us about the enterprise. We check each scheme's published rules and show why it fits or does not.</p>

    <form class="card panel" (ngSubmit)="runMatch()">
      <div class="row">
        <label class="f"><span>Sector</span>
          <select name="sector" [(ngModel)]="f.sector"><option value="">Not sure</option>@for (s of sectors(); track s) { <option [value]="s">{{ s }}</option> }</select></label>
        <label class="f grow"><span>Describe the business (optional)</span>
          <input name="bt" [(ngModel)]="f.businessText" placeholder="e.g. milk processing unit, handloom weaving"></label>
        <label class="f"><span>State</span>
          <select name="state" [(ngModel)]="f.state" (ngModelChange)="stateChanged()"><option value="">Any</option>@for (s of states(); track s) { <option [value]="s">{{ s }}</option> }</select></label>
        <label class="f"><span>District</span>
          <select name="district" [(ngModel)]="f.district" (ngModelChange)="districtChanged()" [disabled]="!districts().length"><option value="">Any</option>@for (d of districts(); track d) { <option [value]="d">{{ d }}</option> }</select></label>
        <label class="f"><span>Sub-district</span>
          <select name="sub" [(ngModel)]="f.subdistrict" [disabled]="!subs().length"><option value="">Any</option>@for (d of subs(); track d) { <option [value]="d">{{ d }}</option> }</select></label>
      </div>
      <div class="row" style="margin-top:10px">
        <label class="f"><span>Yearly turnover (Rs)</span><input name="tv" type="number" min="0" step="10000" [(ngModel)]="f.turnover"></label>
        <label class="f"><span>Funding needed (Rs)</span><input name="fn" type="number" min="0" step="10000" [(ngModel)]="f.fundingNeeded"></label>
        <fieldset class="grow" style="border:0;padding:0;margin:0">
          <legend style="font-weight:600;font-size:14px">Category (tick all that apply)</legend>
          <div class="row tight">
            @for (c of categories(); track c) {
              <label class="row tight" style="align-items:center;font-size:14px;margin-right:8px"><input type="checkbox" [checked]="cats.has(c)" (change)="toggleCat(c)"> {{ c }}</label>
            }
          </div>
        </fieldset>
        <button class="go" type="submit" [disabled]="busy()">Find schemes</button>
      </div>
    </form>

    @if (error()) { <p class="err" role="alert">{{ error() }}</p> }

    @if (result()) {
      @if (region()) {
        <div class="card panel">
          <h2>{{ region()!['district'] }}, {{ region()!['state'] }}</h2>
          <p>Population {{ $any(region()!['districtPopulation']) | indian }} (Census 2011), {{ region()!['subdistricts'] }} sub-districts@if (region()!['subdistrictPopulation']) { ; {{ region()!['subdistrict'] }} has {{ $any(region()!['subdistrictPopulation']) | indian }} people }.
            GRAMMIND opportunity score: <b>{{ region()!['opportunityScore'] }}/100</b>.</p>
        </div>
      }
      <h2>{{ result()!.length }} {{ result()!.length === 1 ? 'scheme' : 'schemes' }} for you</h2>
      <div class="grid">
        @for (m of result(); track m.scheme.id) {
          <article class="card">
            <div class="card-head">
              <h3>{{ m.scheme.name }}</h3>
              <button type="button" class="star" [class.on]="api.savedSchemes().has(m.scheme.id)" (click)="save(m.scheme)"
                      [attr.aria-pressed]="api.savedSchemes().has(m.scheme.id)" [attr.aria-label]="'Save to shortlist: ' + m.scheme.name"><gm-icon name="star" [filled]="api.savedSchemes().has(m.scheme.id)" /></button>
            </div>
            <span class="tag" [class.good]="m.fit === 'ELIGIBLE'" [class.mid]="m.fit === 'POSSIBLE'">{{ m.fit === 'ELIGIBLE' ? 'Likely eligible' : 'Possible - check limits' }}</span>
            <span class="tag">{{ m.scheme.kind.toLowerCase() }}</span>
            <p style="margin-top:6px"><b>{{ m.scheme.benefit }}</b></p>
            @if (m.scheme.summary) { <p class="muted">{{ m.scheme.summary }}</p> }
            <ul class="checks">@for (c of m.checks; track c.name) { <li [class.no]="!c.ok"><b>{{ c.name }}:</b> {{ c.text }}</li> }</ul>
            <div class="row tight" style="margin-top:8px">
              <label class="row tight" style="align-items:center;font-size:14px"><input type="checkbox" [checked]="picked().includes(m.scheme.id)" (change)="pick(m.scheme.id)"
                  [disabled]="!picked().includes(m.scheme.id) && picked().length >= 4"> Compare</label>
              <span class="grow"></span>
              @if (m.scheme.url) { <a class="ghost" [href]="m.scheme.url" target="_blank" rel="noopener noreferrer">Official page</a> }
            </div>
          </article>
        } @empty { <p class="muted">No scheme matches those details. Try removing the funding or category filter.</p> }
      </div>
      <p class="muted">{{ disclaimer() }}</p>
    }

    @if (picked().length) {
      <div class="card panel row" role="region" aria-label="Comparison basket">
        <span class="grow"><b>{{ picked().length }}</b> selected for comparison (max 4)</span>
        <button class="ghost" type="button" (click)="picked.set([])">Clear</button>
        <button class="go" type="button" [disabled]="picked().length < 2" (click)="compare()">Compare rules side by side</button>
      </div>
    }

    <h2 style="margin-top:24px">All schemes</h2>
    <div class="row panel">
      <label class="f grow"><span>Search</span><input name="sq" [(ngModel)]="sq" (ngModelChange)="browseSoon()" placeholder="Name or keyword"></label>
      <label class="f"><span>Type</span><select name="sk" [(ngModel)]="sk" (ngModelChange)="browse()">
        <option value="">All</option><option value="SUBSIDY">Subsidy</option><option value="CREDIT">Bank credit</option><option value="GUARANTEE">Guarantee</option><option value="SUBVENTION">Interest subvention</option></select></label>
    </div>
    <div class="tablewrap"><table>
      <thead><tr><th>Scheme</th><th>Type</th><th>Benefit</th><th class="n">Max funding</th><th>States</th><th></th></tr></thead>
      <tbody>
        @for (s of all(); track s.id) {
          <tr><td>{{ s.name }}</td><td>{{ s.kind.toLowerCase() }}</td><td>{{ s.benefit }}</td>
            <td class="n">{{ s.maxFunding ? (s.maxFunding | inr) : '-' }}</td><td>{{ s.states.join(', ') }}</td>
            <td><button type="button" class="star" [class.on]="api.savedSchemes().has(s.id)" (click)="save(s)"
                    [attr.aria-pressed]="api.savedSchemes().has(s.id)" [attr.aria-label]="'Save to shortlist: ' + s.name"><gm-icon name="star" [filled]="api.savedSchemes().has(s.id)" /></button></td></tr>
        }
      </tbody></table></div>

    <details class="card" style="margin-top:20px">
      <summary>Know a scheme that is missing? Suggest it</summary>
      <form (ngSubmit)="suggest()" style="margin-top:10px">
        <div class="row">
          <label class="f grow"><span>Scheme name</span><input name="n" required minlength="3" [(ngModel)]="sg.name"></label>
          <label class="f"><span>Type</span><select name="k" [(ngModel)]="sg.kind"><option value="SUBSIDY">Subsidy</option><option value="CREDIT">Bank credit</option><option value="GUARANTEE">Guarantee</option><option value="SUBVENTION">Interest subvention</option></select></label>
          <label class="f grow"><span>Official link</span><input name="u" type="url" placeholder="https://" [(ngModel)]="sg.url"></label>
        </div>
        <label class="f" style="margin-top:8px"><span>What does it give, and who can apply?</span><textarea name="s" required minlength="10" rows="3" [(ngModel)]="sg.summary"></textarea></label>
        <div class="row" style="margin-top:8px"><button class="go" type="submit">Send for review</button>
          @if (sgMsg()) { <span class="ok" role="status">{{ sgMsg() }}</span> }</div>
      </form>
    </details>
  `,
})
export class SchemesPage implements OnInit {
  readonly api = inject(Api);
  private router = inject(Router);

  readonly sectors = signal<string[]>([]);
  readonly categories = signal<string[]>([]);
  readonly states = signal<string[]>([]);
  readonly districts = signal<string[]>([]);
  readonly subs = signal<string[]>([]);
  readonly result = signal<Match[] | null>(null);
  readonly region = signal<Record<string, unknown> | null>(null);
  readonly disclaimer = signal('');
  readonly all = signal<Scheme[]>([]);
  readonly picked = signal<string[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly sgMsg = signal('');

  f = { sector: '', businessText: '', state: '', district: '', subdistrict: '', turnover: null as number | null, fundingNeeded: null as number | null };
  cats = new Set<string>();
  sq = ''; sk = '';
  sg = { name: '', kind: 'SUBSIDY', url: '', summary: '' };

  async ngOnInit() {
    this.browse();
    try {
      const o = await this.api.schemeOptions();
      this.sectors.set(o.sectors);
      this.categories.set(o.categories);
      this.states.set((await this.api.states()).rows.map(r => r.name));
    } catch { /* form still works without the lists */ }
  }

  toggleCat(c: string) { this.cats.has(c) ? this.cats.delete(c) : this.cats.add(c); }

  async stateChanged() {
    this.f.district = ''; this.f.subdistrict = ''; this.districts.set([]); this.subs.set([]);
    if (!this.f.state) return;
    try { this.districts.set((await this.api.districts(this.f.state)).rows.map(r => r.name)); } catch { /* ignore */ }
  }
  async districtChanged() {
    this.f.subdistrict = ''; this.subs.set([]);
    if (!this.f.district) return;
    try { this.subs.set((await this.api.subdistricts(this.f.state, this.f.district)).rows.map(r => r.name)); } catch { /* ignore */ }
  }

  async runMatch() {
    this.busy.set(true); this.error.set('');
    try {
      const r = await this.api.match({
        sector: this.f.sector || null, businessText: this.f.businessText || null, state: this.f.state || null,
        district: this.f.district || null, subdistrict: this.f.subdistrict || null,
        turnover: this.f.turnover, fundingNeeded: this.f.fundingNeeded, categories: [...this.cats], includeAll: false,
      });
      this.result.set(r.matches);
      this.region.set(r.region && Object.keys(r.region).length ? r.region : null);
      this.disclaimer.set(r.disclaimer);
    } catch (e) { this.error.set(errorText(e)); } finally { this.busy.set(false); }
  }

  private browseSeq = 0;
  private browseTimer?: ReturnType<typeof setTimeout>;

  /** typing waits for a short pause, so one request goes out per search, not one per letter */
  browseSoon() { clearTimeout(this.browseTimer); this.browseTimer = setTimeout(() => this.browse(), 250); }

  async browse() {
    const seq = ++this.browseSeq;
    try {
      const rows = await this.api.schemes({ q: this.sq, kind: this.sk });
      if (seq === this.browseSeq) this.all.set(rows); // a slower, older answer must not replace a newer one
    } catch (e) { if (seq === this.browseSeq) this.error.set(errorText(e)); }
  }

  async save(s: Scheme) { try { await this.api.toggleSaved('scheme', s.id); } catch (e) { this.error.set(errorText(e)); } }
  pick(id: string) {
    const p = this.picked();
    this.picked.set(p.includes(id) ? p.filter(x => x !== id) : p.length < 4 ? [...p, id] : p);
  }
  compare() { this.router.navigate(['/compare'], { queryParams: { s: this.picked().join(',') } }); }

  async suggest() {
    this.sgMsg.set(''); this.error.set('');
    try {
      await this.api.suggestScheme({ name: this.sg.name, kind: this.sg.kind, summary: this.sg.summary, url: this.sg.url || null });
      this.sgMsg.set('Thank you. A moderator will review it before it appears.');
      this.sg = { name: '', kind: 'SUBSIDY', url: '', summary: '' };
    } catch (e) { this.error.set(errorText(e)); }
  }
}
