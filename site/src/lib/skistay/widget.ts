import type { ForecastDay } from './forecast';
import type { DayWeather } from './weather';

// What the Ski & Stay widget shows: last night's snow, today (sky and snowfall), wind, the snowpack, a mood
// that picks the headline, and a lift ticket for each of the next eight days: its new
// snow as a bar, the high and the wind. Pure: tests import it directly.
//
// The weather is never bad (management, Dec 4): snow is powder, a dry week is sunshine and groomers, and a
// gray day is an easy cruiser. No patio in winter copy: it's closed for the season (management, Dec 5).
// The numbers stay exactly what the station measured and the NWS forecasts;
// only the framing is cheerful. Once the lifts close (4 PM) the widget looks ahead to tomorrow.

export type Mood = 'bluebird' | 'powder' | 'sunny' | 'cruiser';
export type Sky = 'Sunny' | 'Partly sunny' | 'Cloudy' | 'Snow' | 'Mix';
/** One ski day at a glance, for the big panel and the little marks on the date buttons. */
export type DayLook = { mood: Mood; sky: Sky | null; snow: number | null };
export type TodayView = DayLook & {
  when: 'today' | 'tomorrow';
  headline: string;
  line: string;
  /** new snow last night, measured at the SNOTEL station (whole inches) */
  lastNight: number | null;
  /** forecast snow tonight, when it's an inch or more (shown with today only) */
  tonight: number | null;
  /** strongest gust in the day's ski hours, mph: upper mountain, and at the lodge */
  gust: number | null;
  gustLodge: number | null;
  /** the day's high on the upper mountain, °F */
  hiF: number | null;
  /** snow on the ground, inches */
  depth: number | null;
};

/** Fresh snow that makes a powder day, and a day's snowfall that counts as dumping. */
export const POWDER = { freshIn: 4, fallingIn: 2 } as const;
const LIFTS_CLOSE_HOUR = 16;

function skyWord(w: DayWeather | null): Sky | null {
  if (!w) return null;
  if ((w.daySnow ?? 0) >= 1) return 'Snow';
  if (w.skyMax === null) return null;
  if (w.skyMax <= 30 && (w.popMax ?? 0) <= 20) return 'Sunny';
  return w.skyMax <= 70 ? 'Partly sunny' : 'Cloudy';
}

/** `fresh` is the new snow the night before: measured when we have it, else the forecast's best estimate. */
export function dayLook(fresh: number, w: DayWeather | null): DayLook {
  const sky = skyWord(w);
  const snow = w?.daySnow ?? null;
  const mood: Mood = fresh >= POWDER.freshIn && sky === 'Sunny' ? 'bluebird'
    : fresh >= POWDER.freshIn || (snow ?? 0) >= POWDER.fallingIn ? 'powder'
    : sky === 'Sunny' || sky === 'Partly sunny' ? 'sunny'
    : 'cruiser';
  return { mood, sky, snow };
}

/** A coming ski day, when the NWS forecast reaches it; null past that (no marks on far-off dates). */
export function skiDayLook(d: ForecastDay | undefined): DayLook | null {
  if (!d || d.source !== 'nws' || !d.ward) return null;
  if (d.ward.skyMax === null && d.ward.daySnow === null) return null;
  return dayLook(d.ward.night?.est ?? 0, d.ward);
}

const whole = (x: number) => Math.round(x);

function words(when: 'today' | 'tomorrow', look: DayLook, fresh: number, measured: boolean): { headline: string; line: string } {
  const snow = look.snow ?? 0;
  const n = `${measured ? '' : 'About '}${whole(fresh)}″`;
  if (when === 'today') {
    switch (look.mood) {
      case 'bluebird': return { headline: 'Bluebird day.', line: `${n} of fresh snow under a blue sky. Send it.` };
      case 'powder':
        if (fresh < POWDER.freshIn) return { headline: 'It’s dumping.', line: `About ${whole(snow)}″ falling today. Free refills on every run.` };
        return { headline: 'Powder day.', line: snow >= 1 ? `${n} overnight and still falling. Bring a snorkel.` : `${n} of fresh snow overnight. Bring a snorkel.` };
      case 'sunny': return { headline: 'Sunshine and corduroy.', line: look.sky === 'Sunny' ? 'Blue sky, fresh groomers, goggle tans. Sunscreen up.' : 'Sun on fresh groomers, goggle tans. Sunscreen up.' };
      default: return snow > 0
        ? { headline: 'Fresh flakes.', line: 'A little new snow on top today. Soft turns all day.' }
        : { headline: 'Cruiser day.', line: 'Soft light, easy turns, a long lunch by the fire.' };
    }
  }
  switch (look.mood) {
    case 'bluebird': return { headline: 'Bluebird tomorrow.', line: `About ${whole(fresh)}″ tonight, then blue sky. Set an alarm.` };
    case 'powder':
      if (fresh < POWDER.freshIn) return { headline: 'Snow tomorrow.', line: `About ${whole(snow)}″ on the way during the day. Free refills on every run.` };
      return { headline: 'Powder tomorrow.', line: `About ${whole(fresh)}″ on the way tonight. Wax up.` };
    case 'sunny': return { headline: 'Sunshine tomorrow.', line: look.sky === 'Sunny' ? 'Blue sky and fresh groomers in the morning. Pack the sunscreen.' : 'Sun on fresh groomers in the morning. Pack the sunscreen.' };
    default: return snow > 0
      ? { headline: 'Fresh flakes tomorrow.', line: 'A little new snow on top. Soft turns all day.' }
      : { headline: 'Cruiser day tomorrow.', line: 'Soft light, easy turns, a long lunch by the fire.' };
  }
}

/** `days[0]` is today and `days[1]` tomorrow; `hour` is the Pacific hour now (0-23). */
export function todayView(days: ForecastDay[], snow: { depth: number | null; lastNight: number | null }, hour: number): TodayView {
  const nws = (d: ForecastDay | undefined) => (d && d.source === 'nws' ? d : undefined);
  const today = nws(days[0]);
  const tomorrow = nws(days[1]);
  const ahead = hour >= LIFTS_CLOSE_HOUR && Boolean(tomorrow?.ward);
  const day = ahead ? tomorrow : today;
  const w = day?.ward ?? null;
  const measured = !ahead && snow.lastNight !== null;
  const fresh = ahead ? (w?.night?.est ?? 0) : (snow.lastNight ?? w?.night?.est ?? 0);
  const look = dayLook(fresh, w);
  const tonightIn = tomorrow?.ward?.night?.est ?? null;
  return {
    ...look,
    when: ahead ? 'tomorrow' : 'today',
    ...words(ahead ? 'tomorrow' : 'today', look, fresh, measured),
    lastNight: snow.lastNight,
    tonight: tonightIn !== null && tonightIn >= 1 ? tonightIn : null,
    gust: w?.gustMax ?? null,
    gustLodge: day?.lodge?.gustMax ?? null,
    hiF: w?.hiF ?? null,
    depth: snow.depth,
  };
}

/** One day's lift ticket: its new snow (the night before, then the ski day) and how the day looks. */
export type DayTicket = {
  date: string;
  night: number | null;
  day: number | null;
  /** night + day, to a tenth of an inch */
  total: number;
  sky: Sky | null;
  mood: Mood;
  /** the high and the top gust in ski hours on the upper mountain: NWS; on estimate days the GFS high moved up
   *  to the same height, and no gust (the model's is at its smoothed ground, too calm for the ridge) */
  hiF: number | null;
  gust: number | null;
  /** our estimate from NOAA's long-range GFS model, not the NWS forecast */
  est: boolean;
  /** the first ticket says which day it is */
  stamp: 'Today' | 'Tomorrow' | null;
};

const r1 = (x: number) => Math.round(x * 10) / 10;

/** A ticket for every day we know something about. Today's night-before snow is the measured number when the
 *  station has it. Long-range days never claim a bluebird: that's too fine a call for a model. `today` is the
 *  Pacific date; the strip may start tomorrow (after the lifts close), and its first ticket says which. */
export function dayTickets(days: ForecastDay[], lastNight: number | null, today: string): DayTicket[] {
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const out: DayTicket[] = [];
  days.forEach((d) => {
    const stamp = d.date === today ? 'Today' as const : d.date === tomorrow && !out.length ? 'Tomorrow' as const : null;
    if (d.source === 'nws' && d.ward) {
      const w = d.ward;
      const night = d.date === today && lastNight !== null ? lastNight : (w.night?.est ?? null);
      const look = dayLook(night ?? 0, w);
      out.push({ date: d.date, night, day: w.daySnow, total: r1((night ?? 0) + (w.daySnow ?? 0)), sky: look.sky, mood: look.mood, hiF: w.hiF ?? null, gust: w.gustMax, est: false, stamp });
    } else if (d.source === 'gfs' && d.outlook) {
      const o = d.outlook;
      const sky: Sky | null = o.kind === 'snow' ? 'Snow' : o.kind === 'mix' ? 'Mix'
        : o.sky === 'clear' ? 'Sunny' : o.sky === 'some' ? 'Partly sunny' : o.sky === 'cloudy' ? 'Cloudy' : null;
      const mood: Mood = o.nightIn >= POWDER.freshIn || o.dayIn >= POWDER.fallingIn ? 'powder'
        : sky === 'Sunny' || sky === 'Partly sunny' ? 'sunny' : 'cruiser';
      out.push({ date: d.date, night: o.nightIn, day: o.dayIn, total: r1(o.nightIn + o.dayIn), sky, mood, hiF: o.hiF ?? null, gust: null, est: true, stamp });
    }
  });
  return out;
}

/** "3.5″"; unknown is a dash. */
export const inches = (v: number | null) => (v === null ? '—' : `${v}″`);
