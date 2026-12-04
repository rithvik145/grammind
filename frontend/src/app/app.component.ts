import { AfterViewInit, Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild, effect, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { DatePipe } from '@angular/common';
import { DomSanitizer } from '@angular/platform-browser';
import { filter } from 'rxjs';
import { Api } from './core/api.service';
import { Net } from './core/net.service';
import { Classic } from './core/classic.service';
import { Note } from './core/models';
import { SplashComponent } from './components/splash.component';
import { GigiComponent } from './components/gigi.component';

/**
 * GRAMMIND shell: one header for every page, the opening animation, the site-wide Gigi chat,
 * the notification bell, the low-data switch and the offline banner.
 * Home, Plan my business and Passport come from the original app, which stays loaded in the background
 * so switching to them is instant.
 */
@Component({
  selector: 'gm-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, DatePipe, SplashComponent, GigiComponent],
  template: `
    @if (splash()) { <gm-splash (done)="splashDone()" /> }
    <a class="skip" href="#main">Skip to content</a>

    <div class="chrome" #chrome>
      <header class="top">
        <a class="brand" routerLink="/home" aria-label="GRAMMIND home">
          <svg viewBox="14 24 247 120" fill="none" aria-hidden="true">
            <path d="M106.8 49.1A48 48 0 1 0 118 80H78" stroke="#0E7A52" stroke-width="15" stroke-linecap="round"/>
            <path d="M98 80V56" stroke="#8CCB4A" stroke-width="7" stroke-linecap="round"/>
            <path d="M98 68C86 66 80 58 82 50C92 52 98 59 98 68Z" fill="#8CCB4A"/><path d="M98 62C110 60 116 52 114 44C104 46 98 53 98 62Z" fill="#8CCB4A"/>
            <path d="M165 128V38L205 98L245 38V128" stroke="currentColor" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="165" cy="38" r="9" fill="#E9A216"/><circle cx="205" cy="98" r="9" fill="#E9A216"/><circle cx="245" cy="38" r="9" fill="#E9A216"/>
          </svg>
          <span>GRAM<b>MIND</b></span>
        </a>
        <button type="button" class="ghost burger" (click)="menu.set(!menu())" [attr.aria-expanded]="menu()" aria-controls="mainNav">&#9776; Menu</button>
        <nav id="mainNav" aria-label="Main" [class.open]="menu()">
          @for (l of links; track l.path) {
            <a [routerLink]="l.path" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: l.path === '/home' }" (click)="menu.set(false)">{{ l.label }}</a>
          }
          <!-- on phones these live in the menu instead of the header row -->
          <div class="menu-extra">
            <a routerLink="/account" routerLinkActive="on" (click)="menu.set(false)">Account</a>
            <a href="/admin.html">Team sign-in</a>
            <label class="switch"><input type="checkbox" [checked]="net.lite()" (change)="net.setLite(!net.lite())"> <span>Low data mode</span></label>
          </div>
        </nav>
        <div class="tools">
          <label class="switch wide-only" title="Smaller downloads, no charts or map - for slow connections">
            <input type="checkbox" [checked]="net.lite()" (change)="net.setLite(!net.lite())"> <span>Low data</span>
          </label>
          <div class="bellwrap">
            <button type="button" class="ghost bell" (click)="toggleBell($event)" [attr.aria-expanded]="open()" aria-label="Notifications">
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
              @if (unread() > 0) { <b class="badge">{{ unread() }}</b> }
            </button>
            @if (open()) {
              <div class="pop" role="dialog" aria-label="Notifications" (click)="$event.stopPropagation()">
                <h2>Notifications</h2>
                @for (n of notes(); track n.id) {
                  <a class="note" [class.unread]="!n.read" [routerLink]="'/' + (n.link === 'market' ? 'market' : n.link === 'schemes' ? 'schemes' : n.link === 'chat' ? 'home' : 'interests')" (click)="open.set(false)">
                    {{ n.message }}<small>{{ n.ts | date: 'd MMM, h:mm a' }}</small>
                  </a>
                } @empty { <p class="muted">Nothing yet. You will be told when an investor shows interest, when a stage changes, or when a listing is reviewed.</p> }
              </div>
            }
          </div>
          <a class="ghost wide-only" routerLink="/account" title="Recovery code and alerts">Account</a>
          <a class="ghost wide-only" href="/admin.html" title="Team sign-in">Team</a>
        </div>
      </header>
      @if (!net.online()) {
        <div class="banner warn" role="status">You are offline. Showing saved copies of recent schemes, regions and listings. Actions that save data need a connection.</div>
      } @else if (net.staleAt()) {
        <div class="banner warn" role="status">The server could not be reached. Showing data saved on {{ net.staleAt() | date: 'd MMM, h:mm a' }}.</div>
      }
      @if (net.lite() && !classic.visible()) { <div class="banner lite" role="status">Low data mode is on: lists are shorter and charts are hidden.</div> }
    </div>

    <!-- original app pages (Home, Plan my business, Passport), loaded once and kept alive -->
    <iframe #frame class="classic-frame" [class.show]="classic.visible()" [src]="frameSrc" title="GRAMMIND" [attr.aria-hidden]="!classic.visible()"
            [attr.tabindex]="classic.visible() ? 0 : -1"></iframe>

    <main id="main" [hidden]="classic.visible()"><router-outlet /></main>
    @if (!classic.visible()) { <footer class="foot">Scheme details are indicative - confirm on the official page. Population: Census of India 2011.</footer> }

    <gm-gigi />
  `,
})
export class AppComponent implements OnInit, AfterViewInit, OnDestroy {
  readonly net = inject(Net);
  readonly classic = inject(Classic);
  private api = inject(Api);
  private router = inject(Router);
  readonly frameSrc = inject(DomSanitizer).bypassSecurityTrustResourceUrl(this.classic.src);

  @ViewChild('frame') frame!: ElementRef<HTMLIFrameElement>;
  @ViewChild('chrome') chrome!: ElementRef<HTMLElement>;

  readonly splash = signal(true);
  readonly menu = signal(false);
  readonly unread = signal(0);
  readonly notes = signal<Note[]>([]);
  readonly open = signal(false);
  private timer?: ReturnType<typeof setInterval>;
  private resize?: ResizeObserver;

  readonly links = [
    { path: '/home', label: 'Home' },
    { path: '/plan', label: 'Plan my business' },
    { path: '/passport', label: 'Passport' },
    { path: '/market', label: 'Marketplace' },
    { path: '/schemes', label: 'Schemes' },
    { path: '/regions', label: 'Regions' },
    { path: '/interests', label: 'Interests' },
    { path: '/shortlist', label: 'Shortlist' },
    { path: '/reports', label: 'Reports' },
  ];

  /** lets the shared page effects (background animation) stop in low data mode */
  private liteFlag = effect(() => document.documentElement.classList.toggle('gm-lite', this.net.lite()));

  ngOnInit() {
    this.poll();
    this.timer = setInterval(() => this.poll(), 30000);
    this.api.loadShortlist().catch(() => undefined);
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => { this.menu.set(false); window.scrollTo(0, 0); });
  }

  ngAfterViewInit() {
    this.classic.attach(this.frame.nativeElement);
    // the classic pages sit right under the header, whatever its height
    this.resize = new ResizeObserver(() => document.documentElement.style.setProperty('--chrome', this.chrome.nativeElement.offsetHeight + 'px'));
    this.resize.observe(this.chrome.nativeElement);
  }

  ngOnDestroy() { if (this.timer) clearInterval(this.timer); this.resize?.disconnect(); }

  /** After the opening animation, first-time visitors choose "I have a business" or "I am an investor". */
  splashDone() {
    this.splash.set(false);
    let seen = true;
    try { seen = !!localStorage.getItem('gm_role_seen'); localStorage.setItem('gm_role_seen', '1'); } catch { /* ignore */ }
    if (seen || !this.router.url.startsWith('/home')) return;
    const ask = () => this.classic.post({ type: 'gm-role' });
    if (this.classic.ready()) ask();
    else { const t = setInterval(() => { if (this.classic.ready()) { clearInterval(t); ask(); } }, 200); setTimeout(() => clearInterval(t), 10000); }
  }

  private async poll() {
    if (!this.net.online()) return;
    try {
      const r = await this.api.notifications();
      this.unread.set(r.unread);
      this.notes.set(r.items);
    } catch { /* bell stays as is */ }
  }

  async toggleBell(e: Event) {
    e.stopPropagation();
    const now = !this.open();
    this.open.set(now);
    if (now && this.unread() > 0) {
      try { await this.api.markRead(); this.unread.set(0); } catch { /* ignore */ }
    }
  }

  @HostListener('document:click') closeBell() { this.open.set(false); }
  @HostListener('document:keydown.escape') esc() { this.open.set(false); this.menu.set(false); }
}
