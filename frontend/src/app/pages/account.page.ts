import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { errorText } from '../core/api.service';
import { clientId } from '../core/interceptors';

interface Alerts { sendingOn: boolean; channel?: string; phone?: string; }

@Component({
  standalone: true,
  imports: [FormsModule],
  template: `
    <h1>My account</h1>
    <p class="sub">No password needed. Your listing, offers and shortlist are tied to this browser unless you save a recovery code.</p>
    @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
    @if (msg()) { <p class="ok" role="status">{{ msg() }}</p> }

    <div class="grid">
      <section class="card">
        <h2>Get a recovery code</h2>
        <p>Write it down. With it you can get your data back on a new phone, or after clearing the browser.</p>
        @if (code()) {
          <p style="font:800 26px monospace;letter-spacing:2px;user-select:all">{{ code() }}</p>
          <p><b>Shown only once.</b> Anyone who has this code can open your account, so keep it private.</p>
        }
        <button type="button" class="go" (click)="makeCode()">{{ code() ? 'Make another code' : 'Make my code' }}</button>
        <p><small>A new code cancels the old one.</small></p>
      </section>

      <section class="card">
        <h2>I already have a code</h2>
        <form (ngSubmit)="restore()">
          <label class="f"><span>Recovery code</span><input name="code" [(ngModel)]="entered" maxlength="20" placeholder="XXXX-XXXX-XXXX" autocomplete="off" style="text-transform:uppercase"></label>
          <p><small>This browser will switch to that account. Make a code for the current one first if you want to come back to it.</small></p>
          <button type="submit" class="go" [disabled]="entered.trim().length < 12">Restore my data</button>
        </form>
      </section>

      <section class="card">
        <h2>WhatsApp / SMS alerts</h2>
        <p>Hear about new investor interest, stage changes, listing reviews and team replies.</p>
        @if (alerts(); as a) {
          @if (!a.sendingOn) { <p><b>Sending is not switched on yet.</b> The team has not connected a messaging provider, so you can save your choice but no messages will arrive.</p> }
          @if (a.phone) {
            <p>Saved: <b>{{ a.channel === 'sms' ? 'SMS' : 'WhatsApp' }}</b> to {{ a.phone }}</p>
            <button type="button" class="danger" (click)="stop()">Stop alerts and delete my number</button>
          }
        }
        <form (ngSubmit)="saveAlerts()">
          <div class="row">
            <label class="f"><span>Send by</span><select name="channel" [(ngModel)]="channel"><option value="whatsapp">WhatsApp</option><option value="sms">SMS</option></select></label>
            <label class="f grow"><span>Mobile number</span><input name="phone" [(ngModel)]="phone" type="tel" inputmode="numeric" maxlength="15" placeholder="10-digit number"></label>
          </div>
          <label style="display:flex;gap:8px;align-items:flex-start;margin:10px 0"><input type="checkbox" name="consent" [(ngModel)]="consent">
            <span>I agree to receive GRAMMIND alerts on this number. My number is passed to the messaging provider to deliver them. I can stop at any time.</span></label>
          <button type="submit" class="go" [disabled]="!consent || !phone.trim()">Save alerts</button>
        </form>
      </section>
    </div>
  `,
})
export class AccountPage implements OnInit {
  private http = inject(HttpClient);
  readonly code = signal('');
  readonly alerts = signal<Alerts | null>(null);
  readonly error = signal('');
  readonly msg = signal('');
  entered = '';
  channel = 'whatsapp';
  phone = '';
  consent = false;

  ngOnInit() { this.run(async () => this.alerts.set(await firstValueFrom(this.http.get<Alerts>('/api/account/alerts')))); }

  makeCode() {
    this.run(async () => this.code.set((await firstValueFrom(this.http.post<{ code: string }>('/api/account/recovery', {}))).code));
  }

  restore() {
    this.run(async () => {
      const r = await firstValueFrom(this.http.post<{ clientId: string }>('/api/account/restore', { code: this.entered }));
      if (r.clientId === clientId()) { this.msg.set('This browser is already using that account.'); return; }
      // forget what was saved here for the previous account, then reload so every page asks the server again
      const stale = ['gm_listing_v2', 'gm_interests_v2', 'gm_investor_v2', 'gm_gigi_v3'];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k?.startsWith('gmc:')) stale.push(k); }
      stale.forEach(k => localStorage.removeItem(k));
      localStorage.setItem('gm_client_id', r.clientId);
      location.assign('/interests');
    });
  }

  saveAlerts() {
    this.run(async () => {
      this.alerts.set(await firstValueFrom(this.http.put<Alerts>('/api/account/alerts', { channel: this.channel, phone: this.phone, consent: this.consent })));
      this.phone = ''; this.consent = false;
      this.msg.set('Alert choice saved.');
    });
  }

  stop() {
    this.run(async () => {
      this.alerts.set(await firstValueFrom(this.http.delete<Alerts>('/api/account/alerts')));
      this.msg.set('Alerts stopped and your number deleted.');
    });
  }

  private async run(job: () => Promise<unknown>) {
    this.error.set(''); this.msg.set('');
    try { await job(); } catch (e) { this.error.set(errorText(e)); }
  }
}
