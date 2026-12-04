import type { Forecast, ForecastDay } from '@/lib/skistay/forecast';

// Fifteen days of weather under the Ski & Stay offer. Each day says where it comes from: "NWS" (the
// National Weather Service forecast, upper mountain and lodge) or "NOAA GFS" (the long-range model, one line
// for the area). Nothing is filled in where neither has data. Ski days on the live offer are marked.

const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const label = (d: string) => {
  const [y, m, dd] = d.split('-').map(Number);
  return { wd: SHORT[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()], md: `${MON[m - 1]} ${dd}` };
};
const sky = (pct: number | null) => (pct === null ? '—' : pct <= 30 ? 'Clear' : pct <= 70 ? 'Some cloud' : 'Cloudy');
const SKY = { clear: 'Clear', some: 'Some cloud', cloudy: 'Cloudy' } as const;
const KIND = { snow: 'Snow likely', mix: 'Rain or mix', dry: 'Dry' } as const;

/** "4″ new" when at least an inch fell overnight (the conservative count), else null. */
const newSnow = (w: ForecastDay['ward']) => (w?.night && w.night.low >= 1 ? `${w.night.low}″ new` : null);

function Day({ d, ski }: { d: ForecastDay; ski: boolean }) {
  const { wd, md } = label(d.date);
  return (
    <li className={`sty-wx-day${ski ? ' is-ski' : ''}${d.source === 'gfs' ? ' is-gfs' : ''}${d.beyond ? ' is-beyond' : ''}`}>
      <span className="sty-wx-date"><b>{wd}</b> {md}</span>
      {d.source === 'nws' && (
        <>
          {d.bluebird && <span className="sty-wx-badge">Bluebird</span>}
          <span className="sty-wx-where">Upper mountain</span>
          {newSnow(d.ward) && <span className="sty-wx-snow">{newSnow(d.ward)}</span>}
          <span className="sty-wx-note">{sky(d.ward?.skyMax ?? null)}{(d.ward?.gustMax ?? 0) >= 30 ? ', windy' : ''}</span>
          <span className="sty-wx-where">Lodge</span>
          {newSnow(d.lodge) && <span className="sty-wx-snow">{newSnow(d.lodge)}</span>}
          <span className="sty-wx-note">{sky(d.lodge?.skyMax ?? null)}</span>
        </>
      )}
      {d.source === 'gfs' && d.outlook && (
        <>
          <span className="sty-wx-note"><b>{KIND[d.outlook.kind]}</b></span>
          {d.outlook.sky && <span className="sty-wx-note">{SKY[d.outlook.sky]}</span>}
        </>
      )}
      {d.beyond && <span className="sty-wx-note">No forecast yet</span>}
      {ski && <span className="sty-wx-ski">Ski day</span>}
      {d.source && <span className="sty-wx-src">{d.source === 'nws' ? 'NWS' : 'NOAA GFS'}</span>}
    </li>
  );
}

export function SkiForecastStrip({ forecast, skiDays }: { forecast: Forecast; skiDays: Set<string> }) {
  const { lodge, ward } = forecast.elevations;
  const hasNws = forecast.days.some((d) => d.source === 'nws');
  const hasGfs = forecast.days.some((d) => d.source === 'gfs');
  return (
    <div className="sty-wx" data-reveal>
      <h3 className="label">Weather, next 15 days</h3>
      <ol className="sty-wx-days">
        {forecast.days.map((d) => <Day key={d.date} d={d} ski={skiDays.has(d.date)} />)}
      </ol>
      <p className="sty-ski-fine">
        {hasNws && <>NWS: National Weather Service forecast for Ward Peak{ward ? ` (${ward.toLocaleString()} ft)` : ''} and the lodge{lodge ? ` (${lodge.toLocaleString()} ft)` : ''}. </>}
        {hasGfs && <>NOAA GFS: long-range model for the area. </>}
        We aren&apos;t God and can&apos;t promise weather. The further out you look, the more it can change.
      </p>
    </div>
  );
}
