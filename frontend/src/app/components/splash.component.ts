import { Component, EventEmitter, HostListener, OnInit, Output, signal } from '@angular/core';

/**
 * Opening animation: G (Gram - village roots, a sprout grows from its bar) sends a signal to
 * M (Mind - a network of nodes), then the GRAMMIND wordmark appears. About 4.5 seconds.
 * Click, Enter, Space or Escape skips it. Not shown when the device asks for reduced motion.
 */
@Component({
  selector: 'gm-splash',
  standalone: true,
  template: `
    @if (on()) {
      <div class="intro" [class.out]="leaving()" role="presentation" aria-hidden="true" (click)="skip()">
        <div class="stage">
          <svg viewBox="-13 0 300 170" fill="none">
            <defs>
              <linearGradient id="spG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F2FFF8"/><stop offset="1" stop-color="#2DFFA6"/></linearGradient>
              <linearGradient id="spM" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#5CE6FF"/></linearGradient>
            </defs>
            <path class="stroke g" pathLength="100" d="M106.8 49.1A48 48 0 1 0 118 80H78"/>
            <path class="stroke stem" pathLength="100" d="M98 80V54"/>
            <path class="leaf" style="animation-delay:1.25s" d="M98 66C86 64 80 56 82 48C92 50 98 57 98 66Z"/>
            <path class="leaf" style="animation-delay:1.4s" d="M98 60C110 58 116 50 114 42C104 44 98 51 98 60Z"/>
            <path class="stroke trail" pathLength="100" d="M98 52C118 12 146 12 165 38"/>
            <circle class="spark" r="5"/>
            <path class="link" d="M165 38H245"/>
            <path class="link" d="M165 128H245"/>
            <path class="stroke m" pathLength="100" d="M165 128V38L205 98L245 38V128"/>
            <circle class="node" style="animation-delay:1.75s,3s" cx="165" cy="128" r="7"/>
            <circle class="node" style="animation-delay:1.95s,3.1s" cx="165" cy="38" r="7"/>
            <circle class="node" style="animation-delay:2.15s,3.2s" cx="205" cy="98" r="7"/>
            <circle class="node" style="animation-delay:2.35s,3.3s" cx="245" cy="38" r="7"/>
            <circle class="node" style="animation-delay:2.55s,3.4s" cx="245" cy="128" r="7"/>
          </svg>
        </div>
        <div class="word"><span><b>G</b>RAM</span><span><i>M</i>IND</span></div>
        <div class="tag">Village roots &middot; Smart decisions</div>
        <div class="skip">Click to skip</div>
      </div>
    }
  `,
  styles: [`
    .intro{position:fixed;inset:0;z-index:1000;display:flex;flex-direction:column;align-items:center;justify-content:center;cursor:pointer;overflow:hidden;
      background:radial-gradient(ellipse at 50% 40%,#1D3A74 0%,#0E2350 55%,#070F26 100%);animation:out .8s cubic-bezier(.7,0,.3,1) 4s forwards}
    .intro::before{display:none !important;content:'';position:absolute;left:50%;top:40%;width:min(90vw,760px);aspect-ratio:1;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.85) 0%,rgba(190,255,230,.45) 30%,transparent 66%);animation:halo 2.6s ease-in-out infinite}
    .intro::after{display:none !important;content:'';position:absolute;left:50%;top:40%;width:min(160vw,1400px);aspect-ratio:1;transform:translate(-50%,-50%);pointer-events:none;background:repeating-conic-gradient(from 0deg,rgba(255,255,255,.55) 0deg 4deg,transparent 4deg 18deg);-webkit-mask:radial-gradient(circle,#000 0%,transparent 55%);mask:radial-gradient(circle,#000 0%,transparent 55%);animation:spin 18s linear infinite,rays 1.2s ease-out both}
    .stage,.word,.tag{position:relative;z-index:1}
    .intro::before{filter:blur(2px)}
    .intro.out{animation:out .4s cubic-bezier(.7,0,.3,1) forwards}
    .stage{width:min(66vw,460px);animation:zoom 4.8s cubic-bezier(.6,0,.2,1) forwards}
    svg{width:100%;height:auto;overflow:visible}
    .stroke{fill:none;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:100;stroke-dashoffset:100}
    .g{stroke:url(#spG);stroke-width:17;filter:drop-shadow(0 0 6px rgba(255,255,255,.7)) drop-shadow(0 0 16px rgba(45,255,166,.95));animation:draw .8s cubic-bezier(.65,0,.35,1) .25s forwards,glowG 1s ease-in-out 2.6s both}
    .stem{stroke:#D4FF8A;stroke-width:6;filter:drop-shadow(0 0 6px rgba(212,255,138,.9));animation:draw .45s ease-out .95s forwards}
    .leaf{fill:#D4FF8A;filter:drop-shadow(0 0 6px rgba(212,255,138,.9));transform-box:fill-box;transform-origin:50% 100%;transform:scale(0);animation:pop .5s cubic-bezier(.3,1.5,.5,1) forwards}
    .trail{stroke:#B5EBFF;stroke-width:3;opacity:1;filter:drop-shadow(0 0 6px #7FD6FF);animation:draw .5s ease-in-out 1.35s forwards}
    .spark{fill:#fff;filter:drop-shadow(0 0 10px #fff) drop-shadow(0 0 18px #7FD6FF);opacity:0;offset-path:path('M98 52C118 12 146 12 165 38');animation:travel .5s cubic-bezier(.5,0,.5,1) 1.35s forwards}
    .m{stroke:url(#spM);stroke-width:17;filter:drop-shadow(0 0 6px rgba(255,255,255,.7)) drop-shadow(0 0 16px rgba(92,230,255,.95));animation:draw .8s linear 1.75s forwards,glowM 1s ease-in-out 2.7s both}
    .link{stroke:#B5EBFF;stroke-width:2.5;stroke-dasharray:3 6;opacity:0;animation:fade .5s ease 2.55s forwards}
    .node{fill:#FFE27A;transform-box:fill-box;transform-origin:center;transform:scale(0);animation:pop .45s cubic-bezier(.3,1.6,.5,1) forwards,pulse 1.6s ease-in-out 3s infinite}
    .word{margin-top:30px;display:flex;gap:.9em;font:800 clamp(22px,4.2vw,34px)/1 system-ui,sans-serif;color:#fff;text-shadow:0 2px 16px rgba(8,40,90,.45),0 0 24px rgba(255,255,255,.9);letter-spacing:.55em;opacity:0;animation:word 1s cubic-bezier(.2,.7,.2,1) 2.65s forwards}
    .word span{padding-left:.55em;position:relative;overflow:hidden}
    .word span::after{content:'';position:absolute;top:-20%;bottom:-20%;left:-60%;width:40%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.95),transparent);transform:skewX(-18deg);animation:shine 1.1s ease-in-out 3.3s both}
    .word b{color:#C8FFE9;font-weight:900}
    .word i{color:#E3F6FF;font-style:normal;font-weight:900}
    .tag{margin-top:14px;font:500 clamp(11px,1.8vw,14px)/1.3 system-ui,sans-serif;color:#fff;letter-spacing:.28em;text-transform:uppercase;text-align:center;text-shadow:0 1px 8px rgba(8,40,90,.5);opacity:0;animation:tagIn .9s ease 3.1s forwards}
    .skip{position:absolute;right:20px;bottom:18px;font:600 12px system-ui,sans-serif;color:#fff;text-shadow:0 1px 6px rgba(8,40,90,.5);letter-spacing:.12em;text-transform:uppercase;opacity:.9}
    @keyframes draw{to{stroke-dashoffset:0}}
    @keyframes pop{to{transform:scale(1)}}
    @keyframes fade{to{opacity:.9}}
    @keyframes spin{to{transform:translate(-50%,-50%) rotate(360deg)}}
    @keyframes rays{from{opacity:0}to{opacity:1}}
    @keyframes shine{0%{left:-60%}100%{left:130%}}
    @keyframes halo{0%,100%{opacity:.75;transform:translate(-50%,-50%) scale(.96)}50%{opacity:1;transform:translate(-50%,-50%) scale(1.06)}}
    @keyframes travel{0%{opacity:1;offset-distance:0%}99%{opacity:1}100%{opacity:0;offset-distance:100%}}
    @keyframes pulse{0%,100%{filter:drop-shadow(0 0 4px rgba(255,226,122,.7))}50%{filter:drop-shadow(0 0 14px rgba(255,226,122,1))}}
    @keyframes glowG{0%{filter:drop-shadow(0 0 0 rgba(95,227,168,0))}50%{filter:drop-shadow(0 0 20px rgba(95,227,168,.8))}100%{filter:drop-shadow(0 0 12px rgba(120,255,200,.75))}}
    @keyframes glowM{0%{filter:drop-shadow(0 0 0 rgba(127,214,255,0))}50%{filter:drop-shadow(0 0 20px rgba(127,214,255,.8))}100%{filter:drop-shadow(0 0 12px rgba(190,235,255,.8))}}
    @keyframes word{from{opacity:0;letter-spacing:1.1em}to{opacity:1;letter-spacing:.55em}}
    @keyframes tagIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
    @keyframes zoom{0%{transform:scale(.9)}80%{transform:scale(1)}100%{transform:scale(1.05)}}
    @keyframes out{to{opacity:0;transform:scale(1.35);visibility:hidden}}
  `],
})
export class SplashComponent implements OnInit {
  @Output() done = new EventEmitter<void>();
  readonly on = signal(true);
  readonly leaving = signal(false);
  private finished = false;

  ngOnInit() {
    const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) { this.finish(); return; }
    setTimeout(() => this.finish(), 4800);
  }

  skip() {
    if (this.finished || this.leaving()) return;
    this.leaving.set(true);
    setTimeout(() => this.finish(), 380);
  }

  @HostListener('document:keydown', ['$event'])
  key(e: KeyboardEvent) { if (this.on() && ['Escape', 'Enter', ' '].includes(e.key)) this.skip(); }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    this.on.set(false);
    this.done.emit();
  }
}
