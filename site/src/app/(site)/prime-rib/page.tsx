import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PrimeRibPlate } from '@/components/PrimeRibPlate';
import { SiteHeader } from '@/components/SiteHeader';
import { photos } from '@/content/photos';
import { business, SITE_URL } from '@/content/site';
import { previewPrimeRib, primeRib, primeRibState } from '@/content/prime-rib';

// Thursday Night Carve (content/prime-rib.ts), the page the ad and email link to. Temporary: kept out of
// Google, and after the last night it sends visitors to the menus. Worked out on every visit.
const description = `Thursday Night Carve at River Ranch in Tahoe City: slow-roasted prime rib, $${primeRib.price}, 5–9 PM until it’s gone. Dine in, takeout or delivery.`;

export const metadata: Metadata = {
  title: 'Thursday Night Carve: Prime Rib',
  description,
  alternates: { canonical: '/prime-rib' },
  robots: { index: false, follow: true },
  openGraph: {
    type: 'website',
    siteName: business.name,
    locale: 'en_US',
    url: `${SITE_URL}/prime-rib`,
    title: 'Thursday Night Carve · River Ranch',
    description,
    images: [{ url: photos.fireplaceRoom.src, width: photos.fireplaceRoom.width, height: photos.fireplaceRoom.height, alt: photos.fireplaceRoom.alt }],
  },
};

export const dynamic = 'force-dynamic';

export default function PrimeRibPage({ searchParams }: { searchParams?: { primeRibPreview?: string } }) {
  const state = primeRibState();
  const phase = previewPrimeRib(searchParams?.primeRibPreview) ?? state.phase;
  const night = state.night ?? primeRib.nights[primeRib.nights.length - 1];
  if (phase === 'off') redirect('/dine/menus');
  return (
    <>
      <SiteHeader />
      <PrimeRibPlate phase={phase} night={night} />
    </>
  );
}
