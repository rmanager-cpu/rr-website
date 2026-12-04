import 'server-only';
import { createHash } from 'node:crypto';
import Anthropic from '@anthropic-ai/sdk';
import { SITE_URL } from '@/content/site';
import { liveAvailability } from '@/lib/bookingcenter/api';
import { db } from '@/lib/db/pool';
import { todayInTahoe } from '@/lib/events/recurrence';
import { mailReady, sendStaffMail } from '@/lib/mail';
import { skiForecast, weatherNote } from './forecast';
import { addDays, dollars, occupancyTarget, periodFor, weekday } from './policy';
import { createOffer, expireOffers, getState, ledgerBalances, listOffers, publishOffer, type SkiState } from './store';
import { candidates, codePick, nights, toWindow, type Candidate, type RoomGroup, type StayWindow } from './windows';

// The Ski & Stay evaluator. A scheduled job (/api/cron/ski-evaluate), never a page view:
//   1. asks BookingCenter about every two-night window over the next two weeks,
//   2. lets code build every package the rules allow (weak nights, tickets on hand, no holidays),
//   3. asks Claude to pick one or hold, with a one-line reason and the guest-facing words,
//   4. files it in /admin/ski as a suggestion and emails rmanager@.
// In suggest mode (the default) nothing reaches the public page until management presses Publish.
// Without ANTHROPIC_API_KEY, or if the model declines, code picks (codePick) and says so.

/** Two weeks out: far enough ahead to sell, near enough to see the snow coming. */
const HORIZON_DAYS = 15;
const FIRST_ARRIVAL_IN_DAYS = 1;
const MODEL = () => process.env.SKISTAY_MODEL || 'claude-opus-5-5';
const ALERT_TO = ['rmanager@riverranchlodge.com'];

/** Busy dates for 2026-27 where no package arrives or skis. Settings can add more (blockedDates). */
const HOLIDAYS = [
  ['2026-12-19', '2027-01-03'], // Christmas and New Year
  ['2027-01-15', '2027-01-18'], // MLK weekend
  ['2027-02-12', '2027-02-21'], // Presidents' week
  ['2027-03-26', '2027-04-04'], // spring break peak
] as const;

const DEFAULT_GROUPS: RoomGroup[] = [{ id: 'king', label: 'A king room', types: ['K', 'KVIEW', 'KDVIEW', 'GFK'] }];

type Extra = { roomGroups?: RoomGroup[]; arrivalWeekdays?: number[]; blockedDates?: string[]; packageIds?: Record<string, string> };

function expand(from: string, through: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= through; d = addDays(d, 1)) out.push(d);
  return out;
}

async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const k = i++;
      out[k] = await fn(items[k]);
    }
  }));
  return out;
}

/** Two-night windows from BookingCenter, one per arrival date. A window it couldn't answer is left out. */
export async function readWindows(today: string, days = HORIZON_DAYS): Promise<{ windows: StayWindow[]; failed: string[] }> {
  const starts = expand(addDays(today, FIRST_ARRIVAL_IN_DAYS), addDays(today, days));
  const failed: string[] = [];
  const got = await pool(starts, 3, async (d) => {
    const ask = liveAvailability({ checkIn: d, checkOut: addDays(d, 2), guests: 2 }, { fresh: true });
    if (!ask) throw new Error('BookingCenter is not set up (BOOKINGCENTER_API_URL, _KEY, _SITE_ID)');
    try {
      return toWindow(d, addDays(d, 2), await ask);
    } catch {
      failed.push(d);
      return null;
    }
  });
  return { windows: got.filter((w): w is StayWindow => w !== null), failed };
}

async function saveSnapshots(windows: StayWindow[]) {
  for (const w of windows) {
    const byType = Object.fromEntries(w.rooms.map((r) => [r.code, { open: r.open, total: r.total === null ? null : Math.round(r.total * 100) }]));
    await db().query(
      `insert into site_ski_snapshots (check_in, check_out, open_rooms, by_type, min_nights) values ($1, $2, $3, $4, $5)`,
      [w.checkIn, w.checkOut, w.rooms.reduce((s, r) => s + r.open, 0), byType, w.minNights],
    );
  }
}

type Decision = {
  action: 'suggest' | 'publish' | 'hold' | 'skipped' | 'error';
  input: unknown;
  hash: string;
  model?: string | null;
  output?: unknown;
  offerId?: string | null;
  error?: string | null;
};

async function record(d: Decision) {
  await db().query(
    `insert into site_ski_decisions (input_hash, model, input, output, action, offer_id, error) values ($1,$2,$3,$4,$5,$6,$7)`,
    [d.hash, d.model ?? null, d.input, d.output ?? null, d.action, d.offerId ?? null, d.error ?? null],
  );
}

// ---- The model's pick ------------------------------------------------------------------------

export type Pick = { candidateId: string | null; reason: string; title: string; blurb: string; by: 'model' | 'code' };

const SYSTEM = `You help a small riverside lodge in Tahoe City, California (19 rooms, a restaurant and bar on the Truckee River,
ten minutes from Palisades Tahoe) fill quiet midweek nights in ski season. The lodge holds a stock of Palisades Tahoe day
tickets it got for free, so every ticket sold is margin, but the stock is small and has to last the season.

You get the packages code has already approved: each is two nights for two in one room at the regular room rate, plus
two lift tickets at a set price, for one arrival date. Pick the one most worth offering now, or hold if none is worth
it (for example, the nights are only mildly quiet and the tickets would serve better later in the season).
Prefer the emptiest nights and the soonest dates that still leave a guest time to plan. Prefer the middle ticket price
unless the nights are very empty (lower) or barely below target (higher). The ski day's National Weather
Service forecast is evidence, when there is one: fresh snow and clear skies make a date easier to sell, strong
wind or a storm harder; null means beyond the forecast, which is unknown, not bad.

Write for a manager who will approve it with one tap:
- reason: one plain sentence on why this one, citing the numbers you were given.
Write for guests, in the lodge's voice (warm, a little rowdy, short; never salesy):
- title: under 60 characters, names the dates' weekday, e.g. "Ski Tuesday, sleep by the river".
- blurb: one or two sentences, under 160 characters.
Never state a total price, a saving, a discount or a comparison to the resort's prices; never mention promo codes,
partner codes, staff or anyone's name; never promise snow or weather.`;

function describe(c: Candidate, free: number | null, weather: string | null) {
  const day = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return {
    id: c.id,
    arrive: `${day[weekday(c.checkIn)]} ${c.checkIn}`,
    ski: `${day[weekday(c.skiDate)]} ${c.skiDate}`,
    leave: c.checkOut,
    room: c.roomLabel,
    roomsOfThisKindOpen: c.open,
    roomTotalForTwoNights: dollars(c.roomTotalCents),
    ticketPrice: dollars(c.ticketPriceCents),
    nightsOccupiedAtMost: c.occupiedAtMost,
    occupancyTarget: c.target,
    ticketsLeftForThatPeriod: free,
    skiDayWeather: weather,
  };
}

export async function modelPick(list: Candidate[], context: { today: string; sellableRooms: number; freeOn: (d: string) => number | null; weatherOn: (d: string) => string | null }): Promise<Pick & { raw?: unknown; model: string }> {
  const model = MODEL();
  const fallback = (why: string): Pick & { model: string } => {
    const p = codePick(list);
    const day = p ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][weekday(p.skiDate)] : '';
    return {
      candidateId: p?.id ?? null,
      reason: p ? `${why} Code picked the emptiest nights: at most ${Math.max(...p.occupiedAtMost)} of ${context.sellableRooms} rooms taken.` : why,
      title: p ? `Ski ${day}, sleep by the river` : '',
      blurb: p ? 'Two nights by the Truckee and two lift tickets waiting at the front desk. You bring the legs.' : '',
      by: 'code',
      model: 'code',
    };
  };
  if (!process.env.ANTHROPIC_API_KEY) return fallback('No ANTHROPIC_API_KEY, so no model ran.');

  const ids = list.map((c) => c.id);
  const schema = {
    type: 'object',
    properties: {
      decision: { type: 'string', enum: ['pick', 'hold'] },
      candidate_id: { type: 'string', enum: [...ids, 'none'] },
      reason: { type: 'string' },
      title: { type: 'string' },
      blurb: { type: 'string' },
    },
    required: ['decision', 'candidate_id', 'reason', 'title', 'blurb'],
    additionalProperties: false,
  };
  const client = new Anthropic();
  try {
    const res = await client.beta.messages.create({
      model,
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
      system: SYSTEM,
      messages: [{
        role: 'user',
        content: JSON.stringify({
          today: context.today,
          sellableRooms: context.sellableRooms,
          packages: list.map((c) => describe(c, context.freeOn(c.skiDate), context.weatherOn(c.skiDate))),
        }),
      }],
    });
    if (res.stop_reason === 'refusal') return fallback('The model declined.');
    const text = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
    const out = JSON.parse(text) as { decision: 'pick' | 'hold'; candidate_id: string; reason: string; title: string; blurb: string };
    const picked = out.decision === 'pick' && ids.includes(out.candidate_id) ? out.candidate_id : null;
    return {
      candidateId: picked,
      reason: clean(out.reason, 400),
      title: clean(out.title, 70),
      blurb: clean(out.blurb, 200),
      by: 'model',
      model: res.model,
      raw: out,
    };
  } catch (e) {
    if (e instanceof Anthropic.APIError) return fallback(`The model call failed (${e.status ?? 'no status'}).`);
    if (e instanceof SyntaxError) return fallback('The model answered in a shape code could not read.');
    throw e;
  }
}

/** Guest-facing words: one line, no codes or names slipping through, trimmed to length. */
function clean(s: string, max: number): string {
  const one = String(s ?? '').replace(/\s+/g, ' ').trim();
  return one.length > max ? `${one.slice(0, max - 1).trimEnd()}…` : one;
}

// ---- The run ---------------------------------------------------------------------------------

export type RunResult = { action: Decision['action']; note: string; offerId?: string | null };

function ticketsLast7Days(offers: { createdAt: Date; source: string; status: string; units: number; ticketsPerUnit: number }[], now: Date) {
  const since = now.getTime() - 7 * 86_400_000;
  return offers
    .filter((o) => o.source === 'evaluator' && o.status !== 'declined' && o.createdAt.getTime() >= since)
    .reduce((s, o) => s + o.units * o.ticketsPerUnit, 0);
}

export async function evaluate(opts: { now?: Date; force?: boolean } = {}): Promise<RunResult> {
  const now = opts.now ?? new Date();
  const today = todayInTahoe(now);
  await expireOffers(today);

  const state: SkiState = await getState();
  const s = state.settings as SkiState['settings'] & Extra;
  if (state.paused) {
    await record({ action: 'skipped', hash: 'paused', input: { today, why: 'paused' } });
    return { action: 'skipped', note: 'Ski & Stay is paused.' };
  }

  const { periods, balances } = await ledgerBalances();
  const offers = await listOffers(['suggested', 'live', 'ended', 'withdrawn', 'declined'], 200);
  const open = offers.filter((o) => o.status === 'suggested' || o.status === 'live');
  if (offers.some((o) => o.status === 'suggested')) {
    await record({ action: 'skipped', hash: 'waiting', input: { today, why: 'a suggestion is waiting' } });
    return { action: 'skipped', note: 'A suggestion is already waiting for a yes in /admin/ski.' };
  }

  const units = Math.max(1, Math.min(s.unitsPerRelease, s.maxUnitsPerRelease));
  const used = ticketsLast7Days(offers, now);
  if (used + units * 2 > s.maxNewTicketsPer7Days) {
    await record({ action: 'skipped', hash: 'weekly-cap', input: { today, used, cap: s.maxNewTicketsPer7Days } });
    return { action: 'skipped', note: `This week's cap is reached (${used} of ${s.maxNewTicketsPer7Days} tickets offered).` };
  }

  const { windows, failed } = await readWindows(today);
  await saveSnapshots(windows);
  const target = occupancyTarget(s.sellableRooms, s.targetShare);
  const blocked = new Set<string>([...HOLIDAYS.flatMap(([a, b]) => expand(a, b)), ...(s.blockedDates ?? [])]);
  const taken = new Set(open.flatMap((o) => o.arrivals));
  const freeOn = (d: string) => {
    const p = periodFor(d, periods);
    return p ? balances[p.id]?.free ?? 0 : null;
  };
  const list = candidates(windows, s.roomGroups?.length ? s.roomGroups : DEFAULT_GROUPS, {
    sellableRooms: s.sellableRooms,
    target,
    arrivalWeekdays: s.arrivalWeekdays ?? [0, 1, 2, 3],
    ticketTiersCents: s.ticketTiersCents,
    minTicketCents: s.minTicketCents,
    units,
    freeTicketsOn: freeOn,
    taken,
    blocked,
  });

  const input = {
    today,
    target,
    sellableRooms: s.sellableRooms,
    failed,
    nights: nights(windows, s.sellableRooms, target),
    candidates: list.map((c) => c.id),
    free: Object.fromEntries(Object.entries(balances).map(([k, v]) => [k, v.free])),
  };
  const hash = createHash('sha256').update(JSON.stringify({ c: list, f: input.free })).digest('hex').slice(0, 32);

  if (!list.length) {
    await record({ action: 'hold', hash, input, output: { why: 'no candidates' } });
    return { action: 'hold', note: windows.length ? 'No quiet midweek nights with tickets to spare.' : 'BookingCenter gave no answers.' };
  }

  // The same picture as a recent run gets the same answer: don't ask (or email) twice.
  if (!opts.force) {
    const { rows } = await db().query<{ n: number }>(
      `select count(*)::int as n from site_ski_decisions where input_hash = $1 and created_at > now() - interval '24 hours'`, [hash],
    );
    if (rows[0].n > 0) {
      await record({ action: 'skipped', hash, input: { today, why: 'same as a run in the last day' } });
      return { action: 'skipped', note: 'Nothing changed since the last run.' };
    }
  }

  const forecast = await skiForecast(today).catch(() => null);
  const weatherOn = (d: string) => weatherNote(forecast?.days.find((x) => x.date === d));
  const pick = await modelPick(list, { today, sellableRooms: s.sellableRooms, freeOn, weatherOn });
  const chosen = list.find((c) => c.id === pick.candidateId);
  if (!chosen) {
    await record({ action: 'hold', hash, input, model: pick.model, output: pick });
    return { action: 'hold', note: `Hold: ${pick.reason}` };
  }

  const ttl = Math.max(1, s.offerTtlHours) * 3_600_000;
  const offerId = await createOffer({
    source: 'evaluator',
    title: pick.title || 'Ski & Stay: two nights, two lift tickets',
    blurb: pick.blurb || null,
    promo: s.promo,
    packageId: s.packageIds?.[chosen.group] ?? null,
    roomTypes: chosen.roomTypes,
    roomLabel: chosen.roomLabel,
    guestsPerRoom: 2,
    nights: 2,
    arrivals: [chosen.checkIn],
    units: chosen.units,
    ticketPriceCents: chosen.ticketPriceCents,
    roomTotalCents: chosen.roomTotalCents,
    reason: `${pick.by === 'model' ? '' : '[code pick] '}${pick.reason}`,
    endsAt: new Date(now.getTime() + ttl),
  }, 'evaluator');

  // Auto mode publishes only when settings name the MyPMS package for this room group (packageIds), so a
  // guest's button always lands on a package that exists. Otherwise it stays a suggestion.
  let action: Decision['action'] = 'suggest';
  if (state.mode === 'auto' && s.packageIds?.[chosen.group]) {
    await publishOffer(offerId, 'evaluator');
    action = 'publish';
  }
  await record({ action, hash, input: { ...input, weather: weatherOn(chosen.skiDate), forecastIssued: forecast?.issued ?? null }, model: pick.model, output: pick, offerId });
  await tell(chosen, pick, action, s.promo, weatherOn(chosen.skiDate)).catch((e) => console.error('ski mail:', e instanceof Error ? e.message : e));
  return { action, note: `${action === 'publish' ? 'Published' : 'Suggested'} ${chosen.id}.`, offerId };
}

async function tell(c: Candidate, p: Pick, action: Decision['action'], promo: string, weather: string | null) {
  if (!mailReady()) return;
  const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });
  const lines = [
    action === 'publish' ? 'Auto mode put this package on the website:' : 'A Ski & Stay package is waiting for a yes:',
    '',
    `${p.title}`,
    p.blurb,
    '',
    `Arrive ${day(c.checkIn)}, ski ${day(c.skiDate)}, leave ${day(c.checkOut)}.`,
    `${c.roomLabel} (${c.roomTypes.join(', ')}), ${c.open} open. Room ${dollars(c.roomTotalCents)} for two nights at the regular rate.`,
    `Tickets ${dollars(c.ticketPriceCents)} each, ${c.tickets} per package, up to ${c.units} package${c.units > 1 ? 's' : ''}.`,
    `Nights booked at most: ${c.occupiedAtMost.join(' and ')} of target ${c.target}.`,
    `Ski day forecast: ${weather ?? 'beyond the forecast'}.`,
    '',
    `Why: ${p.reason}${p.by === 'code' ? ' (code picked; no model ran)' : ''}`,
    '',
    `MyPMS needs a package on promo code ${promo} that covers these dates before guests can book it.`,
    `Publish or decline: ${SITE_URL}/admin/ski`,
  ];
  await sendStaffMail({ to: ALERT_TO, subject: `Ski & Stay: ${day(c.checkIn)} arrival, tickets ${dollars(c.ticketPriceCents)}`, text: lines.join('\n') });
}
