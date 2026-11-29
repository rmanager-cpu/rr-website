import 'server-only';
import { fileSwitches, type TurkeySwitches } from '@/content/turkey';

// The leftover-Thanksgiving switches that may need flipping on the day without a build or a deploy: sold
// out, and whether Toast Online Ordering is ready (content/turkey.ts). They're read from Vercel Edge Config
// when one is connected to the project (the EDGE_CONFIG variable Vercel adds; items `turkeySoldOut` and
// `turkeyOnline`, each true or false). Without Edge Config, if it can't be reached, or for an item that
// isn't there, the values in content/turkey.ts apply. Sold out in the file always wins.
//
// Set-up, once, before the deploy that carries this: Vercel → Storage → Create Edge Config → connect it
// to the site project, then add the two items. Flipping an item later takes effect within a minute.

const TTL_MS = 15_000;
let cached: { at: number; value: TurkeySwitches } | null = null;

/** The Edge Config id and read token from its connection string, in either of Vercel's two forms. */
function parseConnection(conn: string): { id: string; token: string } | null {
  try {
    if (conn.startsWith('edge-config:')) {
      const q = new URLSearchParams(conn.slice('edge-config:'.length));
      const id = q.get('id');
      const token = q.get('token');
      return id && token ? { id, token } : null;
    }
    const url = new URL(conn);
    const id = url.pathname.split('/').filter(Boolean).pop();
    const token = url.searchParams.get('token');
    return id && token ? { id, token } : null;
  } catch {
    return null;
  }
}

export async function turkeySwitches(): Promise<TurkeySwitches> {
  const file = fileSwitches();
  const conn = process.env.EDGE_CONFIG ? parseConnection(process.env.EDGE_CONFIG) : null;
  if (!conn) return file;
  if (cached && Date.now() - cached.at < TTL_MS) return cached.value;
  let value = file;
  try {
    const res = await fetch(`https://edge-config.vercel.com/${conn.id}/items`, {
      headers: { Authorization: `Bearer ${conn.token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(2500),
    });
    if (res.ok) {
      const items = (await res.json()) as Record<string, unknown>;
      value = {
        soldOut: file.soldOut || items.turkeySoldOut === true,
        online: typeof items.turkeyOnline === 'boolean' ? items.turkeyOnline : file.online,
      };
    } else {
      console.error('turkey switches: Edge Config answered', res.status);
    }
  } catch (e) {
    console.error('turkey switches:', e instanceof Error ? e.message : e);
  }
  cached = { at: Date.now(), value };
  return value;
}
