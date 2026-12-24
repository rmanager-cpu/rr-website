// /llms.txt: the short version of River Ranch for AI assistants and the agents booking for guests (the
// llms.txt convention: a plain Markdown page at the site root). Every fact comes from content/site.ts and
// content/takeout.ts, the same place the pages and the structured data read, so it can't drift from them.
import { business, fullAddress, holidayHours, hours, lodging, SITE_URL } from '@/content/site';
import { takeout } from '@/content/takeout';

export const dynamic = 'force-static';

const abs = (path: string) => new URL(path, SITE_URL).toString();

export function GET() {
  const lines = [
    `# ${business.name}`,
    '',
    `> A 19-room riverside lodge with a restaurant and bar on the Truckee River in Tahoe City, California, on Highway 89 at the bottom of Alpine Meadows Road, minutes from Palisades Tahoe.`,
    '',
    `Address: ${fullAddress}. Phone: ${business.phone}. Map: ${business.google.maps}`,
    '',
    '## Do something',
    '',
    `- [Reserve a table](${business.links.reserveTable}): OpenTable, for dinner, weekend breakfast and weekend lunch.`,
    ...(takeout.on
      ? [`- [Order takeout or delivery](${abs('/dine/menus/order')}): dinner, online nightly from ${takeout.opensLabel}. Delivery from $${takeout.deliveryFrom} within 6 miles.`]
      : []),
    `- [Book a room](${abs(business.links.bookRoom)}): pick dates and book direct. Check-in ${lodging.checkIn}, check-out ${lodging.checkOut}. Dogs welcome.`,
    `- [Plan an event](${abs('/celebrate/plan')}): weddings, parties and groups, with live dates and prices.`,
    `- [Ski & Stay packages](${abs('/stay/packages')}): a room plus lift tickets.`,
    '',
    '## Hours',
    '',
    ...Object.values(hours).map((h) => `- ${h.label}: ${h.days}, ${h.time}`),
    `- ${holidayHours.name}: ${holidayHours.line}.`,
    '',
    '## Menus',
    '',
    ...[
      ['Dinner', 'dinner'],
      ['Weekend breakfast', 'weekend-breakfast'],
      ['Weekend lunch', 'weekend-lunch'],
      ['Happy hour', 'happy-hour'],
      ['Wine list', 'wine-list'],
      ['All menus', ''],
    ].map(([name, slug]) => `- [${name}](${abs(slug ? `/dine/menus/${slug}` : '/dine/menus')})`),
    '',
    '## More',
    '',
    `- [Rooms](${abs('/stay/rooms')})`,
    `- [Guest info](${abs('/stay/guest-info')}): parking, dogs, ski and bike storage.`,
    `- [What's happening](${abs('/dine/happening')}): live music and events.`,
    `- [Directions and contact](${abs('/visit')})`,
    '',
  ];
  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  });
}
