/**
 * What counts as an event worth proposing. Both the search and the extraction
 * prompts are built from this file, so tuning the discovery means editing it.
 */

/** Topics an event must touch, keyed as the extraction schema reports them. */
export const TOPICS = {
  humanitarian: 'Humanitarian aid and international cooperation',
  global_health: 'Global and public health',
  ai: 'Artificial intelligence',
  digital: 'Robotics and digital technology',
  governance: 'Diplomacy, peace and global governance',
  frontier_science: 'Frontier science and its impact on society',
  societal: 'Public policy and major societal challenges',
  foresight: 'Strategic foresight and the long-term future',
};

export const TOPIC_KEYS = Object.keys(TOPICS);

/**
 * Topics whose events qualify anywhere in the world. Events on the other topics
 * qualify in Switzerland, in Africa, or wherever held when their name is about Africa.
 */
export const WORLDWIDE_TOPICS = new Set(['global_health', 'ai']);

const inSwitzerland = (key) => ({
  label: TOPICS[key], ask: `events in Switzerland on this topic: ${TOPICS[key]}`, swiss: true,
});
const worldwide = (key) => ({
  label: TOPICS[key], ask: `events anywhere in the world, Switzerland included, on this topic: ${TOPICS[key]}`,
});

/**
 * One web search each, in this order, closest fits first, since the run caps
 * the leads it reads. Only the `swiss` ones are located in Switzerland.
 */
export const SEARCHES = [
  inSwitzerland('humanitarian'),
  worldwide('global_health'),
  { label: 'Events in or about Africa', ask: 'events held in Africa, or about Africa wherever held, on any of the topics above' },
  worldwide('ai'),
  inSwitzerland('digital'),
  inSwitzerland('governance'),
  inSwitzerland('frontier_science'),
  inSwitzerland('societal'),
  inSwitzerland('foresight'),
];

/**
 * What an event is, as the extraction classifies it. Classifying is easier for
 * a model than obeying a list of exclusions, so gates.js drops these kinds itself.
 */
export const KINDS = [
  'summit_or_forum', 'conference', 'symposium_or_dialogue', 'themed_week', 'workshop',
  'talk_or_seminar', 'course_or_training', 'webinar_or_online', 'official_body_session',
  'networking_or_career', 'trade_show', 'award_or_gala', 'cultural_or_sports', 'other',
];
export const EXCLUDED_KINDS = new Set([
  'talk_or_seminar', 'course_or_training', 'webinar_or_online', 'official_body_session',
  'networking_or_career', 'trade_show', 'award_or_gala', 'cultural_or_sports', 'other',
]);

/** How far ahead an event may start and still be proposed. */
export const HORIZON_MONTHS = 24;

/** The examples are events the reviewer rated over 80% fit, kept, or rejected. */
export const CRITERIA = `We track high-level events held in person in Switzerland (Geneva, Zurich, Lausanne,
Basel, Bern, Davos and elsewhere) where leaders from government, international organizations, NGOs, science
and civil society meet. An event qualifies when it is held in Switzerland and touches at least one of these
topics:
${Object.values(TOPICS).map((t) => `- ${t}`).join('\n')}
Three exceptions qualify outside Switzerland. Global and public health events qualify anywhere in the world
when they are major continental or global gatherings, such as those convened by WHO, Africa CDC, the African
Union, global health agencies, foundations or networks, above all on health in low- and middle-income
countries: the International Conference on Public Health in Africa (CPHIA), BMJ Future Health Europe, the
World Health Summit and its Regional Meetings, the WomenLift Health Global Summit and the Global Ministerial
Summit on Patient Safety are typical. Major AI events qualify anywhere in the world when AI is their main
subject and they bring together leaders from government, international organizations, companies, research and
civil society on how AI is built, governed and used: the Sovereign AI Summit hosted by Mistral in Paris,
MozFest and the global AI summits hosted by governments are typical. Outside Switzerland and Africa, an AI
event is a strong fit only when its page shows it is major: hosted by a government, a UN agency or a leading
AI company, lab or foundation, or drawing a thousand people or more. Otherwise it is a possible fit. And
events on any of the topics above qualify when held in Africa, or when they are about Africa wherever held, such as the Global AI Summit on
Africa, the Africa HealthTech Summit and the African Population Cohorts Consortium (APCC) Annual Conference.
Outside Switzerland, skip local meetings, congresses of one medical specialty, the Global Health Security
Conference, AI expos and product shows, and academic AI research conferences, which the calendar already follows.
Closest fits are events on international cooperation, humanitarian aid, global health or the governance of AI,
often convened by the Swiss government, International Geneva, UN agencies or major NGOs: the IC Forum, the
Geneva AI Summit, the Humanitarian Networks and Partnerships Week, GESDA's Anticipation Summit and Geneva
Science Diplomacy Week, the WSIS Forum, the Medicus Mundi Switzerland Symposium and AI House Davos are
typical. So are peace forums (the Geneva Peace Forum, the Caux Arts and Peace Forum) and public health
conferences held in Switzerland (the Swiss Public Health Conference, KATAMED on disaster health, ICPIC on
infection prevention).
Also wanted: AI, robotics and digital technology events (Swiss Robotics Day, GenAI Zürich, AI+X Summit,
digitalswitzerland @ Davos, the Society 5.0 Conference on human-centred technology), life sciences and health
technology events (Swiss Biotech Day, the Swiss Symposium in Point-of-Care Diagnostics), other peace forums
(Basel Peace Forum), cross-sector leaders' dialogues (St. Gallen Symposium) and national forums on social
challenges such as migration, poverty or health (Caritas-Forum).
Skip events mainly about business, finance or investment (economic or trade forums, engineering or
manufacturing industry days, startup and investor summits, crypto and digital assets, business and human
rights such as the UN Forum on Business and Human Rights), gatherings of one
research or industry community outside AI, digital technology, health and life sciences (quantum, space),
and academic or learned-society conferences outside global health and AI, such as on ethics or philosophy.
Never propose: courses, trainings or executive education; webinars or online-only events; single talks,
lectures or seminars; formal sessions of UN bodies, committees or expert groups; recruitment or job fairs;
product trade shows; startup pitch nights or local networking meetups; award ceremonies, galas,
festivals, cultural or sports events.`;
