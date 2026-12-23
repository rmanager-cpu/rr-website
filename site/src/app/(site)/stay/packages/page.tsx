import type { Metadata } from 'next';
import Image from 'next/image';
import { ApresSection } from '@/components/ApresSection';
import { SiteHeader } from '@/components/SiteHeader';
import { ShortStays } from '@/components/ShortStays';
import { shortStayArrivals } from '@/lib/bookingcenter/short-stays';
import { SkiStayOffers } from '@/components/SkiStayOffers';
import { Lines } from '@/components/fl/Lines';
import { homePhotos, photos } from '@/content/photos';
import { business, hours } from '@/content/site';
import { breadcrumbSchema, JsonLd } from '@/lib/schema';
import { StayBook } from '../StayBook';
import '../stay.css';

export const metadata: Metadata = {
  title: 'Ski & Stay Packages near Palisades Tahoe',
  description:
    'Ski & stay at the closest lodging to Palisades Tahoe’s Alpine Meadows base: rooms on the Truckee River, ski lockers, and happy hour at the round bar after the lifts close.',
  alternates: { canonical: '/stay/packages' },
};

// Live Ski & Stay offers come from the database: rebuilt at most every five minutes, and right away
// when staff publish or end one (the admin actions revalidate this page).
export const revalidate = 300;

export default async function PackagesPage() {
  // The Short stays button shows only while the section below has nights to list (the scan is cached).
  const shortStaysOpen = (await shortStayArrivals()).length > 0;
  return (
    <>
      <JsonLd data={breadcrumbSchema('Packages', '/stay/packages')} />
      <SiteHeader variant="overlay" />

      <section className="page-hero page-hero--short sty-hero--packages">
        <div className="page-hero__media">
          <Image src={photos.snowyRiverLodge.src} alt={photos.snowyRiverLodge.alt} fill priority sizes="100vw" data-parallax="0.15" />
        </div>
        <div className="page-hero__inner container">
          <p className="label label--accent">Packages</p>
          <Lines as="h1" className="display-l" lines={['Ski all day.', <>Sleep at <em>the Ranch.</em></>]} />
          <p className="lede" data-reveal data-reveal-delay="300">The closest lodging to Palisades Tahoe’s Alpine Meadows base, with the bar downstairs for after. Every guest gets our promo code for up to 40% off lift tickets.</p>
          <div className="btn-row" data-reveal data-reveal-delay="450">
            <a href="#book" className="btn">Book a room</a>
            {shortStaysOpen && <a href="#short-stays" className="btn btn--ghost">Short stays</a>}
            <a href="#ski-deal" className="btn btn--ghost">Ski &amp; Stay packages</a>
          </div>
        </div>
      </section>

      <SkiStayOffers />

      <ShortStays />

      <section className="section section--snow" id="ski-and-stay" aria-labelledby="ski-h">
        <div className="container split">
          <div className="stack-l">
            <div className="stack">
              <p className="label label--accent" data-reveal>Ski &amp; Stay</p>
              <Lines id="ski-h" className="display-l" lines={['Minutes from', <em key="l">the lifts.</em>]} />
              <p className="lede" data-reveal data-reveal-delay="150">
                We’re on the Truckee River between Tahoe City and the mountain, and <a className="text-link" href={business.links.palisades} rel="noopener">Palisades Tahoe</a> is minutes up the road.
              </p>
            </div>
            <dl className="facts" data-reveal data-reveal-delay="250">
              <div><dt>Ski lockers</dt><dd>In winter. Skis and boards stay out of the rooms.</dd></div>
              <div><dt>Breakfast</dt><dd>30% off for hotel guests, always. {hours.breakfast.days}, <span className="sty-nowrap">{hours.breakfast.time}</span></dd></div>
              <div><dt>Après</dt><dd>{hours.happyHour.label} {hours.happyHour.days}, <span className="sty-nowrap">{hours.happyHour.time}</span>, at the bar</dd></div>
              <div><dt>Dinner</dt><dd>{hours.dinner.days}, <span className="sty-nowrap">{hours.dinner.time}</span></dd></div>
            </dl>
          </div>
          <figure className="frame frame--tall" data-reveal="clip">
            <Image src={homePhotos.skiRoom.src} alt={homePhotos.skiRoom.alt} fill sizes="(max-width: 860px) 100vw, 600px" />
          </figure>
        </div>
      </section>

      <ApresSection
        eyebrow="After the lifts close"
        detail="Boots off, drinks up. At the round bar, dine-in, not on holidays."
      />

      <StayBook />
    </>
  );
}
