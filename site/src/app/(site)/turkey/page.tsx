import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SiteHeader } from '@/components/SiteHeader';
import { TurkeyPlate } from '@/components/TurkeyPlate';
import { photos } from '@/content/photos';
import { business, SITE_URL } from '@/content/site';
import { clockLabel, previewOnline, previewPhase, turkeyPhase, turkeySale } from '@/content/turkey';
import { turkeySwitches } from '@/lib/turkey-live';

// The leftover-Thanksgiving special (content/turkey.ts) on a page of its own, for the home page band, the
// bar along the bottom and the posts to link to. Temporary: kept out of Google, and once the sale is over
// (or sold out) it sends visitors to the menus instead. Worked out on every visit, with the day's switches
// (lib/turkey-live.ts), so "Order online" appears at opening time once online ordering is switched on.
const description = `Leftover Thanksgiving plates at River Ranch in Tahoe City: ${turkeySale.plate}, from ${clockLabel(turkeySale.opensAt)} until they’re gone.`;

export const metadata: Metadata = {
  title: 'Leftover Thanksgiving Plates',
  description,
  alternates: { canonical: '/turkey' },
  robots: { index: false, follow: true },
  openGraph: {
    type: 'website',
    siteName: business.name,
    locale: 'en_US',
    url: `${SITE_URL}/turkey`,
    title: 'Thanksgiving, one more time · River Ranch',
    description,
    images: [{ url: photos.thanksgivingPlate.src, width: photos.thanksgivingPlate.width, height: photos.thanksgivingPlate.height, alt: photos.thanksgivingPlate.alt }],
  },
};

export const dynamic = 'force-dynamic';

export default async function TurkeyPage({ searchParams }: { searchParams?: { turkeyPreview?: string; turkeyOnline?: string } }) {
  const switches = await turkeySwitches();
  const phase = previewPhase(searchParams?.turkeyPreview) ?? turkeyPhase(new Date(), switches.soldOut);
  if (phase === 'off') redirect('/dine/menus');
  return (
    <>
      <SiteHeader />
      <TurkeyPlate phase={phase} online={previewOnline(searchParams?.turkeyOnline) ?? switches.online} />
    </>
  );
}
