// The holiday menu card on the home page hero (components/home/HomeHero.tsx). It shows while at least one
// menu listed here is public, meaning switched on in /admin and not past its "Show until" date, so it comes
// down by itself after the holidays. The first public menu in the list sets the label and the headline;
// every public one gets a button. `coming` adds a line for a menu still on its way and drops it once that
// menu is public.

type HolidayMenu = { slug: string; label: string; headline: string; em: string; button: string };

export const holidayHome: { menus: HolidayMenu[]; coming: { slug: string; line: string } | null } = {
  menus: [
    { slug: 'christmas-eve-day-dinner', label: 'Christmas Eve & Christmas Day', headline: 'Christmas dinner.', em: 'The menu’s up.', button: 'View the Christmas menu' },
    // Management, 2026-12-20: one menu for New Year's Eve and New Year's Day.
    { slug: 'new-years-eve-2026', label: 'New Year’s Eve & New Year’s Day', headline: 'Ring it in.', em: 'The menu’s up.', button: 'View the New Year’s menu' },
  ],
  coming: null,
};

// The bar along the bottom of every public page (components/HolidayMenuBar.tsx), in the delivery bar's place
// (management, 2026-12-29). It goes by the Tahoe date in the browser, so cached pages never need rebuilding:
// it shows until the end of `until` and comes down by itself. Keep `until` the same as the menu's "Show until"
// in /admin; null `holidayBar` turns it off.
export const holidayBar: { slug: string; title: string; days: [string, string]; until: string } | null = {
  slug: 'new-years-eve-2026',
  title: 'New Year’s dinner, three courses',
  /** The two days it's served, YYYY-MM-DD (dinner only, holidayHours in content/site.ts). */
  days: ['2026-12-31', '2027-01-01'],
  until: '2027-01-01',
};

export type HolidayCard = { label: string; headline: string; em: string; buttons: { href: string; label: string }[]; coming: string | null };

/** What the hero card shows, given the slugs of the menus that are public right now; null for no card. */
export function holidayCard(publicSlugs: Set<string>): HolidayCard | null {
  const live = holidayHome.menus.filter((m) => publicSlugs.has(m.slug));
  if (!live.length) return null;
  const coming = holidayHome.coming && !publicSlugs.has(holidayHome.coming.slug) ? holidayHome.coming.line : null;
  return {
    label: live[0].label,
    headline: live[0].headline,
    em: live[0].em,
    buttons: live.map((m) => ({ href: `/dine/menus/${m.slug}`, label: m.button })),
    coming,
  };
}
