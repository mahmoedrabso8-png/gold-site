// Campaign tagging for every link we send out. GA4 reads these three parameters; without them a
// click from Telegram, YouTube or anywhere else lands in direct and the channel cannot be measured.
// Fixed vocabulary: utm_source = platform, utm_medium = surface, utm_campaign = post type.
export function tag(url, { source, medium = 'channel', campaign }) {
  const u = new URL(url);
  u.searchParams.set('utm_source', source);
  u.searchParams.set('utm_medium', medium);
  if (campaign) u.searchParams.set('utm_campaign', campaign);
  return u.toString();
}
