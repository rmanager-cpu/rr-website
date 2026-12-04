import type { Forecast, ForecastDay } from '@/lib/skistay/forecast';

// Fifteen days of weather under the Ski & Stay offer: Ward Peak (top of Alpine's Summit chair) and the lodge. NWS grid data only: days past the grid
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

/** "4″ new" when at least an inch fell overnight (the conservative count), else null. */
const newSnow = (w: ForecastDay['ward']) => (w?.night && w.night.low >= 1 ? `${w.night.low}″ new` : null);

function Day({ d, ski }: { d: ForecastDay; ski: boolean }) {
  const { wd, md } = label(d.date);
  const windy = (d.ward?.gustMax ?? 0) >= 30;
  return (
    <li className={`sty-wx-day${ski ? ' is-ski' : ''}${d.beyond ? ' is-beyond' : ''}`}>
      <span className="sty-wx-date"><b>{wd}</b> {md}</span>
      {d.beyond ? (
        <span className="sty-wx-note">Beyond forecast</span>
      ) : (
        <>
          {d.bluebird && <span className="sty-wx-badge">Bluebird</span>}
          <span className="sty-wx-where">Upper mountain</span>
          {newSnow(d.ward) && <span className="sty-wx-snow">{newSnow(d.ward)}</span>}
          <span className="sty-wx-note">{sky(d.ward?.skyMax ?? null) ?? '—'}{windy ? ', windy' : ''}</span>
          <span className="sty-wx-where">Lodge</span>
          {newSnow(d.lodge) && <span className="sty-wx-snow">{newSnow(d.lodge)}</span>}
          <span className="sty-wx-note">{sky(d.lodge?.skyMax ?? null) ?? '—'}</span>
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
  const { lodge, ward } = forecast.elevations;
  return (
    <div className="sty-wx" data-reveal>
      <h3 className="label">Upper mountain and lodge forecast, next 15 days</h3>
      <ol className="sty-wx-days">
        {forecast.days.map((d) => <Day key={d.date} d={d} ski={skiDays.has(d.date)} />)}
      </ol>
      <p className="sty-ski-fine">
        New snow is what falls 6 PM to 6 AM before a ski day, counted conservatively. Upper mountain forecast: the National
        Weather Service grid over Ward Peak{ward ? ` (${ward.toLocaleString()} ft)` : ''}. Lodge forecast: the same at River Ranch{lodge ? ` (${lodge.toLocaleString()} ft)` : ''}
        {issued ? `, issued ${issued}` : ''}. Forecasts change; the package doesn&apos;t depend on the weather.
      </p>
    </div>
  );
}
