import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Lines } from '@/components/fl/Lines';
import { MenuView } from '@/components/menus/MenuView';
import { SiteHeader } from '@/components/SiteHeader';
import { TurkeyPlate } from '@/components/TurkeyPlate';
import { photos } from '@/content/photos';
import { business } from '@/content/site';
import { takeout } from '@/content/takeout';
import { previewOnline, previewPhase, turkeyPhase, turkeySale } from '@/content/turkey';
import { breadcrumbSchema, JsonLd } from '@/lib/schema';
import { listMenus, type Menu } from '@/lib/menus/store';

// Takeout and delivery, through Toast Online Ordering (content/takeout.ts). The old Popmenu /order address
// lands here. With ordering switched off in content/takeout.ts it goes back to "on its way" and out of Google.
// Around the leftover-Thanksgiving day (content/turkey.ts) it shows the turkey plate instead (the same section
// as /turkey), so it's worked out on every visit.
export const metadata: Metadata = {
  title: 'Takeout & Delivery',
  description: `Order River Ranch dinner online for takeout or delivery in Tahoe City, nightly from ${takeout.opensLabel}. Delivery from $${takeout.deliveryFrom}.`,
  alternates: { canonical: '/dine/menus/order' },
  robots: takeout.on ? undefined : { index: false, follow: true },
};

export const dynamic = 'force-dynamic';

export default async function OrderPage({ searchParams }: { searchParams?: { turkeyPreview?: string; turkeyOnline?: string } }) {
  const turkey = previewPhase(searchParams?.turkeyPreview) ?? turkeyPhase();
  const online = previewOnline(searchParams?.turkeyOnline) ?? turkeySale.onlineOrdering;
  const menu = takeout.on && turkey === 'off' ? ((await listMenus()).find((m) => m.slug === 'dinner') ?? null) : null;
  const dinner = menu ? withOnlinePrices(menu) : null;
  return (
    <>
      <JsonLd data={breadcrumbSchema('Takeout & delivery', '/dine/menus/order')} />
      <SiteHeader />
      {turkey !== 'off' ? <TurkeyPlate phase={turkey} online={online} /> : takeout.on ? <OrderNow dinner={dinner} /> : <ComingSoon />}
    </>
  );
}

/** The ordering page: the way in, how pickup and delivery work, the dinner menu from the menu editor (its
 *  prices match Toast's online menu, checked Dec 18 2026), and the way in again. Kids' meals, desserts and
 *  sides aren't repeated here: their site menus and Toast's disagreed on Dec 18 (kids $13 here, $12 on
 *  Toast; different desserts), so guests see those on Toast itself until management settles them. */
/** The dinner menu with the online prices and lines (content/takeout.ts `onlineItems`) in place of the dining room's. */
function withOnlinePrices(menu: Menu): Menu {
  return {
    ...menu,
    sections: menu.sections.map((s) => ({
      ...s,
      items: s.items.map((i) => {
        const online = takeout.onlineItems[i.dish.slug];
        if (!online) return i;
        return { ...i, prices: [{ label: null, price: online.price }], priceNote: null, description: online.description ?? i.description };
      }),
    })),
  };
}

function OrderNow({ dinner }: { dinner: Menu | null }) {
  const order = (
    <a href={takeout.orderUrl} className="btn">Order pickup or delivery</a>
  );
  return (
    <>
      <section className="section section--snow">
        <div className="container split">
          <div className="stack">
            <p className="label label--accent" data-reveal>Takeout &amp; delivery</p>
            <Lines as="h1" className="display-l" lines={['River Ranch,', <em key="w">to go.</em>]} />
            <p className="lede" data-reveal data-reveal-delay="150">
              Dinner off the river, ready for pickup or brought to your door. Order online nightly from {takeout.opensLabel}.
            </p>
            <div className="btn-row" data-reveal data-reveal-delay="250">
              {order}
              <a href={`tel:${business.phoneE164}`} className="btn btn--ghost">Call {business.phone}</a>
            </div>
          </div>
          <figure className="frame frame--tall frame--arch" style={{ width: '100%', maxWidth: 480, justifySelf: 'center' }} data-reveal="clip">
            <Image src={photos.scallops.src} alt={photos.scallops.alt} fill priority sizes="(max-width: 860px) 100vw, 45vw" />
          </figure>
        </div>
      </section>

      <section className="section section--frost" aria-labelledby="how-h">
        <div className="container stack" style={{ gap: 28 }}>
          <div className="stack">
            <p className="label label--accent" data-reveal>How it works</p>
            <Lines as="h2" id="how-h" className="display-m" lines={['Pickup or delivery,', <em key="w">your call.</em>]} />
          </div>
          <dl className="facts" style={{ marginTop: 16 }} data-reveal data-reveal-delay="150">
            <div>
              <dt>Pickup</dt>
              <dd>Order online and grab it at the restaurant, 2285 River Road. Toast tells you when it’ll be ready.</dd>
            </div>
            <div>
              <dt>Delivery</dt>
              <dd>Brought to your door. Delivery from ${takeout.deliveryFrom} within 6 miles, a little more past that.</dd>
            </div>
            <div>
              <dt>When</dt>
              <dd>Online orders open nightly at {takeout.opensLabel}, while the kitchen’s cooking dinner.</dd>
            </div>
            <div>
              <dt>Points</dt>
              <dd>
                River Ranch Rewards members earn a point for every dollar, online orders too. <Link href="/loyalty-and-gift-cards">How to sign up</Link>.
              </dd>
            </div>
          </dl>
          <p className="small" data-reveal data-reveal-delay="200">{takeout.finePrint} Questions? Call {business.phone}.</p>
        </div>
      </section>

      {dinner && (
        <section className="section section--snow" aria-labelledby="togo-menu-h">
          <div className="container stack" style={{ gap: 28 }}>
            <div className="stack">
              <p className="label label--accent" data-reveal>The to-go menu</p>
              <Lines as="h2" id="togo-menu-h" className="display-m" lines={['Tonight’s dinner,', <em key="w">packed up.</em>]} />
              <p data-reveal data-reveal-delay="150">The order page always has tonight’s menu as it stands, so anything sold out can’t be ordered. Kids’ meals, desserts and sides are there too.</p>
            </div>
            <div data-reveal="fade">
              <MenuView menu={dinner} />
            </div>
            <div className="btn-row" data-reveal>{order}</div>
          </div>
        </section>
      )}

      <section className="section section--dark" aria-labelledby="hungry-h">
        <div className="container container--narrow center stack">
          <Lines as="h2" id="hungry-h" className="display-m" lines={['Hungry yet?', <em key="w">We’re cooking.</em>]} />
          <div className="btn-row" style={{ justifyContent: 'center' }} data-reveal data-reveal-delay="150">
            {order}
            <Link href="/dine/menus" className="btn btn--ghost">All the menus</Link>
          </div>
        </div>
      </section>
    </>
  );
}

function ComingSoon() {
  return (
    <section className="section section--snow">
      <div className="container split">
        <div className="stack">
          <p className="label label--accent" data-reveal>Order online</p>
          <Lines as="h1" className="display-l" lines={['Online ordering', <em key="w">is on its way.</em>]} />
          <p className="lede" data-reveal data-reveal-delay="150">It isn’t ready yet. Until it is, every menu is here, and there’s a table by the river with your name on it.</p>
          <p className="placeholder" data-reveal data-reveal-delay="200">[One line about takeout: can guests call in an order today?]</p>
          <div className="btn-row" data-reveal data-reveal-delay="300">
            <Link href="/dine/menus" className="btn">See the menus</Link>
            <a href={`tel:${business.phoneE164}`} className="btn btn--ghost">{business.phone}</a>
          </div>
        </div>
        <figure className="frame frame--tall frame--arch" style={{ width: '100%', maxWidth: 480, justifySelf: 'center' }} data-reveal="clip">
          <Image src={photos.scallops.src} alt={photos.scallops.alt} fill priority sizes="(max-width: 860px) 100vw, 45vw" />
        </figure>
      </div>
    </section>
  );
}

