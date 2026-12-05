import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, of, tap, throwError } from 'rxjs';
import { Net } from './net.service';

/** Same browser id the classic page uses, so both views see the same user. */
export function clientId(): string {
  try {
    let id = localStorage.getItem('gm_client_id');
    if (!id) {
      id = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2))
        .replace(/[^A-Za-z0-9_-]/g, '');
      localStorage.setItem('gm_client_id', id);
    }
    return id;
  } catch { return 'anonymous-' + Math.random().toString(36).slice(2, 12); }
}

export const clientIdInterceptor: HttpInterceptorFn = (req, next) =>
  req.url.startsWith('/api/') ? next(req.clone({ setHeaders: { 'X-Client-Id': clientId() } })) : next(req);

/**
 * Sends "/api/..." to the backend named in config.js (GitHub Pages build); same site when empty.
 * Runs last, so the other interceptors can keep matching on "/api/" paths.
 */
export const apiBaseInterceptor: HttpInterceptorFn = (req, next) => {
  const base = (window as unknown as { GM_API_BASE?: string }).GM_API_BASE;
  return base && req.url.startsWith('/api/') ? next(req.clone({ url: base + req.url })) : next(req);
};

// endpoints that understand ?lite=true and may be cached for offline use
const LITE = /^\/api\/(schemes|regions|market\/listings|shortlist)(\/|\?|$)/;
const CACHEABLE = /^\/api\/(schemes|regions|market\/listings|shortlist|census)(\/|\?|$)/;

export const liteInterceptor: HttpInterceptorFn = (req, next) => {
  const net = inject(Net);
  const path = req.url.split('?')[0];
  const wants = (req.method === 'GET' && LITE.test(path)) || (req.method === 'POST' && path === '/api/schemes/match');
  if (net.lite() && wants && !req.params.has('lite') && !/\/options$/.test(path))
    return next(req.clone({ params: req.params.set('lite', 'true') }));
  return next(req);
};

/** Saves recent GET answers and serves the saved copy when the server cannot be reached. */
export const cacheInterceptor: HttpInterceptorFn = (req, next) => {
  const net = inject(Net);
  const path = req.url.split('?')[0];
  if (req.method !== 'GET' || !CACHEABLE.test(path)) return next(req);
  const key = 'gmc:' + req.urlWithParams;
  return next(req).pipe(
    tap(e => {
      if (e instanceof HttpResponse && e.ok) {
        net.clearStale();
        save(key, e.body);
      }
    }),
    catchError(err => {
      if (err.status === 0) {
        const hit = read(key);
        if (hit) {
          net.markStale(hit.ts);
          return of(new HttpResponse({ body: hit.data, status: 200, url: req.url }));
        }
      }
      return throwError(() => err);
    }),
  );
};

function save(key: string, data: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    prune();
    try { localStorage.setItem(key, JSON.stringify({ ts: Date.now(), data })); } catch { /* still full: skip caching */ }
  }
}

function read(key: string): { ts: number; data: unknown } | null {
  try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : null; } catch { return null; }
}

/** Drops the oldest saved answers so the newest fit in browser storage. */
function prune() {
  try {
    const items: { k: string; ts: number }[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('gmc:')) items.push({ k, ts: read(k)?.ts ?? 0 });
    }
    items.sort((a, b) => a.ts - b.ts).slice(0, Math.max(3, Math.ceil(items.length / 2))).forEach(i => localStorage.removeItem(i.k));
  } catch { /* ignore */ }
}
