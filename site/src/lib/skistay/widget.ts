import type { ForecastDay } from './forecast';

// What the Ski & Stay widget draws for one point (upper mountain or lodge). Pure: tests import it directly.
//
// Honest but snowy (management, Dec 4): NWS days show the best estimate (snow split by the hours it falls in
// each window) rather than the conservative floor, and the 15-day total carries an "up to" from the
// forecast's own high end. GFS days (8-15) are estimates at the standard 10:1 and are marked as such. Clear,
// dry days say "Sunny". Nothing is rounded up, and no model is picked for being the snowiest.

export type Sky = 'Snow' | 'Mix' | 'Sunny' | 'Some cloud' | 'Cloudy';
export type WxCell = {
  date: string;
  /** inches, night before (6 PM-6 AM) and ski day (6 AM-6 PM) */
  night: number | null;
  day: number | null;
  pop: number | null;
  gust: number | null;
  sky: Sky | null;
  bluebird: boolean;
  source: 'nws' | 'gfs' | null;
};
export type WxView = {
  cells: WxCell[];
  /** snow over all known days (best estimate), and the forecast's high end for the same days */
  total: number;
  upTo: number;
  hasEstimates: boolean;
  /** first three days, when the NWS covers all of them */
  next72: number | null;
  /** strongest gust in the first three days, mph */
  gust: number | null;
};

const r1 = (x: number) => Math.round(x * 10) / 10;

function nwsSky(night: number, day: number, sky: number | null, pop: number | null): Sky | null {
  if (night + day >= 1) return 'Snow';
  if (sky === null) return null;
  if (sky <= 30 && (pop ?? 0) <= 20) return 'Sunny';
  return sky <= 70 ? 'Some cloud' : 'Cloudy';
}

export function wxView(days: ForecastDay[], at: 'ward' | 'lodge'): WxView {
  let total = 0, upTo = 0, hasEstimates = false;
  const cells: WxCell[] = days.map((d) => {
    if (d.source === 'nws') {
      const w = d[at];
      const night = w?.night ? w.night.est : null;
      const day = w?.daySnow ?? null;
      total += (night ?? 0) + (day ?? 0);
      upTo += (w?.night ? w.night.high : 0) + (day ?? 0);
      return {
        date: d.date, night, day, pop: w?.popMax ?? null, gust: w?.gustMax ?? null,
        sky: w ? nwsSky(night ?? 0, day ?? 0, w.skyMax, w.popMax) : null,
        bluebird: at === 'ward' ? d.bluebird : false, source: 'nws',
      };
    }
    if (d.source === 'gfs' && d.outlook) {
      const o = d.outlook;
      hasEstimates = true;
      total += o.nightIn + o.dayIn;
      upTo += o.nightIn + o.dayIn;
      const sky: Sky | null = o.kind === 'snow' ? 'Snow' : o.kind === 'mix' ? 'Mix'
        : o.sky === 'clear' ? 'Sunny' : o.sky === 'some' ? 'Some cloud' : o.sky === 'cloudy' ? 'Cloudy' : null;
      return { date: d.date, night: o.nightIn, day: o.dayIn, pop: null, gust: null, sky, bluebird: false, source: 'gfs' };
    }
    return { date: d.date, night: null, day: null, pop: null, gust: null, sky: null, bluebird: false, source: null };
  });
  const first = cells.slice(0, 3);
  const next72 = first.length === 3 && first.every((c) => c.source === 'nws' && c.night !== null)
    ? r1(first.reduce((s, c) => s + (c.night ?? 0) + (c.day ?? 0), 0)) : null;
  const gusts = first.map((c) => c.gust).filter((g): g is number => g !== null);
  return { cells, total: r1(total), upTo: r1(upTo), hasEstimates, next72, gust: gusts.length ? Math.max(...gusts) : null };
}

/** "3.5″" or "~3.5″" for an estimate; "0″" stays plain. */
export const inches = (v: number | null, est: boolean) => (v === null ? '—' : `${est && v > 0 ? '~' : ''}${v}″`);
