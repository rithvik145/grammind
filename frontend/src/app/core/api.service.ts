import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  Answer, InterestRow, Listing, Match, Note, Preset, RegionResponse, Scheme,
} from './models';

export type Query = Record<string, string | number | boolean | null | undefined>;

function params(q?: Query): HttpParams {
  let p = new HttpParams();
  for (const [k, v] of Object.entries(q ?? {})) if (v !== null && v !== undefined && v !== '') p = p.set(k, String(v));
  return p;
}

export function errorText(e: unknown): string {
  const err = e as { status?: number; error?: { message?: string } };
  if (err?.status === 0) return 'Cannot reach the server. Check your connection - saved data is shown where available.';
  if (!err?.error?.message && [500, 502, 503, 504].includes(err?.status ?? 0))
    return 'The GRAMMIND server is not answering. Check that the backend is running, then reload.';
  return err?.error?.message ?? 'Something went wrong. Please try again.';
}

@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);

  /** shortlisted ids, shared by every page so the star stays in step */
  readonly savedListings = signal<Set<string>>(new Set());
  readonly savedSchemes = signal<Set<string>>(new Set());

  // ---- catalogue ----
  schemeOptions() { return firstValueFrom(this.http.get<{ sectors: string[]; categories: string[]; kinds: string[] }>('/api/schemes/options')); }
  schemes(q: Query) { return firstValueFrom(this.http.get<Scheme[]>('/api/schemes', { params: params(q) })); }
  match(body: unknown) {
    return firstValueFrom(this.http.post<{ matches: Match[]; region: Record<string, unknown>; disclaimer: string }>('/api/schemes/match', body));
  }
  suggestScheme(body: unknown) { return firstValueFrom(this.http.post<{ id: string }>('/api/schemes/suggest', body)); }

  // ---- regions ----
  states() { return firstValueFrom(this.http.get<RegionResponse>('/api/regions/states')); }
  districts(state: string) { return firstValueFrom(this.http.get<RegionResponse>('/api/regions/districts', { params: params({ state }) })); }
  subdistricts(state: string, district: string) {
    return firstValueFrom(this.http.get<RegionResponse>('/api/regions/subdistricts', { params: params({ state, district }) }));
  }

  // ---- marketplace ----
  listings(q: Query) { return firstValueFrom(this.http.get<Listing[]>('/api/market/listings', { params: params(q) })); }
  addInterest(body: { listingId: string; supporter: string; amount: number; preference: string }) {
    return firstValueFrom(this.http.post('/api/interests', body));
  }
  made() { return firstValueFrom(this.http.get<InterestRow[]>('/api/interests/made')); }
  received() { return firstValueFrom(this.http.get<InterestRow[]>('/api/interests/received')); }
  setStatus(id: number, status: string, note: string) {
    return firstValueFrom(this.http.put('/api/interests/' + id + '/status', { status, note }));
  }
  notifications() { return firstValueFrom(this.http.get<{ unread: number; items: Note[] }>('/api/notifications')); }
  markRead() { return firstValueFrom(this.http.post('/api/notifications/read', {})); }

  // ---- shortlist and compare ----
  async loadShortlist() {
    const r = await firstValueFrom(this.http.get<{ listingIds: string[]; schemeIds: string[]; listings: Listing[]; schemes: Scheme[] }>('/api/shortlist'));
    this.savedListings.set(new Set(r.listingIds));
    this.savedSchemes.set(new Set(r.schemeIds));
    return r;
  }
  async toggleSaved(type: 'listing' | 'scheme', id: string) {
    const set = type === 'listing' ? this.savedListings : this.savedSchemes;
    const has = set().has(id);
    if (has) await firstValueFrom(this.http.delete(`/api/shortlist/${type}/${encodeURIComponent(id)}`));
    else await firstValueFrom(this.http.put(`/api/shortlist/${type}/${encodeURIComponent(id)}`, {}));
    const next = new Set(set());
    if (has) next.delete(id); else next.add(id);
    set.set(next);
  }
  compare(listingIds: string[], schemeIds: string[]) {
    return firstValueFrom(this.http.post<{
      listings: { listing: Listing; location: Record<string, unknown> }[]; schemes: Scheme[];
    }>('/api/compare', { listingIds, schemeIds }));
  }

  // ---- assistant ----
  ask(question: string, state?: string, district?: string, history?: { role: string; text: string }[], context?: string) {
    return firstValueFrom(this.http.post<Answer>('/api/chat/ask', { question, state, district, history, context }));
  }
  askPerson(question: string, context: string) { return firstValueFrom(this.http.post('/api/chat/questions', { question, context })); }
  myQuestions() {
    return firstValueFrom(this.http.get<{ id: number; question: string; answer?: string; status: string }[]>('/api/chat/mine'));
  }

  // ---- reports ----
  preview(report: string, filters: Query) {
    return firstValueFrom(this.http.get<{ title: string; subtitle: string; columns: string[]; total: number; rows: unknown[][] }>(
      `/api/export/${report}/preview`, { params: params(filters) }));
  }
  async download(report: string, format: string, filters: Query) {
    const res = await firstValueFrom(this.http.get(`/api/export/${report}.${format}`, { params: params(filters), responseType: 'blob', observe: 'response' }));
    const blob = res.body as Blob;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `grammind-${report}.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return Number(res.headers.get('X-Row-Count') ?? 0);
  }
  presets() { return firstValueFrom(this.http.get<Preset[]>('/api/presets')); }
  savePreset(body: { name: string; report: string; format: string; filters: Query }) { return firstValueFrom(this.http.post('/api/presets', body)); }
  deletePreset(id: number) { return firstValueFrom(this.http.delete('/api/presets/' + id)); }
}
