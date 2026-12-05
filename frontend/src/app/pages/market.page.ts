import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, errorText } from '../core/api.service';
import { Listing } from '../core/models';
import { InrPipe } from '../core/pipes';
import { IconComponent } from '../components/icon.component';

@Component({
  standalone: true,
  imports: [FormsModule, InrPipe, RouterLink, IconComponent],
  template: `
    <h1>Marketplace</h1>
    <p class="sub">Approved village businesses looking for support. Save the ones you like, compare up to four, and offer your help.</p>

    <form class="card panel row" (ngSubmit)="load()">
      <label class="f grow"><span>Search</span><input name="q" [(ngModel)]="q" placeholder="Business, village or district"></label>
      <label class="f"><span>State</span>
        <select name="state" [(ngModel)]="state" (ngModelChange)="load()"><option value="">All</option>@for (s of states(); track s) { <option [value]="s">{{ s }}</option> }</select></label>
      <label class="f"><span>Sector</span>
        <select name="sector" [(ngModel)]="sector" (ngModelChange)="load()"><option value="">All</option>@for (s of sectors; track s) { <option [value]="s">{{ s }}</option> }</select></label>
      <label class="f"><span>Risk</span>
        <select name="risk" [(ngModel)]="risk" (ngModelChange)="load()"><option value="">Any</option><option>Low</option><option>Moderate</option><option>High</option></select></label>
      <label class="f"><span>Needs up to (Rs)</span><input name="max" type="number" min="0" step="10000" [(ngModel)]="maxFunding"></label>
      <label class="f"><span>Sort</span>
        <select name="sort" [(ngModel)]="sort" (ngModelChange)="load()">
          <option value="newest">Newest</option><option value="funding_asc">Needs least</option><option value="funding_desc">Needs most</option><option value="dscr">Best repayment (DSCR)</option></select></label>
      <button class="go" type="submit">Search</button>
    </form>

    @if (picked().length) {
      <div class="card panel row" role="region" aria-label="Comparison basket">
        <span class="grow"><b>{{ picked().length }}</b> selected for comparison (max 4)</span>
        <button class="ghost" type="button" (click)="picked.set([])">Clear</button>
        <button class="go" type="button" [disabled]="picked().length < 2" (click)="compare()">Compare side by side</button>
      </div>
    }

    @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
    @if (msg()) { <p class="ok" role="status">{{ msg() }}</p> }
    @if (loading()) { <p class="muted">Loading...</p> }

    <div class="grid">
      @for (l of listings(); track l.id) {
        <article class="card">
          <div class="card-head">
            <h3>{{ l.businessType }}</h3>
            <button type="button" class="star" [class.on]="api.savedListings().has(l.id)" (click)="save(l)"
                    [attr.aria-pressed]="api.savedListings().has(l.id)" [attr.aria-label]="(api.savedListings().has(l.id) ? 'Remove from shortlist: ' : 'Save to shortlist: ') + l.businessType">
              <gm-icon name="star" [filled]="api.savedListings().has(l.id)" /></button>
          </div>
          <p class="muted">{{ l.village }}{{ l.village ? ', ' : '' }}{{ l.district }}, {{ l.state }}</p>
          @if (l.mine) { <span class="tag mid">Yours - {{ l.status }}</span> }
          @if (l.verified) { <span class="tag good" title="A GRAMMIND moderator checked this business's Udyam registration. It is not a guarantee of the business or its figures."><gm-icon name="check" /> Udyam verified</span> }
          @if (l.demo) { <span class="tag">Sample</span> }
          @if (l.riskLevel) { <span class="tag" [class.good]="l.riskLevel === 'Low'" [class.mid]="l.riskLevel === 'Moderate'" [class.bad]="l.riskLevel === 'High'">{{ l.riskLevel }} risk</span> }
          @for (s of l.sectors.slice(0, 3); track s) { <span class="tag">{{ s }}</span> }
          <dl class="kv">
            <dt>Needs</dt><dd>{{ l.fundingRequired | inr }}</dd>
            @if (l.dscr) { <dt>DSCR</dt><dd>{{ l.dscr }}</dd> }
            @if (l.monthlySurplus) { <dt>Monthly surplus</dt><dd>{{ l.monthlySurplus | inr }}</dd> }
            <dt>Open interest</dt><dd>{{ l.interests }} {{ l.interests === 1 ? 'investor' : 'investors' }}</dd>
          </dl>
          <div class="row tight">
            <label class="row tight" style="align-items:center;font-size:14px">
              <input type="checkbox" [checked]="picked().includes(l.id)" (change)="pick(l.id)" [disabled]="!picked().includes(l.id) && picked().length >= 4">
              Compare</label>
            <span class="grow"></span>
            @if (!l.mine) { <button type="button" class="go" (click)="openInterest(l)">Offer support</button> }
          </div>

          @if (offer()?.id === l.id) {
            <form class="panel" style="margin:10px 0 0" (ngSubmit)="sendInterest(l)">
              <div class="row">
                <label class="f"><span>Your name</span><input name="n" required maxlength="80" [(ngModel)]="supporter"></label>
                <label class="f"><span>Amount (Rs)</span><input name="a" type="number" required min="1" step="1000" [(ngModel)]="amount"></label>
                <label class="f"><span>How</span>
                  <select name="p" [(ngModel)]="preference"><option>Loan</option><option>Equity</option><option>Grant</option><option>Discuss Terms</option></select></label>
              </div>
              <div class="row" style="margin-top:8px"><button class="go" type="submit" [disabled]="sending()">Send interest</button>
                <button class="ghost" type="button" (click)="offer.set(null)">Cancel</button></div>
            </form>
          }
        </article>
      } @empty {
        @if (!loading()) { <p class="muted">No listings match. Try clearing a filter, or <a routerLink="/plan">list your own business</a>.</p> }
      }
    </div>
  `,
})
export class MarketPage implements OnInit {
  readonly api = inject(Api);
  private router = inject(Router);

  q = ''; state = ''; sector = ''; risk = ''; sort = 'newest'; maxFunding: number | null = null;
  readonly sectors = ['agri', 'dairy', 'poultry', 'food', 'manufacturing', 'service', 'trade', 'handicraft', 'textile'];
  readonly states = signal<string[]>([]);
  readonly listings = signal<Listing[]>([]);
  readonly picked = signal<string[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly msg = signal('');
  readonly offer = signal<Listing | null>(null);
  readonly sending = signal(false);
  supporter = (() => { try { return localStorage.getItem('gm_supporter_name') ?? ''; } catch { return ''; } })();
  amount: number | null = null;
  preference = 'Loan';

  async ngOnInit() {
    this.load();
    try { this.states.set((await this.api.states()).rows.map(r => r.name)); } catch { /* filter list stays empty */ }
  }

  private loadSeq = 0;

  async load() {
    const seq = ++this.loadSeq;
    this.loading.set(true);
    this.error.set('');
    try {
      const rows = await this.api.listings({
        q: this.q, state: this.state, sector: this.sector, risk: this.risk, sort: this.sort, maxFunding: this.maxFunding, limit: 60,
      });
      if (seq === this.loadSeq) this.listings.set(rows); // filters changed again while this was loading
    } catch (e) { if (seq === this.loadSeq) this.error.set(errorText(e)); } finally { if (seq === this.loadSeq) this.loading.set(false); }
  }

  pick(id: string) {
    const p = this.picked();
    this.picked.set(p.includes(id) ? p.filter(x => x !== id) : p.length < 4 ? [...p, id] : p);
  }
  compare() { this.router.navigate(['/compare'], { queryParams: { l: this.picked().join(',') } }); }

  async save(l: Listing) {
    try { await this.api.toggleSaved('listing', l.id); } catch (e) { this.error.set(errorText(e)); }
  }

  openInterest(l: Listing) { this.offer.set(l); this.msg.set(''); this.amount = Math.min(l.fundingRequired, 50000); }

  async sendInterest(l: Listing) {
    if (!this.amount || this.amount <= 0 || !this.supporter.trim()) return;
    this.sending.set(true);
    this.error.set('');
    try {
      await this.api.addInterest({ listingId: l.id, supporter: this.supporter.trim(), amount: this.amount, preference: this.preference });
      try { localStorage.setItem('gm_supporter_name', this.supporter.trim()); } catch { /* ignore */ }
      this.offer.set(null);
      this.msg.set('Interest sent for ' + l.businessType + '. Track its stage under Interests.');
      this.load();
    } catch (e) { this.error.set(errorText(e)); } finally { this.sending.set(false); }
  }
}
