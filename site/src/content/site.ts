// The facts about River Ranch, in one place. Every page, the footer and the structured data Google
// reads all come from here, so the name, address, phone and hours always match each other.
// (When the staff editor exists, these move to the Supabase hub and this file becomes the fallback.)

import { takeout } from './takeout';

export const SITE_URL = 'https://www.riverranchlodge.com';

export const business = {
  name: 'River Ranch Lodge & Restaurant',
  shortName: 'River Ranch',
  tagline: 'Lodge & Restaurant · Tahoe City',
  phone: '(530) 583-4264',
  phoneE164: '+15305834264',
  address: {
    street: '2285 River Road',
    city: 'Tahoe City',
    region: 'CA',
    postalCode: '96145',
    country: 'US',
  },
  email: {
    lodge: 'frontdesk@riverranchlodge.com',
    restaurant: 'info@riverranchlodge.com',
    events: 'events@riverranchlodge.com',
  },
  social: {
    facebook: 'https://www.facebook.com/riverranchlodge',
    instagram: 'https://www.instagram.com/riverranchlodge',
  },
  links: {
    // Restaurant reservations (OpenTable listing, restaurant id 27631).
    reserveTable: 'https://www.opentable.com/river-ranch-lodge-and-restaurant',
    // Our date picker, which hands off to BookingCenter with the dates applied (lib/bookingcenter.ts).
    bookRoom: '/stay#book',
    // The Wall lives on the History page itself (built in on 2026-11-12; the old separate app is retired).
    theWall: '/history#the-wall',
    // Toast: River Ranch Rewards (loyalty, live 2026-11-10) and restaurant eGift cards. Plain links,
    // never iframed: Toast's pages are meant to open on their own.
    rewards: 'https://www.toasttab.com/river-ranch-lodge-restaurant-2285-river-rd/rewardsLookup',
    buyGiftCard: 'https://order.toasttab.com/egiftcards/river-ranch-lodge-restaurant-2285-river-rd',
    giftCardBalance: 'https://www.toasttab.com/river-ranch-lodge-restaurant-2285-river-rd/findcard',
    palisades: 'https://www.palisadestahoe.com',
  },
  /** The Google Business Profile listing on Maps (its CID), read off Maps on 2026-12-23. The Visit page's
   *  map and the structured data point at it, so Google ties this site to that one listing. */
  google: {
    maps: 'https://maps.google.com/?cid=8539824107147621520',
    /** Google's own "write a review" link for the listing. Ask anyone, never for a reward (Google's rules). */
    review: 'https://g.page/r/CZD02Y7HjIN2EBE/review',
    /** Maps' own "Embed a map" for the listing, roadmap view. Needs no key and costs nothing. */
    embed:
      'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3410.6239372847053!2d-120.19535359999999!3d39.1857726!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x809bd785e7babfbd%3A0x76838cc78ed9f490!2sRiver%20Ranch%20Lodge%20%26%20Restaurant!5e0!3m2!1sen!2sus!4v1798084021026!5m2!1sen!2sus',
  },
  geo: { latitude: 39.1857726, longitude: -120.1953536 },
  rooms: 19,
} as const;

export const fullAddress = `${business.address.street}, ${business.address.city}, ${business.address.region} ${business.address.postalCode}`;

/** Restaurant hours. Days use schema.org names so they feed the structured data directly. */
export const hours = {
  dinner: { label: 'Dinner', days: 'Nightly', time: '5–9 PM', opens: '17:00', closes: '21:00', dayList: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] },
  happyHour: { label: 'Happy hour', days: 'Monday–Friday', time: '3–5 PM', opens: '15:00', closes: '17:00', dayList: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], note: 'At the bar, dine-in, not on holidays' },
  breakfast: { label: 'Weekend breakfast', days: 'Saturday & Sunday', time: '8–11:30 AM', opens: '08:00', closes: '11:30', dayList: ['Saturday', 'Sunday'] },
  /** As the Weekend Lunch menu's hours in the menu editor say (Dec 2026); Google's profile shows the same. */
  lunch: { label: 'Weekend lunch', days: 'Saturday & Sunday', time: '12–5 PM', opens: '12:00', closes: '17:00', dayList: ['Saturday', 'Sunday'] },
} as const;

/** Christmas Eve, Christmas Day, New Year's Eve and New Year's Day: dinner only, 3 to 9 PM. No breakfast, no
 *  lunch, no happy hour (management, 2026-12-19). The same four dates every year; the calendar, the holiday
 *  pages, the home page cards, the footer, the Visit page and the structured data all read this. OpenTable's
 *  special days are set to match by hand. */
export const holidayHours = {
  monthDays: ['12-24', '12-25', '12-31', '01-01'],
  name: 'Christmas and New Year’s, eves included',
  line: 'Dinner only, 3 to 9 PM',
  time: '3–9 PM',
  opens: '15:00',
  closes: '21:00',
} as const;

/** True on the four dinner-only holidays. Takes YYYY-MM-DD. */
export const isDinnerOnlyHoliday = (date: string) => (holidayHours.monthDays as readonly string[]).includes(date.slice(5));

export const lodging = {
  checkIn: '3 PM',
  checkOut: '11 AM',
} as const;

export type NavItem = { href: string; label: string };
export type SectionKey = 'stay' | 'dine' | 'celebrate';
export type Section = NavItem & { key: SectionKey; tabs: NavItem[]; action: NavItem };

/** The three sections in the header. Inside one, a slim second row shows its tabs and its main
 *  button (docs/SITEMAP.md). */
export const sections: Section[] = [
  {
    key: 'stay',
    href: '/stay',
    label: 'Stay',
    tabs: [
      { href: '/stay/rooms', label: 'Rooms' },
      { href: '/stay/groups', label: 'Groups' },
      { href: '/stay/packages', label: 'Packages' },
      { href: '/stay/guest-info', label: 'Guest info' },
    ],
    action: { href: business.links.bookRoom, label: 'Book a room' },
  },
  {
    key: 'dine',
    href: '/dine',
    label: 'Dine',
    tabs: [
      { href: '/dine/menus', label: 'Menus' },
      { href: '/dine/wine', label: 'Wine' },
      { href: '/dine/happening', label: 'Happening' },
      // Takeout and delivery (content/takeout.ts), management Dec 18 2026: findable from every Dine page,
      // while ordering is on.
      ...(takeout.on ? [{ href: '/dine/menus/order', label: 'Takeout & delivery' }] : []),
    ],
    action: { href: business.links.reserveTable, label: 'Reserve a table' },
  },
  {
    key: 'celebrate',
    href: '/celebrate',
    label: 'Celebrate',
    tabs: [
      { href: '/celebrate/weddings', label: 'Weddings' },
      { href: '/celebrate/spaces', label: 'Spaces' },
      { href: '/celebrate/plan', label: 'Plan' },
    ],
    action: { href: '/celebrate/plan', label: 'Plan your event' },
  },
];

/** The shared pages: the header's “More” menu and the footer. */
export const sharedNav: NavItem[] = [
  { href: '/history', label: 'History' },
  { href: '/loyalty-and-gift-cards', label: 'Loyalty & gift cards' },
  { href: '/careers', label: 'Careers' },
  { href: '/visit', label: 'Visit' },
];

export function sectionFor(path: string): Section | undefined {
  return sections.find((s) => path === s.href || path.startsWith(`${s.href}/`));
}
