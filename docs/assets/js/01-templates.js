// INDOCHINA-2025 // BOARD_CMD — 01-templates.js
// Procedural announcement library: 175 parameterized templates across 7 categories and 3 eras.
// Placeholders: [FACTION_A] acting/winning side, [FACTION_B] other side, [REGION], [ROUTE], [TARGET],
// [DELTA] (resolved swing, e.g. 2.4), [PARTNER] (outside patron).
// Tones: "win" (A beats B: player on success, rival on failure), "setback" (A = player suffers), "event" (black swans).
// pickTemplate() never returns an id used in the previous 12 months.
(function (root) {
  'use strict';
  const BC = root.BC = root.BC || {};

  const ERAS = ['I', 'II', 'III'];
  const ERA_SPANS = { I: [1945, 1954], II: [1955, 1975], III: [1976, 2025] };
  const CATEGORIES = ["military_clash", "convoy_interdiction", "diplomatic_shift", "covert_op", "economic_shock", "black_swan", "postwar_development"];
  const KNOWN_PLACEHOLDERS = ['FACTION_A', 'FACTION_B', 'REGION', 'ROUTE', 'TARGET', 'DELTA', 'PARTNER'];
  const NO_REPEAT_MONTHS = 12;
  const PLACEHOLDER_RE = /\[([A-Z_]+)\]/g;
  // "A [FACTION_A] cell" + "the Viet Minh" -> "A the Viet Minh cell": drop the doubled article.
  const DOUBLE_ARTICLE_RE = /\b(A|a|An|an|The|the) (?:the|a|an) /g;

  const TEMPLATES = [
 {
  "id": "MC01",
  "category": "military_clash",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] has seized key high ground in [REGION], shifting regional control by [DELTA]%.",
  "swan": null
 },
 {
  "id": "MC02",
  "category": "military_clash",
  "eras": [
   "I"
  ],
  "tone": "win",
  "text": "Night assault: [FACTION_A] overran [TARGET] near [REGION] after a six-hour firefight, pushing [FACTION_B] back by [DELTA]%.",
  "swan": null
 },
 {
  "id": "MC03",
  "category": "military_clash",
  "eras": [
   "I"
  ],
  "tone": "win",
  "text": "[FACTION_A] encircled a [FACTION_B] column in the limestone hills of [REGION]; local control swung [DELTA]%.",
  "swan": null
 },
 {
  "id": "MC04",
  "category": "military_clash",
  "eras": [
   "I"
  ],
  "tone": "win",
  "text": "Guns hauled by hand into [REGION] let [FACTION_A] shell [TARGET]; [FACTION_B] lost [DELTA]% of the sector.",
  "swan": null
 },
 {
  "id": "MC05",
  "category": "military_clash",
  "eras": [
   "I"
  ],
  "tone": "win",
  "text": "[FACTION_B] paratroopers dropped on [REGION], but [FACTION_A] held the drop-zone perimeter and netted [DELTA]% control.",
  "swan": null
 },
 {
  "id": "MC06",
  "category": "military_clash",
  "eras": [
   "I"
  ],
  "tone": "win",
  "text": "Monsoon mud stalled [FACTION_B] armor outside [REGION] while [FACTION_A] infantry slipped behind its lines (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "MC07",
  "category": "military_clash",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "A dawn counter-attack by [FACTION_A] retook [TARGET] in [REGION]; the front moved [DELTA]% in its favor.",
  "swan": null
 },
 {
  "id": "MC08",
  "category": "military_clash",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] riverine units cut [FACTION_B] off from [REGION], tilting the delta balance by [DELTA]%.",
  "swan": null
 },
 {
  "id": "MC09",
  "category": "military_clash",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "Village by village, [FACTION_A] cleared [REGION] of [FACTION_B] outposts, a [DELTA]% swing in local control.",
  "swan": null
 },
 {
  "id": "MC10",
  "category": "military_clash",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] repelled a multi-battalion push by [FACTION_B] in [REGION], gaining [DELTA]% control of the valley.",
  "swan": null
 },
 {
  "id": "MC11",
  "category": "military_clash",
  "eras": [
   "II"
  ],
  "tone": "win",
  "text": "Helicopter-borne [FACTION_B] units landed in [REGION], but [FACTION_A] fought them to a standstill around [TARGET] (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "MC12",
  "category": "military_clash",
  "eras": [
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] seized [TARGET] near [REGION] in a sapper raid; [FACTION_B] ceded [DELTA]% of the sector.",
  "swan": null
 },
 {
  "id": "MC13",
  "category": "military_clash",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "Siege lines around [REGION] tightened as [FACTION_A] cut the last road to [TARGET]; control shifted [DELTA]%.",
  "swan": null
 },
 {
  "id": "MC14",
  "category": "military_clash",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "Fighting across [REGION] ended with [FACTION_A] holding [TARGET] and [FACTION_B] pulling back (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "MC15",
  "category": "military_clash",
  "eras": [
   "II"
  ],
  "tone": "win",
  "text": "Armored columns of [FACTION_A] broke through near [REGION], forcing [FACTION_B] to abandon [TARGET] ([DELTA]% swing).",
  "swan": null
 },
 {
  "id": "MC16",
  "category": "military_clash",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "A drawn-out battle for [TARGET] in [REGION] ended in [FACTION_A]'s favor, shifting control by [DELTA]%.",
  "swan": null
 },
 {
  "id": "MC17",
  "category": "military_clash",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "Coast guard cutters of [FACTION_A] shadowed [FACTION_B] survey vessels away from [REGION]; maritime posture improved [DELTA]%.",
  "swan": null
 },
 {
  "id": "MC18",
  "category": "military_clash",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "A live-fire readiness drill by [FACTION_A] near [REGION] deterred [FACTION_B] patrols, lifting security by [DELTA]%.",
  "swan": null
 },
 {
  "id": "MC19",
  "category": "military_clash",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] reinforced [TARGET] in [REGION] after a tense standoff with [FACTION_B] ([DELTA]% security gain).",
  "swan": null
 },
 {
  "id": "MC20",
  "category": "military_clash",
  "eras": [
   "I",
   "II"
  ],
  "tone": "setback",
  "text": "[FACTION_A] lost [TARGET] in [REGION] after its ammunition ran out; the sector slipped [DELTA]%.",
  "swan": null
 },
 {
  "id": "MC21",
  "category": "military_clash",
  "eras": [
   "III"
  ],
  "tone": "setback",
  "text": "[FACTION_A] fishing boats were rammed near [REGION]; maritime confidence fell [DELTA]%.",
  "swan": null
 },
 {
  "id": "MC22",
  "category": "military_clash",
  "eras": [
   "I"
  ],
  "tone": "win",
  "text": "[FACTION_A] stormed [TARGET] on the edge of [REGION] before [FACTION_B] reinforcements could fly in (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "MC23",
  "category": "military_clash",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "A [FACTION_B] sweep through [REGION] found only empty villages as [FACTION_A] melted into the hills and struck [TARGET] behind it (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "MC24",
  "category": "military_clash",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] maritime patrol aircraft tracked [FACTION_B] militia boats off [REGION] around the clock (+[DELTA]% maritime security).",
  "swan": null
 },
 {
  "id": "CI01",
  "category": "convoy_interdiction",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "The supply convoy of [FACTION_B] along [ROUTE] has been ambushed by [FACTION_A], severing logistics throughput by [DELTA]%.",
  "swan": null
 },
 {
  "id": "CI02",
  "category": "convoy_interdiction",
  "eras": [
   "I"
  ],
  "tone": "win",
  "text": "Thousands of bicycle porters moved [TARGET] for [FACTION_A] along [ROUTE], unseen by [FACTION_B] (+[DELTA]% throughput).",
  "swan": null
 },
 {
  "id": "CI03",
  "category": "convoy_interdiction",
  "eras": [
   "I"
  ],
  "tone": "win",
  "text": "[FACTION_A] blew the bridges on [ROUTE], stranding [FACTION_B] [TARGET] for weeks ([DELTA]% logistics swing).",
  "swan": null
 },
 {
  "id": "CI04",
  "category": "convoy_interdiction",
  "eras": [
   "I"
  ],
  "tone": "win",
  "text": "A [FACTION_B] relief column on [ROUTE] was cut to pieces by [FACTION_A] in a ridge-line ambush; [DELTA]% of its supply was lost.",
  "swan": null
 },
 {
  "id": "CI05",
  "category": "convoy_interdiction",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] engineers reopened [ROUTE] overnight, restoring [DELTA]% of its [TARGET] flow despite [FACTION_B] raids.",
  "swan": null
 },
 {
  "id": "CI06",
  "category": "convoy_interdiction",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "Mines laid by [FACTION_A] along [ROUTE] crippled [FACTION_B] [TARGET] traffic (enemy throughput down [DELTA]%).",
  "swan": null
 },
 {
  "id": "CI07",
  "category": "convoy_interdiction",
  "eras": [
   "II"
  ],
  "tone": "win",
  "text": "Truck convoys of [FACTION_A] ran [ROUTE] under triple canopy, delivering [TARGET] past [FACTION_B] air patrols (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "CI08",
  "category": "convoy_interdiction",
  "eras": [
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] interdiction strikes cratered [ROUTE], choking [FACTION_B] [TARGET] by [DELTA]%.",
  "swan": null
 },
 {
  "id": "CI09",
  "category": "convoy_interdiction",
  "eras": [
   "II"
  ],
  "tone": "win",
  "text": "Sampan flotillas of [FACTION_A] slipped [TARGET] down [ROUTE] while [FACTION_B] patrol boats searched the wrong channel (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "CI10",
  "category": "convoy_interdiction",
  "eras": [
   "II"
  ],
  "tone": "win",
  "text": "A [FACTION_B] fuel pipeline along [ROUTE] was sabotaged by [FACTION_A], draining [DELTA]% of forward stocks.",
  "swan": null
 },
 {
  "id": "CI11",
  "category": "convoy_interdiction",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] captured a [FACTION_B] depot on [ROUTE] intact, with [TARGET] enough for a month ([DELTA]% logistics swing).",
  "swan": null
 },
 {
  "id": "CI12",
  "category": "convoy_interdiction",
  "eras": [
   "I",
   "II"
  ],
  "tone": "setback",
  "text": "Monsoon washouts on [ROUTE] left [FACTION_A] [TARGET] stuck in the mud; throughput fell [DELTA]%.",
  "swan": null
 },
 {
  "id": "CI13",
  "category": "convoy_interdiction",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "New gantry cranes let [FACTION_A] clear [TARGET] through [ROUTE] faster than [FACTION_B] rivals (+[DELTA]% trade throughput).",
  "swan": null
 },
 {
  "id": "CI14",
  "category": "convoy_interdiction",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] customs reform cut dwell times on [ROUTE], winning [TARGET] away from [FACTION_B] ports by [DELTA]%.",
  "swan": null
 },
 {
  "id": "CI15",
  "category": "convoy_interdiction",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "Shippers moved [TARGET] from [FACTION_B] hubs onto [ROUTE] after [FACTION_A] cut transit fees (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "CI16",
  "category": "convoy_interdiction",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] secured a long-term [TARGET] contract over [ROUTE], outbidding [FACTION_B] by [DELTA]%.",
  "swan": null
 },
 {
  "id": "CI17",
  "category": "convoy_interdiction",
  "eras": [
   "III"
  ],
  "tone": "setback",
  "text": "A container backlog on [ROUTE] froze [FACTION_A] exports of [TARGET]; trade throughput dipped [DELTA]%.",
  "swan": null
 },
 {
  "id": "CI18",
  "category": "convoy_interdiction",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] river pickets sank a [FACTION_B] barge train on [ROUTE], denying it [TARGET] ([DELTA]% swing).",
  "swan": null
 },
 {
  "id": "DS01",
  "category": "diplomatic_shift",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "Secret backchannel talks between [FACTION_A] and [FACTION_B] over [REGION] unexpectedly reduced war exhaustion by [DELTA]%.",
  "swan": null
 },
 {
  "id": "DS02",
  "category": "diplomatic_shift",
  "eras": [
   "I"
  ],
  "tone": "win",
  "text": "[PARTNER] recognized [FACTION_A], handing it [DELTA]% more diplomatic weight against [FACTION_B].",
  "swan": null
 },
 {
  "id": "DS03",
  "category": "diplomatic_shift",
  "eras": [
   "I"
  ],
  "tone": "win",
  "text": "[FACTION_A] envoys secured [TARGET] from [PARTNER]; [FACTION_B] protested in vain (+[DELTA]% clout).",
  "swan": null
 },
 {
  "id": "DS04",
  "category": "diplomatic_shift",
  "eras": [
   "I"
  ],
  "tone": "win",
  "text": "A [FACTION_A] delegation in [REGION] split [FACTION_B]'s coalition over [TARGET] ([DELTA]% clout swing).",
  "swan": null
 },
 {
  "id": "DS05",
  "category": "diplomatic_shift",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] proposed a local truce in [REGION]; [FACTION_B] accepted, easing exhaustion by [DELTA]%.",
  "swan": null
 },
 {
  "id": "DS06",
  "category": "diplomatic_shift",
  "eras": [
   "II"
  ],
  "tone": "win",
  "text": "[PARTNER] doubled [TARGET] to [FACTION_A] after [FACTION_B] stumbled at the conference table (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "DS07",
  "category": "diplomatic_shift",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "At the negotiating table, [FACTION_A] won concessions on [REGION] while [FACTION_B] stalled ([DELTA]% clout).",
  "swan": null
 },
 {
  "id": "DS08",
  "category": "diplomatic_shift",
  "eras": [
   "II"
  ],
  "tone": "win",
  "text": "Non-aligned capitals sided with [FACTION_A] on [TARGET], isolating [FACTION_B] by [DELTA]%.",
  "swan": null
 },
 {
  "id": "DS09",
  "category": "diplomatic_shift",
  "eras": [
   "II"
  ],
  "tone": "win",
  "text": "Antiwar pressure abroad pushed [FACTION_B] to soften its line on [REGION]; [FACTION_A] gained [DELTA]%.",
  "swan": null
 },
 {
  "id": "DS10",
  "category": "diplomatic_shift",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] secured an observer mission for [REGION], embarrassing [FACTION_B] in world opinion (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "DS11",
  "category": "diplomatic_shift",
  "eras": [
   "I",
   "II"
  ],
  "tone": "setback",
  "text": "[PARTNER] quietly froze [TARGET] to [FACTION_A]; its diplomatic clout slipped [DELTA]%.",
  "swan": null
 },
 {
  "id": "DS12",
  "category": "diplomatic_shift",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] and [PARTNER] signed [TARGET], outflanking [FACTION_B] in regional diplomacy (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "DS13",
  "category": "diplomatic_shift",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "At the regional summit in [REGION], [FACTION_A] rallied support against [FACTION_B]'s claims (+[DELTA]% clout).",
  "swan": null
 },
 {
  "id": "DS14",
  "category": "diplomatic_shift",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] upgraded ties with [PARTNER] to a comprehensive strategic partnership, eclipsing [FACTION_B] by [DELTA]%.",
  "swan": null
 },
 {
  "id": "DS15",
  "category": "diplomatic_shift",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "A joint patrol accord with [PARTNER] gave [FACTION_A] cover near [REGION]; [FACTION_B] backed off ([DELTA]%).",
  "swan": null
 },
 {
  "id": "DS16",
  "category": "diplomatic_shift",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] mediators brokered a fisheries code of conduct for [REGION], sidelining [FACTION_B] (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "DS17",
  "category": "diplomatic_shift",
  "eras": [
   "III"
  ],
  "tone": "setback",
  "text": "[PARTNER] postponed [TARGET] with [FACTION_A]; regional clout dipped [DELTA]%.",
  "swan": null
 },
 {
  "id": "DS18",
  "category": "diplomatic_shift",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "A [PARTNER] fact-finding mission to [REGION] reported favorably on [FACTION_A], embarrassing [FACTION_B] (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "DS19",
  "category": "diplomatic_shift",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] hosted [PARTNER] leaders in [REGION] and won backing on [TARGET] over [FACTION_B] objections (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "CO01",
  "category": "covert_op",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] agents turned a [FACTION_B] radio operator in [REGION], compromising [TARGET] (+[DELTA]% intelligence edge).",
  "swan": null
 },
 {
  "id": "CO02",
  "category": "covert_op",
  "eras": [
   "I"
  ],
  "tone": "win",
  "text": "A [FACTION_A] cell inside [REGION] sabotaged [TARGET], costing [FACTION_B] [DELTA]% readiness.",
  "swan": null
 },
 {
  "id": "CO03",
  "category": "covert_op",
  "eras": [
   "I"
  ],
  "tone": "win",
  "text": "[FACTION_A] counter-intelligence rolled up a [FACTION_B] informer ring in [REGION] ([DELTA]% swing).",
  "swan": null
 },
 {
  "id": "CO04",
  "category": "covert_op",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "Captured [FACTION_B] codebooks let [FACTION_A] read [TARGET] traffic for weeks (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "CO05",
  "category": "covert_op",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "Double agents fed [FACTION_B] false timetables for [REGION]; [FACTION_A] gained [DELTA]%.",
  "swan": null
 },
 {
  "id": "CO06",
  "category": "covert_op",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] direction-finding teams triangulated a [FACTION_B] headquarters near [REGION] (+[DELTA]% intelligence).",
  "swan": null
 },
 {
  "id": "CO07",
  "category": "covert_op",
  "eras": [
   "II"
  ],
  "tone": "win",
  "text": "A [FACTION_A] mole on [FACTION_B]'s staff leaked [TARGET] ahead of an operation in [REGION] ([DELTA]%).",
  "swan": null
 },
 {
  "id": "CO08",
  "category": "covert_op",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] leaflet and loudspeaker teams in [REGION] induced desertions from [FACTION_B] (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "CO09",
  "category": "covert_op",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "Sabotage by [FACTION_A] at [TARGET] in [REGION] grounded [FACTION_B] for days ([DELTA]% swing).",
  "swan": null
 },
 {
  "id": "CO10",
  "category": "covert_op",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] intercepted [FACTION_B] courier pouches on the road to [REGION] (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "CO11",
  "category": "covert_op",
  "eras": [
   "I",
   "II"
  ],
  "tone": "setback",
  "text": "A [FACTION_A] courier net in [REGION] was blown and [TARGET] compromised; volatility rose [DELTA]%.",
  "swan": null
 },
 {
  "id": "CO12",
  "category": "covert_op",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] cyber defenders traced an intrusion on [TARGET] back to [FACTION_B] operators (+[DELTA]% stability).",
  "swan": null
 },
 {
  "id": "CO13",
  "category": "covert_op",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] counter-intelligence expelled [FACTION_B] handlers working [REGION] ([DELTA]% stability gain).",
  "swan": null
 },
 {
  "id": "CO14",
  "category": "covert_op",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "An anti-graft sweep by [FACTION_A] in [REGION] restored confidence in [TARGET], blunting [FACTION_B] influence (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "CO15",
  "category": "covert_op",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] analysts exposed a [FACTION_B] disinformation network targeting [REGION] (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "CO16",
  "category": "covert_op",
  "eras": [
   "III"
  ],
  "tone": "setback",
  "text": "Ransomware hit [TARGET] in [REGION]; [FACTION_A] stability slipped [DELTA]%.",
  "swan": null
 },
 {
  "id": "CO17",
  "category": "covert_op",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] tunnel networks under [REGION] hid [TARGET] from a [FACTION_B] search-and-destroy sweep (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "ES01",
  "category": "economic_shock",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] cooperatives in [REGION] brought in a bumper [TARGET] while [FACTION_B] requisitions failed (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "ES02",
  "category": "economic_shock",
  "eras": [
   "I"
  ],
  "tone": "win",
  "text": "[FACTION_A] land-rent cuts in [REGION] won peasants away from [FACTION_B] (+[DELTA]% output).",
  "swan": null
 },
 {
  "id": "ES03",
  "category": "economic_shock",
  "eras": [
   "I"
  ],
  "tone": "win",
  "text": "Inflation of [FACTION_B] currency helped [FACTION_A] scrip circulate across [REGION] ([DELTA]%).",
  "swan": null
 },
 {
  "id": "ES04",
  "category": "economic_shock",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] seized [FACTION_B]-held [TARGET] in [REGION], adding [DELTA]% to its war economy.",
  "swan": null
 },
 {
  "id": "ES05",
  "category": "economic_shock",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[PARTNER] credits financed new [TARGET] for [FACTION_A], outpacing [FACTION_B] (+[DELTA]% economic vitality).",
  "swan": null
 },
 {
  "id": "ES06",
  "category": "economic_shock",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] commodity imports steadied [REGION] markets while [FACTION_B] rationing failed (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "ES07",
  "category": "economic_shock",
  "eras": [
   "I",
   "II"
  ],
  "tone": "setback",
  "text": "A failed [TARGET] in [REGION] hit [FACTION_A]'s war economy; vitality fell [DELTA]%.",
  "swan": null
 },
 {
  "id": "ES08",
  "category": "economic_shock",
  "eras": [
   "I",
   "II"
  ],
  "tone": "setback",
  "text": "Black-market speculation in [REGION] drained [FACTION_A]'s [TARGET]; the economy shrank [DELTA]%.",
  "swan": null
 },
 {
  "id": "ES09",
  "category": "economic_shock",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "Export orders for [TARGET] surged for [FACTION_A] as buyers diversified away from [FACTION_B] (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "ES10",
  "category": "economic_shock",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] attracted a record investment pledge for [TARGET] in [REGION], beating [FACTION_B] (+[DELTA]% GDP momentum).",
  "swan": null
 },
 {
  "id": "ES11",
  "category": "economic_shock",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "A currency adjustment made [FACTION_A] [TARGET] cheaper than [FACTION_B] rivals ([DELTA]% export gain).",
  "swan": null
 },
 {
  "id": "ES12",
  "category": "economic_shock",
  "eras": [
   "III"
  ],
  "tone": "setback",
  "text": "A credit crunch froze [TARGET] lending in [REGION]; [FACTION_A] growth slowed [DELTA]%.",
  "swan": null
 },
 {
  "id": "ES13",
  "category": "economic_shock",
  "eras": [
   "III"
  ],
  "tone": "setback",
  "text": "Commodity prices collapsed for [TARGET]; [FACTION_A] export revenue fell [DELTA]%.",
  "swan": null
 },
 {
  "id": "ES14",
  "category": "economic_shock",
  "eras": [
   "III"
  ],
  "tone": "setback",
  "text": "Drought in [REGION] cut [FACTION_A]'s [TARGET] by [DELTA]%.",
  "swan": null
 },
 {
  "id": "ES15",
  "category": "economic_shock",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] state-enterprise reform in [REGION] freed capital for [TARGET], leaving [FACTION_B] behind (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "ES16",
  "category": "economic_shock",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] salt and cloth workshops in [REGION] broke [FACTION_B]'s blockade of [TARGET] (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "ES17",
  "category": "economic_shock",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] signed [TARGET], opening markets [FACTION_B] had locked up (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "PD01",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] commissioned [TARGET] in [REGION], lifting industrial capacity by [DELTA]% ahead of [FACTION_B].",
  "swan": null
 },
 {
  "id": "PD02",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "Grid upgrades by [FACTION_A] ended rolling blackouts in [REGION] (+[DELTA]% infrastructure).",
  "swan": null
 },
 {
  "id": "PD03",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "A [FACTION_A]-[PARTNER] joint venture opened [TARGET] in [REGION] (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "PD04",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] universities graduated a record engineering cohort for [TARGET] (+[DELTA]% tech base).",
  "swan": null
 },
 {
  "id": "PD05",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "The [ROUTE] upgrade by [FACTION_A] cut freight times to [REGION] (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "PD06",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] land-use reform in [REGION] lifted rice yields per hectare by [DELTA]%.",
  "swan": null
 },
 {
  "id": "PD07",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] won [TARGET] relocating from [FACTION_B], anchoring a new industrial park in [REGION] (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "PD08",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "A fiber backbone rolled out by [FACTION_A] reached [REGION], boosting digital services [DELTA]%.",
  "swan": null
 },
 {
  "id": "PD09",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] launched an earth-observation satellite to monitor [REGION] (+[DELTA]% tech sovereignty).",
  "swan": null
 },
 {
  "id": "PD10",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "A [FACTION_A] design house taped out its first domestic chip for [TARGET] (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "PD11",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] cleared unexploded ordnance across [REGION], opening land for [TARGET] (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "PD12",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "Housing and clinics built by [FACTION_A] in [REGION] eased social pressure (+[DELTA]% stability).",
  "swan": null
 },
 {
  "id": "PD13",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] tourism to [REGION] hit a record season, outpacing [FACTION_B] destinations (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "PD14",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "Offshore wind turbines rose off [REGION] under a [FACTION_A] tender (+[DELTA]% energy security).",
  "swan": null
 },
 {
  "id": "PD15",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "setback",
  "text": "Cost overruns stalled [FACTION_A]'s [TARGET] in [REGION]; momentum fell [DELTA]%.",
  "swan": null
 },
 {
  "id": "PD16",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "setback",
  "text": "A dam failure in [REGION] set back [FACTION_A] infrastructure by [DELTA]%.",
  "swan": null
 },
 {
  "id": "PD17",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "setback",
  "text": "Brain drain to [FACTION_B] labs slowed [FACTION_A]'s [TARGET] by [DELTA]%.",
  "swan": null
 },
 {
  "id": "PD18",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "A [FACTION_A] metro line opened in [REGION], adding [DELTA]% to urban productivity.",
  "swan": null
 },
 {
  "id": "MC25",
  "category": "military_clash",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] mortar crews silenced [TARGET] outside [REGION] in a three-night duel with [FACTION_B] (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "MC26",
  "category": "military_clash",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "Fresh battalions of [FACTION_A] relieved the garrison at [TARGET] in [REGION], and [FACTION_B] broke off the siege ([DELTA]% swing).",
  "swan": null
 },
 {
  "id": "MC27",
  "category": "military_clash",
  "eras": [
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] night patrols ambushed a [FACTION_B] company moving on [TARGET] near [REGION] (+[DELTA]% control).",
  "swan": null
 },
 {
  "id": "CI19",
  "category": "convoy_interdiction",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "A night ferry service run by [FACTION_A] across [ROUTE] doubled [TARGET] deliveries while [FACTION_B] slept (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "CI20",
  "category": "convoy_interdiction",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] scouts warned a column on [ROUTE] off a [FACTION_B] roadblock, and its [TARGET] arrived intact (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "CI21",
  "category": "convoy_interdiction",
  "eras": [
   "II"
  ],
  "tone": "win",
  "text": "Camouflaged truck parks of [FACTION_A] along [ROUTE] survived a week of [FACTION_B] air raids (+[DELTA]% throughput).",
  "swan": null
 },
 {
  "id": "DS20",
  "category": "diplomatic_shift",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] won a hearing before [PARTNER] envoys on [TARGET]; [FACTION_B] was left without allies on [REGION] (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "DS21",
  "category": "diplomatic_shift",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "A prisoner exchange brokered by [FACTION_A] near [REGION] earned goodwill that [FACTION_B] could not match (+[DELTA]% clout).",
  "swan": null
 },
 {
  "id": "DS22",
  "category": "diplomatic_shift",
  "eras": [
   "II"
  ],
  "tone": "win",
  "text": "[PARTNER] signed a new aid protocol with [FACTION_A] while [FACTION_B] waited on its own patrons (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "CO18",
  "category": "covert_op",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] forgers flooded [REGION] with false [FACTION_B] passes, emptying its checkpoints of trust (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "CO19",
  "category": "covert_op",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "A [FACTION_A] listening post on the heights above [REGION] tracked every [FACTION_B] radio net for a month (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "CO20",
  "category": "covert_op",
  "eras": [
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] security cadres unmasked a [FACTION_B] agent inside [TARGET] in [REGION] ([DELTA]% swing).",
  "swan": null
 },
 {
  "id": "ES18",
  "category": "economic_shock",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "[FACTION_A] reopened markets in [REGION] after [FACTION_B] requisitions emptied them, winning back [TARGET] (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "ES19",
  "category": "economic_shock",
  "eras": [
   "I",
   "II"
  ],
  "tone": "win",
  "text": "Irrigation crews of [FACTION_A] saved the [TARGET] in [REGION] from a drought that ruined [FACTION_B] districts (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "ES20",
  "category": "economic_shock",
  "eras": [
   "II"
  ],
  "tone": "win",
  "text": "[PARTNER] fertilizer shipments lifted [FACTION_A] [TARGET] in [REGION] above [FACTION_B] levels (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "MC28",
  "category": "military_clash",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] commissioned new patrol vessels for [REGION], outpacing [FACTION_B] in the contested waters (+[DELTA]% maritime security).",
  "swan": null
 },
 {
  "id": "MC29",
  "category": "military_clash",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] engineers hardened [TARGET] in [REGION] ahead of the typhoon season and a [FACTION_B] probe (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "MC30",
  "category": "military_clash",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "A search-and-rescue drill led by [FACTION_A] off [REGION] showed [FACTION_B] who keeps the sea lanes open (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "CI22",
  "category": "convoy_interdiction",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "A new bonded logistics hub on [ROUTE] let [FACTION_A] clear [TARGET] in hours, beating [FACTION_B] (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "CI23",
  "category": "convoy_interdiction",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "Rail freight of [TARGET] along [ROUTE] doubled after [FACTION_A] finished a dual-track upgrade, undercutting [FACTION_B] (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "CI24",
  "category": "convoy_interdiction",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "Cold-chain investment by [FACTION_A] on [ROUTE] opened premium markets for [TARGET] that [FACTION_B] could not reach (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "DS23",
  "category": "diplomatic_shift",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] chaired the regional forum in [REGION] and steered the agenda away from [FACTION_B] proposals (+[DELTA]% clout).",
  "swan": null
 },
 {
  "id": "DS24",
  "category": "diplomatic_shift",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[PARTNER] and [FACTION_A] opened a maritime hotline for [REGION], leaving [FACTION_B] outside the arrangement (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "DS25",
  "category": "diplomatic_shift",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "A state visit by [PARTNER] to [REGION] produced [TARGET] with [FACTION_A], a setback for [FACTION_B] (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "CO21",
  "category": "covert_op",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] patched [TARGET] hours before a [FACTION_B]-linked exploit went public (+[DELTA]% stability).",
  "swan": null
 },
 {
  "id": "CO22",
  "category": "covert_op",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "An audit of [TARGET] by [FACTION_A] in [REGION] recovered misused funds and blunted [FACTION_B] propaganda (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "CO23",
  "category": "covert_op",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] customs intelligence broke a [FACTION_B]-linked smuggling ring working [REGION] (+[DELTA]% stability).",
  "swan": null
 },
 {
  "id": "ES21",
  "category": "economic_shock",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "Rating agencies upgraded [FACTION_A] after strong [TARGET] figures, while [FACTION_B] was put on watch (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "ES22",
  "category": "economic_shock",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "Small-business lending by [FACTION_A] in [REGION] sparked a wave of [TARGET] start-ups that [FACTION_B] could not match (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "ES23",
  "category": "economic_shock",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "A record harvest let [FACTION_A] win [TARGET] tenders that [FACTION_B] had held for years (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "PD19",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] opened a new airport terminal in [REGION], drawing carriers away from [FACTION_B] hubs (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "PD20",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "A vocational-training drive by [FACTION_A] in [REGION] staffed [TARGET] ahead of schedule (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "PD21",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] finished a coastal sea dike around [REGION], protecting [TARGET] from storm surges (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "PD22",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "A national data center built by [FACTION_A] near [REGION] moved public services onto domestic servers, out of [FACTION_B] reach (+[DELTA]%).",
  "swan": null
 },
 {
  "id": "PD23",
  "category": "postwar_development",
  "eras": [
   "III"
  ],
  "tone": "win",
  "text": "[FACTION_A] electrified the last rural districts of [REGION], lifting household output by [DELTA]%.",
  "swan": null
 },
 {
  "id": "BS01",
  "category": "black_swan",
  "eras": [
   "I",
   "II"
  ],
  "tone": "event",
  "text": "Monsoon Logistics Collapse: torrential rains washed out [ROUTE] and flooded [REGION]; every army in the sector is bogged down.",
  "swan": "monsoon_collapse"
 },
 {
  "id": "BS02",
  "category": "black_swan",
  "eras": [
   "I"
  ],
  "tone": "event",
  "text": "Geneva Backchannel Breakthrough: envoys of [FACTION_A] and [FACTION_B] met secretly in a Swiss villa; a ceasefire framework for [REGION] is on the table.",
  "swan": "geneva_backchannel"
 },
 {
  "id": "BS03",
  "category": "black_swan",
  "eras": [
   "II"
  ],
  "tone": "event",
  "text": "Paris Secret Channel: a quiet apartment near Paris now hosts talks between [FACTION_A] and [FACTION_B]; bombing pauses are traded for prisoner lists.",
  "swan": "paris_channel"
 },
 {
  "id": "BS04",
  "category": "black_swan",
  "eras": [
   "II"
  ],
  "tone": "event",
  "text": "Superpower Sino-Soviet Split Shock: border clashes on the Ussuri split the socialist camp; [FACTION_A] must now court two rival patrons.",
  "swan": "sino_soviet_split"
 },
 {
  "id": "BS05",
  "category": "black_swan",
  "eras": [
   "II",
   "III"
  ],
  "tone": "event",
  "text": "Early Market Reform: a reformist congress legalized private plots and family workshops years ahead of schedule; [REGION] markets reopened overnight.",
  "swan": "early_doi_moi"
 },
 {
  "id": "BS06",
  "category": "black_swan",
  "eras": [
   "III"
  ],
  "tone": "event",
  "text": "South China Sea Maritime Standoff: a drilling rig escorted by dozens of [FACTION_B] vessels anchored near [REGION]; water cannon and rammings followed.",
  "swan": "scs_standoff"
 },
 {
  "id": "BS07",
  "category": "black_swan",
  "eras": [
   "III"
  ],
  "tone": "event",
  "text": "Semiconductor & Supply-Chain Boom: global chipmakers fleeing concentration risk chose [REGION] for new assembly and test plants run with [FACTION_A].",
  "swan": "semiconductor_boom"
 },
 {
  "id": "BS08",
  "category": "black_swan",
  "eras": [
   "I"
  ],
  "tone": "event",
  "text": "Dien Bien Phu Gamble: [FACTION_B] airlifted a fortified camp into a remote valley in [REGION]; [FACTION_A] is massing guns on the surrounding ridges.",
  "swan": "dbp_gamble"
 },
 {
  "id": "BS09",
  "category": "black_swan",
  "eras": [
   "II"
  ],
  "tone": "event",
  "text": "Gulf of Tonkin Incident: a disputed night clash between patrol boats and destroyers handed [FACTION_B] a blank cheque for open war.",
  "swan": "gulf_of_tonkin"
 },
 {
  "id": "BS10",
  "category": "black_swan",
  "eras": [
   "II"
  ],
  "tone": "event",
  "text": "General Offensive Shock: [FACTION_A] struck dozens of towns at once during the holiday truce; fighting reached the streets of [REGION].",
  "swan": "general_offensive"
 },
 {
  "id": "BS11",
  "category": "black_swan",
  "eras": [
   "II"
  ],
  "tone": "event",
  "text": "Saigon Palace Coup: armored cars surrounded the presidential palace; the [FACTION_B] government changed hands overnight.",
  "swan": "palace_coup"
 },
 {
  "id": "BS12",
  "category": "black_swan",
  "eras": [
   "III"
  ],
  "tone": "event",
  "text": "Northern Border War: [FACTION_B] divisions crossed the frontier near [REGION] to 'teach a lesson'; border towns burned for a month.",
  "swan": "northern_border_war"
 },
 {
  "id": "BS13",
  "category": "black_swan",
  "eras": [
   "III"
  ],
  "tone": "event",
  "text": "Cambodian Intervention: after repeated border massacres, [FACTION_A] columns drove west toward [REGION]; years of occupation and isolation loom.",
  "swan": "cambodian_intervention"
 },
 {
  "id": "BS14",
  "category": "black_swan",
  "eras": [
   "III"
  ],
  "tone": "event",
  "text": "Normalization with Washington: embassies reopened and the trade embargo was lifted; [FACTION_A] gains a new partner against [FACTION_B].",
  "swan": "normalization"
 },
 {
  "id": "BS15",
  "category": "black_swan",
  "eras": [
   "III"
  ],
  "tone": "event",
  "text": "ASEAN Accession: [FACTION_A] joined the regional association, trading its isolation for a seat at every table in [REGION].",
  "swan": "asean_accession"
 },
 {
  "id": "BS16",
  "category": "black_swan",
  "eras": [
   "III"
  ],
  "tone": "event",
  "text": "WTO Accession: [FACTION_A] entered the world trading system; container traffic on [ROUTE] jumped within months.",
  "swan": "wto_accession"
 },
 {
  "id": "BS17",
  "category": "black_swan",
  "eras": [
   "I",
   "II",
   "III"
  ],
  "tone": "event",
  "text": "Typhoon Catastrophe: a super-typhoon made landfall over [REGION], flattening villages and severing [ROUTE].",
  "swan": "typhoon"
 },
 {
  "id": "BS18",
  "category": "black_swan",
  "eras": [
   "I",
   "II"
  ],
  "tone": "event",
  "text": "Early Regional Neutrality Accord: a great-power conference proposed neutralizing [REGION]; both [FACTION_A] and [FACTION_B] face pressure to stand down.",
  "swan": "neutrality_accord"
 },
 {
  "id": "BS19",
  "category": "black_swan",
  "eras": [
   "I",
   "II"
  ],
  "tone": "event",
  "text": "Shifted Superpower Intervention: carrier aircraft struck positions around [REGION] in support of [FACTION_B]; the war has been internationalized.",
  "swan": "shifted_intervention"
 },
 {
  "id": "BS20",
  "category": "black_swan",
  "eras": [
   "I",
   "II"
  ],
  "tone": "event",
  "text": "Land Reform Excesses: tribunals in [REGION] turned on smallholders; [FACTION_A] faces peasant unrest and a humiliating rectification campaign.",
  "swan": "land_reform_excess"
 },
 {
  "id": "BS21",
  "category": "black_swan",
  "eras": [
   "III"
  ],
  "tone": "event",
  "text": "Offshore Oil Discovery: a joint-venture well off [REGION] struck light crude; hard currency for [FACTION_A], new claims from [FACTION_B].",
  "swan": "offshore_oil"
 },
 {
  "id": "BS22",
  "category": "black_swan",
  "eras": [
   "III"
  ],
  "tone": "event",
  "text": "State Cyber-Espionage Campaign: [FACTION_B]-linked intruders were found inside ministries and the [REGION] grid operator.",
  "swan": "cyber_campaign"
 },
 {
  "id": "BS23",
  "category": "black_swan",
  "eras": [
   "III"
  ],
  "tone": "event",
  "text": "Peaceful Reunification Referendum: both governments agreed to a supervised vote; [FACTION_A] and [FACTION_B] campaign across [REGION].",
  "swan": "reunification_referendum"
 },
 {
  "id": "BS24",
  "category": "black_swan",
  "eras": [
   "I",
   "II"
  ],
  "tone": "event",
  "text": "Home-Front Revolt: mass protests in the capitals backing [FACTION_B] demand an end to the war in [REGION]; draft offices burned.",
  "swan": "home_front_revolt"
 },
 {
  "id": "BS25",
  "category": "black_swan",
  "eras": [
   "II"
  ],
  "tone": "event",
  "text": "Trail Interdiction Campaign: a massed air and ground offensive struck [ROUTE]; [FACTION_A]'s pipeline south is under siege.",
  "swan": "trail_interdiction"
 },
 {
  "id": "BS26",
  "category": "black_swan",
  "eras": [
   "III"
  ],
  "tone": "event",
  "text": "Global Financial Contagion: a banking collapse abroad froze export credit; factories in [REGION] cut shifts.",
  "swan": "global_contagion"
 },
 {
  "id": "BS27",
  "category": "black_swan",
  "eras": [
   "III"
  ],
  "tone": "event",
  "text": "Pandemic Lockdown: a novel virus closed borders and ports; [ROUTE] fell silent and [FACTION_A] raced to keep factories in [REGION] open.",
  "swan": "pandemic"
 }
];

  const LEXICON = {
 "I": {
  "regions": [
   "the Tonkin Delta",
   "the Red River Delta",
   "the Viet Bac",
   "Cao Bang",
   "Lang Son",
   "Hoa Binh",
   "Na San",
   "Dien Bien Phu",
   "the Central Highlands",
   "the Annam coast",
   "Cochinchina",
   "the Mekong Delta",
   "the Plain of Reeds",
   "Hue",
   "Haiphong",
   "Thai Nguyen",
   "Ninh Binh",
   "Phat Diem"
  ],
  "routes": [
   "Route Coloniale 4",
   "Route Coloniale 3",
   "Route 6",
   "Route 41",
   "the Chinese border supply corridor",
   "the Red River waterway",
   "the Day River crossings",
   "Route Coloniale 1",
   "the Ca Mau canals"
  ],
  "partners": [
   "Beijing",
   "Moscow",
   "Washington",
   "Paris",
   "London",
   "New Delhi"
  ],
  "targets": {
   "military_clash": [
    "a fortified blockhouse line",
    "the river crossing",
    "a hilltop outpost",
    "the airstrip perimeter",
    "a mountain pass",
    "the provincial citadel",
    "a district post",
    "a supply ford"
   ],
   "convoy_interdiction": [
    "rice and ammunition",
    "fuel drums",
    "artillery shells",
    "medical stores",
    "salt and cloth",
    "mortar rounds"
   ],
   "diplomatic_shift": [
    "an arms credit",
    "formal recognition",
    "a ceasefire draft",
    "an observer mission",
    "a prisoner exchange",
    "a rice-aid package"
   ],
   "covert_op": [
    "a courier network",
    "the cipher room",
    "an informer ring",
    "a radio relay station",
    "the garrison payroll",
    "the order of battle"
   ],
   "economic_shock": [
    "rice harvest",
    "rubber plantations",
    "salt works",
    "the paddy tax",
    "the coal mines",
    "the cloth market"
   ]
  }
 },
 "II": {
  "regions": [
   "the DMZ",
   "Quang Tri",
   "Khe Sanh",
   "the Central Highlands",
   "the Ia Drang Valley",
   "the Iron Triangle",
   "Tay Ninh",
   "the Mekong Delta",
   "Hue",
   "Da Nang",
   "the Saigon outskirts",
   "the A Shau Valley",
   "Binh Dinh",
   "the Plain of Jars",
   "Kontum",
   "Pleiku",
   "An Loc",
   "the U Minh Forest"
  ],
  "routes": [
   "the Ho Chi Minh Trail",
   "the Sihanouk Trail",
   "Route 9",
   "Route 19",
   "Highway 1",
   "the Mekong waterway",
   "Route 13",
   "the Song Be corridor",
   "the coastal sea lanes"
  ],
  "partners": [
   "Moscow",
   "Beijing",
   "Washington",
   "Paris",
   "Canberra",
   "Seoul",
   "Stockholm",
   "New Delhi"
  ],
  "targets": {
   "military_clash": [
    "a firebase",
    "the district headquarters",
    "a helicopter landing zone",
    "the airfield",
    "a strategic hamlet",
    "the provincial capital",
    "a ridge-line bunker complex",
    "the river bridge"
   ],
   "convoy_interdiction": [
    "truck convoys",
    "fuel bladders",
    "rocket rounds",
    "rice stocks",
    "spare parts",
    "anti-aircraft ammunition"
   ],
   "diplomatic_shift": [
    "military aid",
    "a bombing halt",
    "an observer commission",
    "economic credits",
    "a prisoner list",
    "a neutrality proposal"
   ],
   "covert_op": [
    "the radio net",
    "a province chief's office",
    "the fuel dump",
    "the helicopter park",
    "the infiltration timetable",
    "the order of battle"
   ],
   "economic_shock": [
    "rice harvest",
    "the import-commodity program",
    "rubber exports",
    "the fish catch",
    "the currency",
    "the fertilizer supply"
   ]
  }
 },
 "III": {
  "regions": [
   "Ha Long Bay",
   "the Hai Phong port zone",
   "Da Nang",
   "Ho Chi Minh City",
   "the Mekong Delta",
   "the Central Highlands",
   "the Paracel Islands",
   "the Spratly Islands",
   "the Bac Ninh industrial zone",
   "Binh Duong",
   "the Lang Son border",
   "Ha Giang",
   "the Gulf of Tonkin",
   "Hanoi",
   "Quang Ninh",
   "Can Tho",
   "Vung Tau",
   "Nha Trang"
  ],
  "routes": [
   "the North-South Expressway",
   "the Hai Phong-Kunming corridor",
   "the Cai Mep-Thi Vai shipping lane",
   "the South China Sea shipping lanes",
   "the Trans-Asia rail link",
   "the Mekong river corridor",
   "the East-West Economic Corridor",
   "the Lach Huyen deep-water channel"
  ],
  "partners": [
   "ASEAN partners",
   "Tokyo",
   "Seoul",
   "Washington",
   "New Delhi",
   "the European Union",
   "Canberra",
   "Moscow",
   "Singapore"
  ],
  "targets": {
   "military_clash": [
    "an island garrison",
    "a coast guard station",
    "the fishing fleet",
    "a radar site",
    "a border post",
    "an offshore platform"
   ],
   "convoy_interdiction": [
    "electronics shipments",
    "textile orders",
    "coffee exports",
    "rice exports",
    "seafood cargoes",
    "furniture orders",
    "auto parts"
   ],
   "diplomatic_shift": [
    "a free-trade agreement",
    "a maritime code of conduct",
    "a defense cooperation pact",
    "a visa-waiver treaty",
    "an energy transition partnership",
    "a summit communique"
   ],
   "covert_op": [
    "the national power grid",
    "the banking clearing system",
    "a ministry email server",
    "the land registry",
    "the port logistics platform",
    "public procurement"
   ],
   "economic_shock": [
    "smartphone assembly",
    "garment exports",
    "a steel complex",
    "rice exports",
    "an export-processing zone",
    "a trade agreement",
    "coffee",
    "seafood exports"
   ],
   "postwar_development": [
    "a deep-water port",
    "a 500 kV transmission line",
    "a semiconductor packaging plant",
    "a high-speed rail section",
    "a solar farm",
    "an industrial park",
    "a smartphone factory",
    "an R&D center",
    "an LNG terminal",
    "a metro line"
   ]
  }
 }
};

  // Section -> template categories, in fallback order, per era.
  const SECTION_CATEGORIES = {
 "I": {
  "MILITARY": [
   "military_clash"
  ],
  "LOGISTICS": [
   "convoy_interdiction"
  ],
  "DIPLOMACY": [
   "diplomatic_shift"
  ],
  "COVERT": [
   "covert_op"
  ],
  "ECONOMY": [
   "economic_shock"
  ]
 },
 "II": {
  "MILITARY": [
   "military_clash"
  ],
  "LOGISTICS": [
   "convoy_interdiction"
  ],
  "DIPLOMACY": [
   "diplomatic_shift"
  ],
  "COVERT": [
   "covert_op"
  ],
  "ECONOMY": [
   "economic_shock"
  ]
 },
 "III": {
  "MILITARY": [
   "postwar_development",
   "military_clash"
  ],
  "LOGISTICS": [
   "convoy_interdiction",
   "postwar_development"
  ],
  "DIPLOMACY": [
   "diplomatic_shift",
   "military_clash"
  ],
  "COVERT": [
   "covert_op"
  ],
  "ECONOMY": [
   "economic_shock",
   "postwar_development"
  ]
 }
};

  const TEMPLATE_BY_ID = {};
  const SWAN_TEMPLATES = {};
  for (const t of TEMPLATES) {
    TEMPLATE_BY_ID[t.id] = t;
    if (t.swan) (SWAN_TEMPLATES[t.swan] = SWAN_TEMPLATES[t.swan] || []).push(t);
  }

  function placeholdersIn(text) {
    const out = new Set();
    for (const m of String(text).matchAll(PLACEHOLDER_RE)) out.add(m[1]);
    return out;
  }

  function eligible(era, { category = null, tones = null, includeSwans = false } = {}) {
    return TEMPLATES.filter((t) => t.eras.includes(era)
      && (includeSwans || !t.swan)
      && (category === null || t.category === category)
      && (tones === null || tones.includes(t.tone)));
  }

  /** Pick a template unused in the last 12 months: requested categories first, then any non-swan category. */
  function pickTemplate(rng, era, categories, tones, recentIds) {
    const order = [...categories, ...CATEGORIES.filter((c) => c !== 'black_swan')];
    const tried = new Set();
    for (const cat of order) {
      if (tried.has(cat)) continue;
      tried.add(cat);
      const pool = eligible(era, { category: cat, tones }).filter((t) => !recentIds.has(t.id));
      if (pool.length) return pool[rng.randrange(pool.length)];
    }
    return null;
  }

  function swanTemplate(swanKey, recentIds) {
    for (const t of SWAN_TEMPLATES[swanKey] || []) if (!recentIds.has(t.id)) return t;
    return null;
  }

  function fmtDelta(value) {
    return Math.abs(Number(value) || 0).toFixed(1);
  }

  /** Fill every placeholder; anything ctx does not pin is drawn from the era lexicon with rng. */
  function render(template, ctx, rng) {
    const lex = LEXICON[ctx.era || 'I'];
    const choose = (seq) => seq[rng.randrange(seq.length)];
    const values = {};
    for (const name of [...placeholdersIn(template.text)].sort()) {
      if (name === 'FACTION_A') values[name] = String(ctx.faction_a || 'the command');
      else if (name === 'FACTION_B') values[name] = String(ctx.faction_b || 'the enemy');
      else if (name === 'DELTA') values[name] = fmtDelta(ctx.delta || 0);
      else if (name === 'REGION') values[name] = String(ctx.region || choose(lex.regions));
      else if (name === 'ROUTE') values[name] = String(ctx.route || choose(lex.routes));
      else if (name === 'PARTNER') values[name] = String(ctx.partner || choose(lex.partners));
      else if (name === 'TARGET') {
        const targets = lex.targets[template.category] || lex.targets.military_clash;
        values[name] = String(ctx.target || choose(targets));
      }
    }
    let text = template.text.replace(PLACEHOLDER_RE, (m, k) => (k in values ? values[k] : m));
    text = text.replace(DOUBLE_ARTICLE_RE, (m, a) => `${a} `);
    const first = text.charAt(0);
    if (first && first !== first.toUpperCase()) text = first.toUpperCase() + text.slice(1);
    return text;
  }

  function bankStats() {
    const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
    const byEra = { I: 0, II: 0, III: 0 };
    const unknown = [];
    for (const t of TEMPLATES) {
      byCategory[t.category] += 1;
      for (const e of t.eras) byEra[e] += 1;
      const extra = [...placeholdersIn(t.text)].filter((p) => !KNOWN_PLACEHOLDERS.includes(p));
      if (extra.length) unknown.push(`${t.id}:${extra.join(',')}`);
    }
    return {
      total: TEMPLATES.length,
      parameterized: TEMPLATES.filter((t) => placeholdersIn(t.text).size > 0).length,
      by_category: byCategory,
      by_era: byEra,
      era_spans: ERA_SPANS,
      unknown_placeholders: unknown,
      unique_ids: Object.keys(TEMPLATE_BY_ID).length === TEMPLATES.length,
    };
  }

  BC.templates = {
    ERAS, ERA_SPANS, CATEGORIES, KNOWN_PLACEHOLDERS, NO_REPEAT_MONTHS, PLACEHOLDER_RE, TEMPLATES, TEMPLATE_BY_ID,
    SWAN_TEMPLATES, LEXICON, SECTION_CATEGORIES, placeholdersIn, eligible, pickTemplate, swanTemplate, fmtDelta,
    render, bankStats,
  };
})(typeof window !== 'undefined' ? window : globalThis);
