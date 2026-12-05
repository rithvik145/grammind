import { ChangeDetectorRef, Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { Api } from '../core/api.service';
import { Classic, CLASSIC_ROUTES, LocalAnswer } from '../core/classic.service';
import { Net } from '../core/net.service';
import { Answer, Citation } from '../core/models';
import { IconComponent } from './icon.component';

type Who = 'me' | 'bot' | 'team' | 'sys';
interface Msg { who: Who; text: string; acts?: [string, string][]; cites?: Citation[]; ts: number; }
interface State { log: Msg[]; mode: 'ai' | 'team'; seen: Record<string, 1>; queue: { question: string; context: string }[]; synced?: boolean; }

const KEY = 'gm_gigi_v3';
const LANGS: [string, string, string][] = [
  ['en', 'en-IN', 'English'], ['hi', 'hi-IN', 'हिन्दी'], ['ta', 'ta-IN', 'தமிழ்'], ['te', 'te-IN', 'తెలుగు'], ['bn', 'bn-IN', 'বাংলা'],
  ['mr', 'mr-IN', 'मराठी'], ['gu', 'gu-IN', 'ગુજરાતી'], ['kn', 'kn-IN', 'ಕನ್ನಡ'], ['ml', 'ml-IN', 'മലയാളം'], ['pa', 'pa-Guru-IN', 'ਪੰਜਾਬੀ'], ['ur', 'ur-IN', 'اردو'],
];

/** The browser's own speech recognition (Chrome, Edge, Safari). Not available everywhere. */
interface Recognition {
  lang: string; interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void;
}
const SpeechRec = (window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition });
const Recogniser = SpeechRec.SpeechRecognition ?? SpeechRec.webkitSpeechRecognition;

function savedLang() { try { const v = localStorage.getItem('gm_lang'); return LANGS.some(l => l[0] === v) ? v! : 'en'; } catch { return 'en'; } }
const CALC = /\bemi\b|install?ment|repay|dscr|break.?even|surplus|\bsell\b.*\bspend\b|kisht/i;
const NAV: [RegExp, string, string][] = [
  [/schemes?|subsid(y|ies)|matcher/, '/schemes', 'the scheme matcher'],
  [/regions?|districts?|map|scorecard/, '/regions', 'Regions'],
  [/shortlist|saved|bookmark/, '/shortlist', 'your shortlist'],
  [/reports?|export|download|excel|pdf|csv/, '/reports', 'Reports'],
  [/interests?|offers?|my funding|tracker/, '/interests', 'the interest tracker'],
  [/market(place)?|invest|listings?/, '/market', 'the Marketplace'],
  [/compare/, '/shortlist', 'your shortlist to compare'],
  [/passport/, '/passport', 'your Business Passport'],
  [/advisory|plan|analy[sz]e/, '/plan', 'Plan my business'],
  [/home/, '/home', 'Home'],
];

function rs(n: number) { return 'Rs ' + Math.round(n).toLocaleString('en-IN'); }

/** Small fallback while the full rule set (inside the classic pages) is still loading. */
function fallback(text: string): LocalAnswer | null {
  const t = text.toLowerCase();
  if (/\b(talk|speak|connect)\b.*\b(person|human|team|someone|agent)\b|real person|customer care/.test(t)) return { human: true };
  if (/^(hi+|hello|hey|namaste|namaskar|vanakkam)\b/.test(t)) return { t: 'Namaste! I am Gigi. Ask me about loans, EMI, schemes, districts or how to use GRAMMIND.' };
  if (/\bemi\b/.test(t)) {
    const amt = t.match(/(\d[\d,]*(?:\.\d+)?)\s*(lakhs?|lacs?|l\b|crores?|cr\b|k\b|thousand)?/);
    if (!amt) return { t: '**EMI** is the fixed monthly payment for a loan. Try: **EMI for 2 lakh at 12% for 3 years**.' };
    let p = parseFloat(amt[1].replace(/,/g, ''));
    const u = (amt[2] || '').toLowerCase();
    if (/^l|lac|lakh/.test(u)) p *= 1e5; else if (/^cr/.test(u)) p *= 1e7; else if (u === 'k' || u === 'thousand') p *= 1e3;
    const rate = parseFloat((t.match(/(\d+(?:\.\d+)?)\s*%/) || [])[1] || '12');
    const yrs = parseFloat((t.match(/(\d+(?:\.\d+)?)\s*(years?|yrs?)/) || [])[1] || '3');
    const n = Math.round(yrs * 12), r = rate / 1200, e = r ? p * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1) : p / n;
    return { t: `For **${rs(p)}** at **${rate}%** for **${n} months**: EMI is about **${rs(e)}** a month (total ${rs(e * n)}).` };
  }
  return null;
}

@Component({
  selector: 'gm-gigi',
  standalone: true,
  imports: [FormsModule, IconComponent],
  template: `
    <button type="button" class="fab" (click)="toggle()" [attr.aria-expanded]="open()" aria-controls="gigiPanel" [attr.aria-label]="open() ? 'Close chat' : 'Chat with Gigi'">
      <svg viewBox="0 0 100 100" aria-hidden="true"><path d="M24 44L26 14L46 32Z" fill="#F6B24A"/><path d="M76 44L74 14L54 32Z" fill="#F6B24A"/>
        <ellipse cx="50" cy="56" rx="34" ry="30" fill="#F6B24A"/><ellipse cx="38" cy="54" rx="6" ry="8" fill="#1D2257"/><ellipse cx="62" cy="54" rx="6" ry="8" fill="#1D2257"/>
        <circle cx="40" cy="51" r="2.2" fill="#fff"/><circle cx="64" cy="51" r="2.2" fill="#fff"/><path d="M47 64h6l-3 3z" fill="#E0685F"/>
        <path d="M44 69q3 3 6 0q3 3 6 0" stroke="#1D2257" stroke-width="2" fill="none" stroke-linecap="round"/></svg>
      @if (unread() > 0 && !open()) { <b class="dot">{{ unread() }}</b> }
    </button>

    @if (open()) {
      <section id="gigiPanel" class="panel" role="dialog" aria-label="Chat with Gigi">
        <header>
          <div><b>Gigi</b><small>{{ st().mode === 'team' ? 'Waiting for the GRAMMIND team' : 'Instant answers, with sources' }}</small></div>
          <button type="button" class="x" (click)="clear()" title="Start a new chat" aria-label="Start a new chat">&#8635;</button>
          <button type="button" class="x" (click)="toggle()" aria-label="Close chat">&times;</button>
        </header>
        @if (st().mode === 'team') { <div class="mode">A person will reply here. Your messages go to the team until then. <button type="button" class="link" (click)="backToAi()">Ask Gigi instead</button></div> }
        <div class="log" #log aria-live="polite">
          @for (m of st().log; track m.ts + $index; let last = $last) {
            <div class="m" [class]="'m ' + m.who">
              @if (m.who === 'team') { <small>GRAMMIND team</small> }
              @for (p of parts(m.text); track $index) { @if (p.b) { <b>{{ p.t }}</b> } @else { {{ p.t }} } }
              @if (m.cites?.length) {
                <div class="cites">
                  @for (c of m.cites; track c.n) {
                    @if (c.url) { <a [href]="c.url" target="_blank" rel="noopener noreferrer" [title]="c.detail ?? ''">[{{ c.n }}] {{ c.title }}</a> }
                    @else { <button type="button" (click)="act(c.type === 'LISTING' ? 'route:/market' : 'route:/regions')" [title]="c.detail ?? ''">[{{ c.n }}] {{ c.title }}{{ c.type === 'CENSUS' ? ' (Census 2011)' : '' }}</button> }
                  }
                </div>
              }
              @if (last && m.acts?.length) {
                <div class="acts">@for (a of m.acts; track a[1]) { <button type="button" (click)="act(a[1])">{{ a[0] }}</button> }</div>
              }
            </div>
          }
          @if (busy()) { <div class="typing" aria-label="Gigi is looking it up"><i></i><i></i><i></i></div> }
        </div>
        @if (st().mode === 'ai') {
          <div class="chips">@for (c of chips(); track c) { <button type="button" (click)="say(c)">{{ c }}</button> }</div>
        }
        <div class="voice">
          <label for="gigiLang">Language</label>
          <select id="gigiLang" [value]="lang()" (change)="setLang($any($event.target).value)">
            @for (l of langs; track l[0]) { <option [value]="l[0]" [selected]="l[0] === lang()">{{ l[2] }}</option> }
          </select>
          <span role="status">{{ voiceNote() }}</span>
        </div>
        <form (ngSubmit)="submit()" autocomplete="off">
          <label for="gigiIn" class="sr">Your message</label>
          <input id="gigiIn" #inp name="q" [(ngModel)]="input" maxlength="500" [placeholder]="st().mode === 'team' ? 'Write to the team...' : 'Ask about loans, schemes, districts...'">
          @if (canListen) {
            <button type="button" class="mic" [class.live]="listening()" (click)="listen()" [attr.aria-pressed]="listening()"
                    [attr.aria-label]="listening() ? 'Stop listening' : 'Speak your message'" title="Speak instead of typing. Your browser may send the audio to its maker to turn it into text."><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>
          }
          <button type="submit" aria-label="Send" [disabled]="!input.trim()"><gm-icon name="send" /></button>
        </form>
      </section>
    }
  `,
  styles: [`
    :host{position:fixed;right:18px;bottom:18px;z-index:60}
    .fab{width:62px;height:62px;border-radius:50%;padding:6px;background:var(--surface);border:2px solid var(--line);box-shadow:0 6px 22px rgba(0,0,0,.22);position:relative;transition:transform .15s ease-out}
    .fab:hover{transform:scale(1.06)}
    .fab svg{width:100%;height:100%}
    .dot{position:absolute;top:-4px;right:-4px;background:var(--red);color:#fff;border-radius:99px;font-size:12px;padding:1px 7px}
    @media (prefers-reduced-motion:reduce){.fab{transition:none}.fab:hover{transform:none}}
    .panel{position:absolute;right:0;bottom:76px;width:min(390px,calc(100vw - 24px));height:min(600px,calc(100vh - 120px));display:flex;flex-direction:column;
      background:var(--surface);border:1.5px solid var(--line);border-radius:20px;box-shadow:0 14px 40px rgba(0,0,0,.25);overflow:hidden;animation:rise .22s ease-out}
    @keyframes rise{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:none}}
    header{display:flex;align-items:center;gap:6px;padding:10px 12px;background:var(--ink);color:var(--surface)}
    header div{flex:1;display:flex;flex-direction:column;line-height:1.2}
    header small{color:inherit;opacity:.8;font-size:12px}
    .x{background:transparent;border:0;color:inherit;font-size:20px;padding:2px 8px}
    .mode{font-size:13px;padding:6px 12px;background:color-mix(in srgb,var(--turmeric) 30%,var(--surface))}
    .link{background:none;border:0;padding:0;color:var(--blue);text-decoration:underline;font-weight:600;font-size:13px}
    .log{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px}
    .m{max-width:88%;padding:8px 12px;border-radius:14px;white-space:pre-wrap;font-size:14.5px;line-height:1.45;animation:rise .18s ease-out}
    .m.me{align-self:flex-end;background:var(--ink);color:var(--surface);border-bottom-right-radius:4px}
    .m.bot{align-self:flex-start;background:var(--bg);border-bottom-left-radius:4px}
    .m.team{align-self:flex-start;background:color-mix(in srgb,var(--green) 18%,var(--surface));border:1.5px solid var(--green)}
    .m.team small{display:block;font-weight:700}
    .m.sys{align-self:center;background:transparent;color:var(--muted);font-size:12.5px;text-align:center}
    .cites,.acts{display:flex;flex-wrap:wrap;gap:5px;margin-top:7px;white-space:normal}
    .cites a,.cites button{font-size:12px;font-weight:700;border:1.5px solid var(--green);border-radius:99px;padding:1px 9px;background:var(--surface);color:var(--ink);text-decoration:none}
    .acts button,.chips button{font-size:13px;font-weight:600;border-radius:99px;padding:4px 11px;border:1.5px solid var(--line);background:var(--surface);color:var(--ink)}
    .acts button:hover,.chips button:hover{border-color:var(--green)}
    .chips{display:flex;gap:6px;overflow-x:auto;padding:6px 10px;border-top:1px solid var(--line);scrollbar-width:none}
    .chips::-webkit-scrollbar{display:none}
    .chips button{white-space:nowrap}
    form{display:flex;gap:6px;padding:8px 10px;border-top:1px solid var(--line)}
    form input{flex:1;border-radius:99px}
    form button{border-radius:50%;width:42px;padding:0;background:var(--green);border-color:var(--green);color:var(--green-ink)}
    form button.mic{display:grid;place-items:center;flex:none;background:var(--surface);border-color:var(--line);color:var(--ink)}
    form button.mic.live{background:var(--red);border-color:var(--red);color:#fff;animation:blink 1s infinite}
    .voice{display:flex;align-items:center;gap:6px;padding:6px 10px 0;border-top:1px solid var(--line);font-size:12.5px}
    .voice select{font-size:13px;padding:2px 8px}
    .voice span{flex:1;color:var(--muted);line-height:1.3}
    .typing{align-self:flex-start;display:flex;gap:4px;padding:10px 12px;background:var(--bg);border-radius:14px}
    .typing i{width:7px;height:7px;border-radius:50%;background:var(--muted);animation:blink 1s infinite}
    .typing i:nth-child(2){animation-delay:.15s}.typing i:nth-child(3){animation-delay:.3s}
    @keyframes blink{0%,100%{opacity:.25}50%{opacity:1}}
  `],
})
export class GigiComponent implements OnInit, OnDestroy {
  private api = inject(Api);
  private classic = inject(Classic);
  private net = inject(Net);
  private router = inject(Router);
  private changes = inject(ChangeDetectorRef);
  @ViewChild('log') logEl?: ElementRef<HTMLElement>;
  @ViewChild('inp') inputEl?: ElementRef<HTMLInputElement>;

  readonly open = signal(false);
  readonly busy = signal(false);
  readonly unread = signal(0);
  readonly st = signal<State>(this.load());
  readonly url = signal(this.router.url);
  input = '';
  readonly langs = LANGS;
  readonly canListen = !!Recogniser;
  readonly lang = signal(savedLang());
  readonly listening = signal(false);
  readonly voiceNote = signal('');
  private rec?: Recognition;
  private misses = 0;
  private timer?: ReturnType<typeof setInterval>;
  private answers = new Map<string, Answer>();   // this visit's verified answers, for instant repeats

  readonly chips = computed(() => {
    const u = this.url();
    const base = ['Can my business repay?', 'EMI for 2 lakh at 12% for 3 years'];
    if (u.startsWith('/schemes')) return ['Which schemes fit a dairy unit in Tamil Nadu?', 'Tell me about MUDRA', 'Schemes for women', 'Talk to a person'];
    if (u.startsWith('/regions')) return ['Best districts in Gujarat', 'Population of Thane', 'Largest sub-districts of Pune', 'Talk to a person'];
    if (u.startsWith('/market') || u.startsWith('/interests')) return ['Listings in Tamil Nadu', 'What is DSCR?', 'How do interest stages work?', 'Talk to a person'];
    if (u.startsWith('/plan') || u.startsWith('/passport')) return [...base, 'Which schemes fit me?', 'What is break-even?', 'Talk to a person'];
    return [...base, 'Tell me about PMEGP', 'Best districts in Gujarat', 'Talk to a person'];
  });

  ngOnInit() {
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.url.set(this.router.url));
    this.timer = setInterval(() => this.poll(), 20000);
    window.addEventListener('online', this.onOnline);
    this.poll();
  }
  ngOnDestroy() { if (this.timer) clearInterval(this.timer); window.removeEventListener('online', this.onOnline); this.rec?.stop(); }

  // ---------- voice and language ----------
  setLang(code: string) {
    this.lang.set(code);
    this.rec?.stop();
    try { localStorage.setItem('gm_lang', code); } catch { /* ignore */ }   // the classic pages pick this up
  }

  /** Turns speech into text in the message box. Nothing is sent until the visitor presses send. */
  listen() {
    if (this.listening()) { this.rec?.stop(); return; }
    if (!Recogniser) return;
    const rec = new Recogniser();
    rec.lang = LANGS.find(l => l[0] === this.lang())![1];
    rec.interimResults = true;
    rec.onresult = e => { this.input = Array.from(e.results, r => r[0].transcript).join(' ').slice(0, 500); this.changes.markForCheck(); };
    rec.onerror = e => this.voiceNote.set(e.error === 'not-allowed' ? 'Allow the microphone in your browser to speak.'
      : e.error === 'no-speech' ? 'I did not hear anything.' : e.error === 'language-not-supported' ? 'This browser cannot hear that language.'
      : e.error === 'aborted' ? '' : 'Voice typing did not work. Please type instead.');
    rec.onend = () => { this.listening.set(false); if (this.voiceNote() === 'Listening...') this.voiceNote.set(this.input ? 'Check the words, then press send.' : ''); };
    try { rec.start(); this.rec = rec; this.listening.set(true); this.voiceNote.set('Listening...'); }
    catch { this.voiceNote.set('Voice typing did not start. Please try again.'); }
  }
  private onOnline = () => this.poll();

  // ---------- state ----------
  private load(): State {
    const empty: State = { log: [], mode: 'ai', seen: {}, queue: [] };
    try { return { ...empty, ...JSON.parse(localStorage.getItem(KEY) || 'null') }; } catch { return empty; }
  }
  private save(s: State) {
    s.log = s.log.slice(-80);
    this.st.set({ ...s });
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage full */ }
    setTimeout(() => { const el = this.logEl?.nativeElement; if (el) el.scrollTop = el.scrollHeight; }, 0);
  }
  private push(m: Omit<Msg, 'ts'>) { const s = this.st(); s.log.push({ ...m, ts: Date.now() }); this.save(s); }

  parts(text: string) { return text.split('**').map((t, i) => ({ t, b: i % 2 === 1 })).filter(p => p.t); }

  toggle() {
    this.open.update(v => !v);
    if (this.open()) {
      this.unread.set(0);
      this.lang.set(savedLang());
      if (!this.st().log.length)
        this.push({ who: 'bot', text: 'Namaste! I\'m **Gigi**. I can work out EMIs and repayment, explain terms, find schemes you qualify for, give Census 2011 figures for any district, show listings, or get you a person.' });
      setTimeout(() => this.inputEl?.nativeElement.focus(), 30);
      this.save(this.st());
      this.poll();
    }
  }
  @HostListener('document:keydown.escape') esc() { if (this.open()) this.open.set(false); }

  clear() {
    this.misses = 0;
    this.save({ ...this.st(), log: [], mode: 'ai' });
    this.push({ who: 'bot', text: 'New chat. What would you like to know?' });
  }
  backToAi() { this.save({ ...this.st(), mode: 'ai' }); this.push({ who: 'sys', text: 'Gigi is answering again. The team will still reply to your earlier question here.' }); }

  submit() { const t = this.input; this.input = ''; this.say(t); }

  // ---------- the answer pipeline ----------
  async say(raw: string) {
    const text = String(raw || '').trim().slice(0, 500);
    if (!text || this.busy()) return;
    this.push({ who: 'me', text });

    if (this.st().mode === 'team') {
      const ok = await this.sendToTeam(text);
      this.push({ who: 'sys', text: ok ? 'Sent to the team.' : 'Saved on this device. It will be sent when you are back online.' });
      return;
    }

    // 1. navigation to a site page ("open schemes", "show me regions")
    const nav = /\b(open|go to|goto|take me( to)?|show( me)?)\b/i.test(text) ? NAV.find(n => n[0].test(text.toLowerCase())) : undefined;
    if (nav && text.split(/\s+/).length <= 6) {
      this.push({ who: 'bot', text: `Opening ${nav[2]}.` });
      this.router.navigateByUrl(nav[1]);
      return;
    }

    // 2. instant local rules: calculations, terms, the user's own business numbers, Hinglish, typos
    const brain = this.classic.brain();
    const local = brain ? brain.think(text) : fallback(text);
    if (local?.human) { this.handOff(text, 'Sure, I\'ll get a person for you.'); return; }
    if (local?.t && CALC.test(text)) { this.reply(local); return; }

    // 3. verified answer from schemes, listings and Census records
    const ctx = brain?.context();
    const ckey = text.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim() + '|' + (ctx?.state ?? '');
    let a: Answer | null = this.answers.get(ckey) ?? null;
    // recent turns and the visitor's saved business give the AI what it needs for follow-ups like "and for women?"
    const history = this.st().log.filter(m => m.who === 'me' || m.who === 'bot').slice(-9, -1)
      .map(m => ({ role: m.who === 'me' ? 'user' : 'assistant', text: m.text }));
    const saved = ctx?.business ? 'business: ' + ctx.business : '';
    if (!a && this.net.online()) {
      this.busy.set(true);
      try {
        a = await Promise.race([
          this.api.ask(text, ctx?.state ?? undefined, ctx?.district ?? undefined, history, saved),
          new Promise<null>(res => setTimeout(() => res(null), 50000)),
        ]);
        if (a && !a.ai) this.answers.set(ckey, a);   // AI answers depend on the conversation, so are never reused
      } catch { a = null; } finally { this.busy.set(false); }
    }

    if (a?.ai && a.answer) {
      this.misses = 0;
      this.push({ who: 'bot', text: a.answer, cites: a.citations, acts: (a.suggestions ?? []).slice(0, 3).map(s => [s, 'ask:' + s] as [string, string]) });
      for (const act of a.actions ?? []) {
        if (act.startsWith('human:')) this.handOff(text, "I'll pass this to the team.");
        else this.act(act);
      }
      return;
    }
    if (a?.grounded && (a.specific || !local?.t)) {
      this.misses = 0;
      this.push({ who: 'bot', text: a.answer, cites: a.citations });
      return;
    }
    if (local?.t) { this.reply(local); return; }

    // 4. nothing verified: say so, never guess
    this.misses++;
    if (this.misses >= 2) { this.handOff(text, 'I still can\'t answer that from verified records.'); return; }
    const sug = (a?.suggestions?.length ? a.suggestions : ['Tell me about PMEGP', 'Population of Thane']).slice(0, 3);
    this.push({
      who: 'bot',
      text: this.net.online()
        ? 'I couldn\'t find a verified answer for that, so I won\'t guess. Try naming a scheme, a district or a business type, or ask a person.'
        : 'You\'re offline. I can still do EMI and repayment sums, and explain terms. Scheme and district answers need a connection.',
      acts: [['Ask a person', 'human:' + text], ...sug.map(s => [s, 'ask:' + s] as [string, string])],
    });
  }

  private reply(r: LocalAnswer) {
    this.misses = 0;
    this.push({ who: 'bot', text: r.t ?? '', acts: (r.a ?? []).map(x => [x[0], x[1]] as [string, string]) });
    if (r.go) this.act('go:' + r.go);
  }

  act(a: string) {
    const i = a.indexOf(':'), k = a.slice(0, i), v = a.slice(i + 1);
    if (k === 'ask') this.say(v);
    else if (k === 'human') this.handOff(v, 'Sure.');
    else if (k === 'route') this.router.navigateByUrl(v);
    else if (k === 'do') this.classic.run(v);
    else if (k === 'go') {
      const route = v === 'invest' ? '/market' : v === 'funding' ? '/interests' : CLASSIC_ROUTES[v];
      if (route) this.router.navigateByUrl(route);
    }
  }

  // ---------- a person takes over ----------
  private contextLine() {
    const c = this.classic.brain()?.context();
    const recent = this.st().log.filter(m => m.who === 'me').slice(-4, -1).map(m => m.text).join(' | ');
    return [`Page: ${this.url()}`, c?.business ? 'Business: ' + c.business : '', c?.district || c?.state ? 'Place: ' + [c?.district, c?.state].filter(Boolean).join(', ') : '',
      recent ? 'Earlier: ' + recent : ''].filter(Boolean).join(' · ');
  }

  private async sendToTeam(question: string): Promise<boolean> {
    const body = { question, context: this.contextLine() };
    if (!this.net.online()) { const s = this.st(); s.queue.push(body); this.save(s); return false; }
    try { await this.api.askPerson(body.question, body.context); return true; }
    catch { const s = this.st(); s.queue.push(body); this.save(s); return false; }
  }

  private async handOff(q: string, lead: string) {
    this.misses = 0;
    this.save({ ...this.st(), mode: 'team' });
    const ok = await this.sendToTeam(q);
    this.push({ who: 'bot', text: lead + (ok
      ? '\n\nI\'ve passed your question to the GRAMMIND team. **A person will reply right here**, usually within a working day.'
      : '\n\nI\'ve kept your question on this device. It will reach the team as soon as you are back online.') });
  }

  private async poll() {
    if (!this.net.online()) return;
    const s = this.st();
    if (s.queue.length) {
      const q = s.queue.splice(0);
      this.save(s);
      for (const b of q) { try { await this.api.askPerson(b.question, b.context); } catch { s.queue.push(b); this.save(s); } }
    }
    try {
      const rows = await this.api.myQuestions() as { id: number; question: string; answer?: string; status: string; answered_at?: number }[];
      let got = 0;
      const first = !s.synced;   // first time on this device: older replies are history, not news
      s.synced = true;
      for (const r of rows) {
        const k = r.id + ':' + (r.answered_at ?? '');
        if (r.status === 'ANSWERED' && r.answer && !s.seen[k]) {
          s.seen[k] = 1;
          if (first) continue;
          s.log.push({ who: 'team', text: `About "${r.question.slice(0, 80)}${r.question.length > 80 ? '...' : ''}":\n${r.answer}`, ts: Date.now() });
          got++;
        }
      }
      if (first) this.save(s);
      if (got) {
        if (s.mode === 'team') { s.mode = 'ai'; s.log.push({ who: 'sys', text: 'The team replied. Gigi is back to answer you instantly.', ts: Date.now() }); }
        this.save(s);
        if (!this.open()) this.unread.update(n => n + got);
      }
    } catch { /* try again on the next tick */ }
  }
}
