import { Injectable, signal } from '@angular/core';

/**
 * Connection state for slow rural networks:
 *  - online:   browser connectivity
 *  - lite:     low-bandwidth mode (smaller payloads, no charts or map). Starts on when the browser reports
 *              data-saver or a 2G-class connection (browsers often report "3g" on good links), and the user can switch it any time.
 *  - staleAt:  set when a screen was filled from the saved copy because the server could not be reached.
 */
@Injectable({ providedIn: 'root' })
export class Net {
  readonly online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  readonly lite = signal(this.initialLite());
  readonly staleAt = signal<number | null>(null);

  constructor() {
    window.addEventListener('online', () => this.online.set(true));
    window.addEventListener('offline', () => this.online.set(false));
  }

  /** The user's own choice is remembered. An automatic guess from the connection is never saved. */
  setLite(on: boolean) {
    this.lite.set(on);
    try { localStorage.setItem('gm_lite_choice', on ? '1' : '0'); } catch { /* storage full or blocked */ }
  }

  private initialLite(): boolean {
    try {
      const saved = localStorage.getItem('gm_lite_choice');
      if (saved !== null) return saved === '1';
      const c = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
      return !!c && (!!c.saveData || /^(slow-2g|2g)$/.test(c.effectiveType ?? ''));
    } catch { return false; }
  }

  markStale(ts: number) { this.staleAt.set(ts); }
  clearStale() { this.staleAt.set(null); }
}
