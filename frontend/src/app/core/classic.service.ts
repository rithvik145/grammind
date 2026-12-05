import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

/** The original GRAMMIND pages, loaded once in the background and shown inside the site. */
export const CLASSIC_ROUTES: Record<string, string> = {
  home: '/home',
  advisory: '/plan',
  passport: '/passport',
  startbiz: '/start/business',
  startinv: '/start/investor',
};

/** Local answer from the classic page's Gigi rules (EMI, DSCR, Hinglish, the user's own business numbers...). */
export interface LocalAnswer { t?: string; a?: [string, string][]; human?: boolean; go?: string; }
interface GigiBrain {
  think(text: string): LocalAnswer | null;
  context(): { business: string | null; state: string | null; district: string | null; name: string };
  help: string;
}

@Injectable({ providedIn: 'root' })
export class Classic {
  private router = inject(Router);
  private frame?: HTMLIFrameElement;
  private wanted: string | null = null;

  readonly ready = signal(false);
  readonly visible = signal(false);
  readonly src = 'classic/index.html?embed=1'; // relative: the site may live in a sub-folder (GitHub Pages)

  constructor() {
    window.addEventListener('message', e => {
      if (e.origin !== location.origin || !this.frame || e.source !== this.frame.contentWindow) return;
      const d = e.data as { type?: string; page?: string; route?: string };
      if (d.type === 'gm-ready') {
        this.ready.set(true);
        if (this.wanted) this.post({ type: 'gm-go', page: this.wanted });
      } else if (d.type === 'gm-page' && d.page) {
        const route = CLASSIC_ROUTES[d.page];
        if (route && this.router.url.split('?')[0] !== route) this.router.navigateByUrl(route);
      } else if (d.type === 'gm-nav' && d.route) {
        this.router.navigateByUrl(d.route);
      }
    });
  }

  attach(frame: HTMLIFrameElement) { this.frame = frame; }

  show(page: string) {
    this.wanted = page;
    this.visible.set(true);
    if (this.ready()) this.post({ type: 'gm-go', page });
  }

  hide() { this.visible.set(false); }

  post(msg: Record<string, unknown>) { this.frame?.contentWindow?.postMessage(msg, location.origin); }

  /** theme | text | profile | help - runs inside the classic pages */
  run(what: string) { this.post({ type: 'gm-do', what }); }

  brain(): GigiBrain | null {
    try {
      const w = this.frame?.contentWindow as (Window & { GM_GIGI?: GigiBrain }) | null | undefined;
      return w?.GM_GIGI ?? null;
    } catch { return null; }
  }
}
