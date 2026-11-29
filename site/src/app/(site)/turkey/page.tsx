import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SiteHeader } from '@/components/SiteHeader';
import { TurkeyPlate } from '@/components/TurkeyPlate';
import { photos } from '@/content/photos';
import { business, SITE_URL } from '@/content/site';
import { previewPhase, turkeyPhase } from '@/content/turkey';

// The leftover-Thanksgiving special (content/turkey.ts) on a page of its own, for the home page band, the
// bar along the bottom and the posts to link to. Temporary: kept out of Google, and once the sale is over
// (or sold out) it sends visitors to the menus instead. Worked out on every visit, so "Order online"
// appears at opening time.
const description =
  'Leftover Thanksgiving plates at River Ranch in Tahoe City: roast turkey and all the sides, from noon until they’re gone. Dine in, carryout or order online.';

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

export default function TurkeyPage({ searchParams }: { searchParams?: { turkeyPreview?: string } }) {
  const phase = previewPhase(searchParams?.turkeyPreview) ?? turkeyPhase();
  if (phase === 'off') redirect('/dine/menus');
  return (
    <>
      <SiteHeader />
      <TurkeyPlate phase={phase} />
    </>
  );
}
