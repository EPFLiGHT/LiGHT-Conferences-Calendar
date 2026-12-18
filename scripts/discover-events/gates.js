/**
 * The checks between an extraction and a draft, in the spirit of
 * scripts/sync-llm/gates.js: nothing is repaired, only kept or dropped with a
 * reason. An event survives when it is not a kind the criteria skip, its dates
 * quote is on the page and shows the dates, its name and city appear on the
 * page, the city is in Switzerland (or, for a health or AI event or one in or
 * about Africa, has a real time zone), the event starts inside the window, and a
 * one-day event whose quote gives its hours runs for at least four of them.
 * A link the page does not carry is replaced by the page itself, so a draft
 * never points at an invented URL; a calls link it does not carry is dropped.
 * A surviving event's deadlines go through the LLM sync's own deadline gates.
 */
import { DateTime, IANAZone } from 'luxon';
import { isValidDate } from '../../src/utils/conferenceSchema.js';
import { conferenceDatesShown, normalize, squash, escapeRe, validateEditions } from '../sync-llm/gates.js';
import { normalizeUrl, isAllowedUrl } from '../sync-llm/urls.js';
import { HORIZON_MONTHS, EXCLUDED_KINDS, WORLDWIDE_TOPICS } from './criteria.js';

// English name first; the rest are how pages in the national languages write it.
const SWISS_CITIES = [
  ['Geneva', 'Genève', 'Geneve', 'Genf', 'Ginevra'],
  ['Zurich', 'Zürich'],
  ['Lausanne'],
  ['Bern', 'Berne'],
  ['Basel', 'Bâle', 'Basle'],
  ['Lucerne', 'Luzern'],
  ['St. Gallen', 'St Gallen', 'Saint-Gall', 'St.Gallen'],
  ['Lugano'], ['Davos'], ['Montreux'], ['Interlaken'], ['Zermatt'], ['Zug'], ['Winterthur'],
  ['Neuchâtel', 'Neuchatel'],
  ['Fribourg'],
  ['Sion', 'Sitten'],
  ['Biel', 'Bienne'],
  ['Locarno'], ['Ascona'], ['Gstaad'], ['Crans-Montana'], ['Verbier'], ['St. Moritz', 'St Moritz'],
  ['Bürgenstock', 'Burgenstock'], ['Nyon'], ['Vevey'], ['Martigny'], ['Chur'], ['Thun'], ['Ecublens'],
  ['Engelberg'], ['Baden'],
];
const COUNTRY = '(?:switzerland|suisse|schweiz|svizzera)';

const countryKey = (s) =>
  s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/^the\s+/, '').replace(/[^a-z]/g, '');
// With the variants a model may report: "Ivory Coast", "DR Congo", "Swaziland".
const AFRICAN_COUNTRIES = new Set([
  'Algeria', 'Angola', 'Benin', 'Botswana', 'Burkina Faso', 'Burundi', 'Cabo Verde', 'Cape Verde', 'Cameroon',
  'Central African Republic', 'Chad', 'Comoros', 'Congo', 'Republic of the Congo', 'Democratic Republic of the Congo',
  'DR Congo', 'DRC', "Côte d'Ivoire", 'Ivory Coast', 'Djibouti', 'Egypt', 'Equatorial Guinea', 'Eritrea', 'Eswatini',
  'Swaziland', 'Ethiopia', 'Gabon', 'Gambia', 'Ghana', 'Guinea', 'Guinea-Bissau', 'Kenya', 'Lesotho', 'Liberia',
  'Libya', 'Madagascar', 'Malawi', 'Mali', 'Mauritania', 'Mauritius', 'Morocco', 'Mozambique', 'Namibia', 'Niger',
  'Nigeria', 'Rwanda', 'São Tomé and Príncipe', 'Senegal', 'Seychelles', 'Sierra Leone', 'Somalia', 'South Africa',
  'South Sudan', 'Sudan', 'Tanzania', 'Togo', 'Tunisia', 'Uganda', 'Zambia', 'Zimbabwe',
].map(countryKey));
// "Africa", "African", "Afrique", "Afrika" at the start of a word.
const ABOUT_AFRICA_RE = /(?<!\p{L})afri[cqk]/iu;
const TRAILING_COUNTRY_RE = new RegExp(`[\\s,]+${COUNTRY}$`, 'i');

// "14:00 - 15:30", "12h30-14h00", "3:30 pm - 4:30 pm". Dots are left out: "16.11" is a date.
const TIME_RANGE_RE = /(\d{1,2})[:h](\d{2})\s*(am|pm)?\s*(?:-|\u2013|\u2014|to|bis|\u00e0)\s*(\d{1,2})[:h](\d{2})\s*(am|pm)?/gi;
const MIN_SESSION_HOURS = 4;
// Shorter names must appear as whole words: squashed, "WEF" would match "we fund".
const MIN_SQUASHED_NAME = 6;

/**
 * How long a quote says a day's programme runs, from its first time range's
 * start to its last one's end ("Registration 08:30 - 09:00, programme 09:00 - 17:00").
 * @param {string} quote
 * @returns {number|null} Hours, or null when the quote states no range.
 */
function hoursShown(quote) {
  const toMinutes = (h, min, half) => {
    let hour = Number(h);
    if (half) hour = (hour % 12) + (half.toLowerCase() === 'pm' ? 12 : 0);
    return hour * 60 + Number(min);
  };
  let first = Infinity;
  let last = -Infinity;
  for (const m of quote.matchAll(TIME_RANGE_RE)) {
    // One am/pm can cover both times: "3:30 - 4:30 pm".
    first = Math.min(first, toMinutes(m[1], m[2], m[3] ?? m[6]));
    last = Math.max(last, toMinutes(m[4], m[5], m[6] ?? m[3]));
  }
  return last > first ? (last - first) / 60 : null;
}

// Whole words only: "Sion" must not match "session", nor "Chur" "church".
const mentions = (text, name) =>
  new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(normalize(name))}(?![\\p{L}\\p{N}])`, 'iu').test(text);

/**
 * The city's English name when the page names it, else null.
 * @param {string} city As the model reported it.
 * @param {string} haystack normalize()d page text.
 * @returns {string|null}
 */
function cityOnPage(city, haystack) {
  const name = city.replace(TRAILING_COUNTRY_RE, '').trim();
  if (!name) return null;
  const aliases = SWISS_CITIES.find((names) => names.some((a) => normalize(a) === normalize(name)));
  if (aliases) return aliases.some((a) => mentions(haystack, a)) ? aliases[0] : null;
  // A town off the list counts only where the page places it in Switzerland: "Andermatt, Switzerland",
  // or a Swiss postcode ("1008 Prilly") on a page that mentions Switzerland.
  const town = escapeRe(normalize(name));
  const placed = new RegExp(`(?<![\\p{L}\\p{N}])${town}[\\s,(]{1,3}${COUNTRY}`, 'iu');
  const postcode = new RegExp(`(?<![\\p{L}\\p{N}])(?:ch-)?\\d{4}\\s+${town}(?![\\p{L}\\p{N}])`, 'iu');
  return placed.test(haystack) || (postcode.test(haystack) && new RegExp(COUNTRY, 'i').test(haystack)) ? name : null;
}

/**
 * Where an event is held, for a calendar entry's place and timezone. Outside
 * Switzerland, only a health or AI event or one held in or named for Africa counts.
 * @param {object} ev Raw EVENTS_SCHEMA item.
 * @param {string} haystack normalize()d page text.
 * @returns {{city: string, country: string, timezone: string}|string} The
 *   place, or why it does not count.
 */
function placeOf(ev, haystack) {
  const country = (ev.country ?? '').trim();
  // Only when reported as Swiss: "2027 Nairobi" reads like a Swiss postcode and town.
  const swiss = !country || new RegExp(COUNTRY, 'i').test(country) ? cityOnPage(ev.city ?? '', haystack) : null;
  if (swiss) return { city: swiss, country: 'Switzerland', timezone: 'Europe/Zurich' };
  const counts = ev.topics.some((t) => WORLDWIDE_TOPICS.has(t))
    || AFRICAN_COUNTRIES.has(countryKey(country))
    || ABOUT_AFRICA_RE.test(`${ev.title} ${ev.full_name ?? ''}`);
  if (!counts) return `city "${ev.city}" is not on the page or not in Switzerland`;
  const city = (ev.city ?? '').replace(new RegExp(`[\\s,]+${escapeRe(country)}$`, 'i'), '').trim();
  if (!city || !country) return 'no city or country given';
  if (!mentions(haystack, city)) return `city "${city}" is not on the page`;
  if (!IANAZone.isValidZone(ev.timezone)) return `time zone "${ev.timezone}" is not a real one`;
  return { city, country, timezone: ev.timezone };
}

/**
 * @param {string|null} url As the model reported it.
 * @param {string} pageUrl
 * @param {Set<string>} pageLinks
 * @returns {string|null} The URL, normalized, when it is this page or one of its links.
 */
function linkOnPage(url, pageUrl, pageLinks) {
  try {
    const candidate = normalizeUrl(url);
    return isAllowedUrl(candidate).ok && (candidate === pageUrl || pageLinks.has(candidate)) ? candidate : null;
  } catch {
    return null;
  }
}

/**
 * @param {Array<object>} events Raw EVENTS_SCHEMA items.
 * @param {{pageText: string, pageUrl: string, links?: Array<{href: string}>, today: DateTime}} ctx
 * @returns {{events: Array<object>, dropped: string[]}} Survivors as
 *   {title, full_name, year, start, end, city, country, timezone, link, callsLink, type, topics,
 *   subjects, fit, why, evidence, sourceUrl, deadlines, deadlineFlags}; one line per dropped event.
 *   deadlines are the raw items the gates kept, deadlineFlags say what they dropped or doubt.
 */
export function validateEvents(events = [], { pageText, pageUrl, links = [], today }) {
  const haystack = normalize(pageText);
  const squashed = squash(pageText);
  const pageLinks = new Set(links.map((l) => l.href));
  const first = today.toISODate();
  const last = today.plus({ months: HORIZON_MONTHS }).toISODate();
  const out = [];
  const dropped = [];

  for (const ev of events) {
    const drop = (why) => dropped.push(`${ev.title} (${pageUrl}): ${why}`);
    if (EXCLUDED_KINDS.has(ev.kind)) { drop(`classed as ${ev.kind.replace(/_/g, ' ')}, which the criteria skip`); continue; }
    if (!ev.topics?.length) { drop('matches none of the topics'); continue; }
    const start = ev.start_date;
    const end = ev.end_date || start;
    if (!isValidDate(start) || !isValidDate(end) || end < start) {
      drop(`dates ${start} to ${ev.end_date} are not real YYYY-MM-DD dates`);
      continue;
    }
    if (start < first || start > last) { drop(`starts ${start}, outside ${first} to ${last}`); continue; }
    const quote = ev.dates_evidence ?? '';
    const shown = quote && haystack.includes(normalize(quote))
      ? conferenceDatesShown(start, end === start ? null : end, quote)
      : { start: false, end: false };
    const quoted = `"${quote.replace(/\s+/g, ' ').slice(0, 80)}"`;
    if (!shown.start) { drop(`dates ${start} are not shown in a quote from the page (${quoted})`); continue; }
    if (end !== start && !shown.end) { drop(`end date ${end} is not shown in ${quoted}; add it by hand`); continue; }
    const hours = end === start ? hoursShown(quote) : null;
    if (hours !== null && hours < MIN_SESSION_HOURS) { drop(`runs ${hours} hours, a session rather than an event`); continue; }
    const named = [ev.full_name, ev.title].some((n) => {
      const key = squash(n ?? '');
      return key.length >= MIN_SQUASHED_NAME ? squashed.includes(key) : key !== '' && mentions(haystack, n);
    });
    if (!named) { drop('its name is not on the page'); continue; }
    const place = placeOf(ev, haystack);
    if (typeof place === 'string') { drop(place); continue; }

    const year = DateTime.fromISO(start).year;
    const { editions: [checked], flags: deadlineFlags } = validateEditions({
      editions: [{
        year, full_name: null, location: null, start_date: start, end_date: end === start ? null : end,
        dates_evidence: quote, deadlines: ev.deadlines ?? [],
      }],
    }, { pageText, today });

    out.push({
      title: ev.title,
      full_name: ev.full_name && ev.full_name !== ev.title ? ev.full_name : null,
      year,
      start,
      end,
      ...place,
      link: linkOnPage(ev.link, pageUrl, pageLinks) ?? pageUrl,
      callsLink: linkOnPage(ev.calls_link ?? null, pageUrl, pageLinks),
      type: ev.type,
      topics: ev.topics,
      subjects: ev.subjects?.length ? ev.subjects : ['Global Affairs'],
      fit: ev.fit,
      why: ev.why,
      evidence: quote,
      sourceUrl: pageUrl,
      deadlines: checked?.deadlines ?? [],
      deadlineFlags,
    });
  }
  return { events: out, dropped };
}
