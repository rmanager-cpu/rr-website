import type { Forecast, ForecastDay } from '@/lib/skistay/forecast';

// Fifteen days of Palisades Tahoe weather under the Ski & Stay offer. NWS grid data only: days past the grid
// say "Beyond forecast", and nothing is filled in. Ski days on the live offer are marked.

const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const label = (d: string) => {
  const [y, m, dd] = d.split('-').map(Number);
  return { wd: SHORT[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()], md: `${MON[m - 1]} ${dd}` };
};

function sky(pct: number | null) {
  if (pct === null) return null;
  return pct <= 30 ? 'Clear' : pct <= 70 ? 'Some cloud' : 'Cloudy';
}

function Day({ d, ski }: { d: ForecastDay; ski: boolean }) {
  const { wd, md } = label(d.date);
  const up = d.upper ?? d.base;
  const snow = up?.night ? up.night.low : null;
  const windy = (d.upper?.gustMax ?? d.base?.gustMax ?? 0) >= 30;
  return (
    <li className={`sty-wx-day${ski ? ' is-ski' : ''}${d.beyond ? ' is-beyond' : ''}`}>
      <span className="sty-wx-date"><b>{wd}</b> {md}</span>
      {d.beyond ? (
        <span className="sty-wx-note">Beyond forecast</span>
      ) : (
        <>
          {d.bluebird && <span className="sty-wx-badge">Bluebird</span>}
          {snow !== null && snow >= 1 && <span className="sty-wx-snow">{snow}″ new</span>}
          <span className="sty-wx-note">{sky(up?.skyMax ?? null) ?? '—'}{windy ? ', windy up top' : ''}</span>
        </>
      )}
      {ski && <span className="sty-wx-ski">Ski day</span>}
    </li>
  );
}

export function SkiForecastStrip({ forecast, skiDays }: { forecast: Forecast; skiDays: Set<string> }) {
  const issued = forecast.issued
    ? new Date(forecast.issued).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
    : null;
  const { base, upper } = forecast.elevations;
  return (
    <div className="sty-wx" data-reveal>
      <h3 className="label">Alpine Meadows, next 15 days</h3>
      <ol className="sty-wx-days">
        {forecast.days.map((d) => <Day key={d.date} d={d} ski={skiDays.has(d.date)} />)}
      </ol>
      <p className="sty-ski-fine">
        New snow is what falls 6 PM to 6 AM before a ski day, counted conservatively, at Ward Peak. Forecast from the
        National Weather Service grid over Ward Peak{upper ? ` (${upper.toLocaleString()} ft)` : ''} and the Alpine base{base ? ` (${base.toLocaleString()} ft)` : ''}
        {issued ? `, issued ${issued}` : ''}. Forecasts change; the package doesn&apos;t depend on the weather.
      </p>
    </div>
  );
}
