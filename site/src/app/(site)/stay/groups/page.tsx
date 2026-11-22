import type { Metadata } from 'next';
import Image from 'next/image';
import { SiteHeader } from '@/components/SiteHeader';
import { Lines } from '@/components/fl/Lines';
import { photos } from '@/content/photos';
import { business } from '@/content/site';
import { breadcrumbSchema, JsonLd } from '@/lib/schema';
import { GroupBuilder } from './GroupBuilder';
import '../stay.css';
import './groups.css';

// Draft copy for review (2026-11-21): management hasn't written this page yet.

export const metadata: Metadata = {
  title: 'Group Stays on the Truckee River',
  description: 'Bring the whole crew to River Ranch in Tahoe City: see which rooms are open for your whole stay, what they cost, and book them together.',
  alternates: { canonical: '/stay/groups' },
};

const GOOD_TO_KNOW = [
  { title: 'One deposit per room', line: 'Each room takes one night plus tax when you book. The rest is due at the lodge.' },
  { title: 'Nothing held until you book', line: 'Prices and rooms are live, but another guest can still book first. Don’t sit on it.' },
  { title: 'Minimum stays', line: 'Busy weekends and holidays need two or three nights. We’ll tell you when.' },
  { title: 'The whole lodge?', line: `All ${business.rooms} rooms, a wedding block, a team retreat: call the front desk and we’ll build it with you.` },
];

export default function GroupsPage() {
  return (
    <>
      <JsonLd data={breadcrumbSchema('Groups', '/stay/groups')} />
      <SiteHeader variant="overlay" />

      <section className="page-hero page-hero--short sty-hero--groups">
        <div className="page-hero__media">
          <Image src={photos.snowyRiverLodge.src} alt={photos.snowyRiverLodge.alt} fill priority sizes="100vw" data-parallax="0.15" />
        </div>
        <div className="page-hero__inner container">
          <p className="label label--accent">Group stays</p>
          <Lines as="h1" className="display-l" lines={['Bring the', <em key="c">whole crew.</em>]} />
          <p className="lede" data-reveal data-reveal-delay="300">Ski trip, reunion, wedding weekend. See what’s open for every night of it, then book the rooms together.</p>
          <div className="btn-row" data-reveal data-reveal-delay="450">
            <a href="#builder" className="btn">Build your group</a>
          </div>
        </div>
      </section>

      <section className="section section--dark" id="builder" aria-labelledby="builder-h">
        <div className="container">
          <div className="section-head">
            <p className="label label--accent" data-reveal>Live from the front desk</p>
            <Lines id="builder-h" className="display-l" lines={['How many', <>rooms, <em>how many nights?</em></>]} />
            <p className="lede" data-reveal data-reveal-delay="150">Every room open for your whole stay, with real prices. Adjust the mix, then book.</p>
          </div>
          <GroupBuilder />
        </div>
      </section>

      <section className="section section--snow" aria-labelledby="know-h">
        <div className="container">
          <div className="section-head">
            <p className="label label--accent" data-reveal>Good to know</p>
            <Lines id="know-h" className="display-l" lines={['Before you', <em key="b">book.</em>]} />
          </div>
          <ul className="rows gb-know">
            {GOOD_TO_KNOW.map((k, i) => (
              <li key={k.title} data-reveal data-reveal-delay={String(i * 80)}>
                <span className="row__title">{k.title}</span>
                <span className="row__meta">{k.line}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>
    </>
  );
}
