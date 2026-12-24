// Structured data (schema.org JSON-LD): tells Google and AI tools the facts directly — this is a
// lodge with a restaurant, here are the address, phone, hours, menu and reservation links.
import { business, holidayHours, hours, sectionFor, SITE_URL } from '@/content/site';
import { photos } from '@/content/photos';
import { takeout } from '@/content/takeout';
import { todayInTahoe } from '@/lib/events/recurrence';

const address = {
  '@type': 'PostalAddress',
  streetAddress: business.address.street,
  addressLocality: business.address.city,
  addressRegion: business.address.region,
  postalCode: business.address.postalCode,
  addressCountry: business.address.country,
};

const geo = { '@type': 'GeoCoordinates', latitude: business.geo.latitude, longitude: business.geo.longitude };

const abs = (path: string) => new URL(path, SITE_URL).toString();

/** The three things guests (and the assistants booking for them) come to do: reserve a table, order takeout or
 *  delivery, book a room. Search engines and AI tools read these as the ways to act on the listing. */
const reserveTableAction = {
  '@type': 'ReserveAction',
  name: 'Reserve a table',
  target: { '@type': 'EntryPoint', urlTemplate: business.links.reserveTable, actionPlatform: ['https://schema.org/DesktopWebPlatform', 'https://schema.org/MobileWebPlatform'] },
  result: { '@type': 'FoodEstablishmentReservation', name: 'Table at River Ranch' },
};
const orderAction = {
  '@type': 'OrderAction',
  name: 'Order takeout or delivery',
  target: { '@type': 'EntryPoint', urlTemplate: abs('/dine/menus/order'), actionPlatform: ['https://schema.org/DesktopWebPlatform', 'https://schema.org/MobileWebPlatform'] },
  deliveryMethod: ['http://purl.org/goodrelations/v1#DeliveryModePickUp', 'http://purl.org/goodrelations/v1#DeliveryModeOwnFleet'],
};
const bookRoomAction = {
  '@type': 'ReserveAction',
  name: 'Book a room',
  target: { '@type': 'EntryPoint', urlTemplate: abs(business.links.bookRoom), actionPlatform: ['https://schema.org/DesktopWebPlatform', 'https://schema.org/MobileWebPlatform'] },
  result: { '@type': 'LodgingReservation', name: 'Room at River Ranch Lodge' },
};

function openingHours() {
  return Object.values(hours).map((h) => ({
    '@type': 'OpeningHoursSpecification',
    name: h.label,
    dayOfWeek: h.dayList.map((d) => `https://schema.org/${d}`),
    opens: h.opens,
    closes: h.closes,
  }));
}

/** The next time each dinner-only holiday comes around, so Google doesn't give the regular hours that day. */
function holidayOpeningHours() {
  const today = todayInTahoe();
  const year = Number(today.slice(0, 4));
  return holidayHours.monthDays
    .map((md) => (`${year}-${md}` >= today ? `${year}-${md}` : `${year + 1}-${md}`))
    .sort()
    .map((date) => ({ '@type': 'OpeningHoursSpecification', name: holidayHours.line, validFrom: date, validThrough: date, opens: holidayHours.opens, closes: holidayHours.closes }));
}

/** The lodge, with the restaurant inside it. Goes on every page (root layout). */
export function organizationSchema() {
  const restaurant = {
    '@type': 'Restaurant',
    '@id': `${SITE_URL}/#restaurant`,
    name: business.name,
    url: abs('/dine'),
    telephone: business.phoneE164,
    address,
    geo,
    hasMap: business.google.maps,
    servesCuisine: ['American', 'Steakhouse', 'Seafood'],
    priceRange: '$$$',
    acceptsReservations: business.links.reserveTable,
    menu: abs('/dine/menus'),
    hasMenu: ['dinner', 'happy-hour', 'weekend-breakfast', 'weekend-lunch', 'wine-list'].map((s) => abs(`/dine/menus/${s}`)),
    openingHoursSpecification: openingHours(),
    specialOpeningHoursSpecification: holidayOpeningHours(),
    image: [abs(photos.fireplaceRoom.src), abs(photos.roundBar.src)],
    sameAs: [business.google.maps, business.links.reserveTable],
    potentialAction: takeout.on ? [reserveTableAction, orderAction] : [reserveTableAction],
  };
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': ['LodgingBusiness', 'Hotel'],
        '@id': `${SITE_URL}/#lodge`,
        name: business.name,
        alternateName: business.shortName,
        url: SITE_URL,
        telephone: business.phoneE164,
        email: business.email.lodge,
        address,
        geo,
        hasMap: business.google.maps,
        numberOfRooms: business.rooms,
        checkinTime: '15:00',
        checkoutTime: '11:00',
        petsAllowed: true,
        image: [abs(photos.heroDay.src), abs(photos.balconySnowyRiver.src), abs(photos.heroDusk.src)],
        sameAs: [business.google.maps, business.social.facebook, business.social.instagram],
        containsPlace: { '@id': `${SITE_URL}/#restaurant` },
        potentialAction: bookRoomAction,
      },
      restaurant,
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        url: SITE_URL,
        name: business.name,
      },
    ],
  };
}

/** Breadcrumbs for an inner page (Home › Page). */
/** Home › section › tab › page, worked out from the path, so every page nests under its section. */
export function breadcrumbSchema(name: string, path: string) {
  const trail = [{ name: 'Home', item: SITE_URL }];
  const section = sectionFor(path);
  if (section && section.href !== path) {
    trail.push({ name: section.label, item: abs(section.href) });
    const tab = section.tabs.find((t) => path.startsWith(`${t.href}/`));
    if (tab) trail.push({ name: tab.label, item: abs(tab.href) });
  }
  trail.push({ name, item: abs(path) });
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((t, i) => ({ '@type': 'ListItem', position: i + 1, ...t })),
  };
}

/**
 * Events Google may show as event rich results. Promotions (happy hour, nightly specials) and holidays
 * are deliberately left out: Google's event guidelines say not to mark up promotions as events, and
 * doing so risks a manual penalty. Those stay in openingHoursSpecification / on their pages instead.
 */
export const MARKABLE_EVENT_CATEGORIES = new Set(['music', 'community', 'special', 'off-site']);

export function eventSchema(e: {
  title: string;
  slug: string;
  date: string;
  startTime: string | null;
  endTime: string | null;
  description: string | null;
  image: string | null;
  offsite: boolean;
  location: string | null;
  ticketUrl: string | null;
}) {
  const at = (t: string | null) => (t ? `${e.date}T${t}:00` : e.date);
  const place = e.offsite
    ? { '@type': 'Place', name: e.location ?? 'Off-site', address: e.location ?? undefined }
    : { '@type': 'Place', name: business.name, address };
  return {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: e.title,
    url: abs(`/dine/happening/${e.slug}`),
    startDate: at(e.startTime),
    ...(e.endTime ? { endDate: at(e.endTime === '23:59' ? '23:59' : e.endTime) } : {}),
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: place,
    ...(e.description ? { description: e.description } : {}),
    image: [abs(e.image ?? photos.heroDusk.src)],
    organizer: { '@type': 'Organization', name: business.name, url: SITE_URL },
    ...(e.ticketUrl ? { offers: { '@type': 'Offer', url: e.ticketUrl, availability: 'https://schema.org/InStock' } } : {}),
  };
}

/** One menu as schema.org Menu → MenuSection → MenuItem, each price an Offer (sizes kept). */
export function menuSchema(m: {
  slug: string;
  name: string;
  sections: { name: string; items: { hidden: boolean; description: string | null; prices: SchemaPrice[]; dish: SchemaDish }[] }[];
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Menu',
    '@id': `${SITE_URL}/dine/menus/${m.slug}#menu`,
    name: `${m.name} · ${business.shortName}`,
    url: abs(`/dine/menus/${m.slug}`),
    inLanguage: 'en-US',
    hasMenuSection: m.sections.map((s) => ({
      '@type': 'MenuSection',
      name: s.name,
      hasMenuItem: s.items
        .filter((i) => !i.hidden)
        .map((i) => {
          const d = i.description ?? i.dish.description;
          const page = dishPagePath(i.dish);
          return {
            '@type': 'MenuItem',
            ...(page ? { '@id': `${abs(page)}#dish`, url: abs(page) } : {}),
            name: i.dish.name,
            ...(d ? { description: d } : {}),
            ...itemOffers(i.prices),
            ...itemDiets(i.dish.tags),
          };
        }),
    })),
  };
}

type SchemaDish = { name: string; description: string | null; tags: string[]; slug?: string; signature?: boolean; story?: string | null; photo?: string | null };
type SchemaPrice = { label: string | null; price: number };
const DIET: Record<string, string> = { GF: 'https://schema.org/GlutenFreeDiet', V: 'https://schema.org/VegetarianDiet', VG: 'https://schema.org/VeganDiet' };
const itemDiets = (tags: string[]) => {
  const diets = tags.filter((t) => DIET[t]).map((t) => DIET[t]);
  return diets.length ? { suitableForDiet: diets } : {};
};
const itemOffers = (prices: SchemaPrice[]) =>
  prices.length ? { offers: prices.filter((p) => typeof p.price === 'number').map((p) => ({ '@type': 'Offer', price: p.price.toFixed(2), priceCurrency: 'USD', ...(p.label ? { name: p.label } : {}) })) } : {};
/** Same rule as dishHasPage in lib/menus/store: marked signature, with a story. */
const dishPagePath = (d: SchemaDish) => (d.slug && d.signature && d.story?.trim() ? `/dine/menus/dishes/${d.slug}` : null);

/** A signature dish's own page: the dish as a MenuItem, with the same @id its menus point at. */
export function dishSchema(d: SchemaDish & { slug: string }, prices: SchemaPrice[], description: string) {
  const path = `/dine/menus/dishes/${d.slug}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'MenuItem',
    '@id': `${abs(path)}#dish`,
    url: abs(path),
    name: d.name,
    description,
    ...(d.photo ? { image: [abs(d.photo)] } : {}),
    ...itemOffers(prices),
    ...itemDiets(d.tags),
  };
}

export function JsonLd({ data }: { data: object }) {
  // eslint-disable-next-line react/no-danger
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}
