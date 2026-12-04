import { Pipe, PipeTransform } from '@angular/core';

/** 120000 -> "Rs 1.2 lakh" */
@Pipe({ name: 'inr', standalone: true })
export class InrPipe implements PipeTransform {
  transform(v: number | null | undefined): string {
    if (v === null || v === undefined || isNaN(+v)) return '-';
    const d = +v;
    const t = (x: number) => (x === Math.floor(x) ? String(x) : x.toFixed(1));
    if (d >= 10_000_000) return 'Rs ' + t(d / 10_000_000) + ' crore';
    if (d >= 100_000) return 'Rs ' + t(d / 100_000) + ' lakh';
    return 'Rs ' + d.toLocaleString('en-IN');
  }
}

/** 11060148 -> "1,10,60,148" */
@Pipe({ name: 'indian', standalone: true })
export class IndianPipe implements PipeTransform {
  transform(v: number | null | undefined): string {
    return v === null || v === undefined ? '-' : (+v).toLocaleString('en-IN');
  }
}

/** UNDER_REVIEW -> "Under Review" */
@Pipe({ name: 'stage', standalone: true })
export class StagePipe implements PipeTransform {
  transform(v: string | null | undefined): string {
    if (!v) return '';
    return v.toLowerCase().split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }
}
