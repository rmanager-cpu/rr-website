import { Analytics } from '@vercel/analytics/next';
import { CameFrom } from '@/components/CameFrom';
import { Motion } from '@/components/fl/Motion';
import { SeasonWash } from '@/components/SeasonWash';
import { SiteFooter } from '@/components/SiteFooter';
import { PrimeRibBar } from '@/components/PrimeRibBar';
import { SkiBanner } from '@/components/SkiBanner';
import { TakeoutBar } from '@/components/TakeoutBar';
import { HolidayMenuBar } from '@/components/HolidayMenuBar';
import { TurkeyBar } from '@/components/TurkeyBar';

/** Public pages: main content, the Fireside footer and the scroll motion. SeasonWash renders only on
 *  the home page (the faded Palisades photo the hero's morning fades into). Staff pages under /admin
 *  have their own layout. Vercel Web Analytics counts visits to these pages only (no cookies; staff pages
 *  aren't counted); its numbers are on the river-ranch-site project's Analytics tab in Vercel. CameFrom notes the
 *  ad, email, post or flyer behind a visit, and loads Google's tag for Google ad visitors only.
 *  TurkeyBar is the leftover-Thanksgiving strip (content/turkey.ts); it shows only around the sale day.
 *  SkiBanner is the Ski & Stay deal strip: only while a deal is live and management has it on (/admin/ski).
 *  TakeoutBar is the small "we deliver" strip (content/takeout.ts, off while `bar` is false); it steps aside for
 *  a bottom ski bar. HolidayMenuBar points to a holiday menu (content/holiday-menus.ts) through its last day,
 *  and steps aside for a bottom ski bar too. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SeasonWash />
      <main id="main">{children}</main>
      <SiteFooter />
      <TurkeyBar />
      <PrimeRibBar />
      <SkiBanner />
      <TakeoutBar />
      <HolidayMenuBar />
      <Motion />
      <CameFrom />
      <Analytics />
    </>
  );
}
