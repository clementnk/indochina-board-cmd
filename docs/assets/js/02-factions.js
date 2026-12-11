// INDOCHINA-2025 // BOARD_CMD — 02-factions.js
// Historical data for the playable factions (BC.factions), loaded before the engine:
//   FACTIONS     8 playable factions (bloc, flag, names, opening offsets, section edges, power, handoff);
//   AGENDAS      each faction's own dated historical objectives;
//   FORKS        each faction's decision points: meet the test to go off-road, miss it and history repeats;
//   RIVAL_OPS    the rival's historical playbook (intel ahead, a dice contest in the op month);
//   IMPROVISED_OPS what the rival does instead once the war has left the historical path;
//   ACTORS/PATRONS/REL_*  relations: other factions and foreign patrons, their scores toward you and history's shifts;
//   HEROES/HERO_FATES     historical heroes & influencers (bonus D20, can be lost);
//   dynamic history       drift rails, name/culture/role pools for generated heroes, order/op/incident templates;
//   war                   provinces, historical targets, battle narration, ally requests, ops fought as battles;
//   weather               weather types and their effects, seasonal climate per region, heroes-in-battle lines.
// Pure data (plus small name functions); 03-engine.js evaluates it deterministically.
(function (root) {
  'use strict';
  const BC = root.BC = root.BC || {};

  // ============================================================================================ playable factions
  // Each faction belongs to one bloc (north = revolutionary, south = Western-aligned), so the bloc status machine
  // still runs the war. A faction adds:
  //   names(era, year) -> its own name pool while it fights (null = use the bloc's names);
  //   start            -> offsets to the opening metrics;
  //   edge             -> success-effect multiplier per section (Eras I–II only);
  //   power            -> added to player power in the theater dynamics (Eras I–II only; minors are weaker);
  //   handoff          -> on/after that month (Era II), command passes to another faction, as it did historically,
  //                       unless an off-road fork set flags.no_handoff.
  const FACTIONS = {
    viet_minh: {
      bloc: 'north', tier: 'major', flag: 'drv', name: 'Viet Minh → DRV', years: '1945–1976', difficulty: 'Standard',
      blurb: 'Ho Chi Minh\'s front and its Democratic Republic. Strong in the field and in the countryside.',
      names: () => null, start: {}, edge: { MILITARY: 1.05 }, power: 0,
    },
    nlf: {
      bloc: 'north', tier: 'minor', flag: 'nlf', name: 'Southern resistance → NLF', years: '1945–1976', difficulty: 'Hard',
      blurb: 'The Nam Bo cadres, then the National Liberation Front (1960) and the PRG (1969). Masters of covert war; thin supply.',
      names: (era, year) => {
        if (era === 'I') return ['the Nam Bo resistance', 'the southern Viet Minh cadres', 'the Plain of Reeds command'];
        if (year < 1960) return ['the southern underground', 'the Nam Bo cadres', 'the stay-behind cadres'];
        const n = ['the NLF', 'the Liberation Armed Forces', 'the National Liberation Front'];
        if (year >= 1969) n.push('the PRG');
        return n;
      },
      start: { covert: 12, logistics: -6, diplomacy: -6, volatility: 4 },
      edge: { COVERT: 1.3, MILITARY: 1.05, DIPLOMACY: 0.9 }, power: -0.14,
    },
    pathet_lao: {
      bloc: 'north', tier: 'minor', flag: 'lao', name: 'Lao Issara → Pathet Lao', years: '1945–1975', difficulty: 'Very hard',
      blurb: 'Lao independence fighters, from 1950 the Pathet Lao, allied to the Viet Minh. The trail runs through their hills.',
      names: (era, year) => {
        if (era === 'I' && year < 1950) return ['the Lao Issara', 'the Lao resistance', 'the Lao independence fighters'];
        const n = ['the Pathet Lao', 'the Lao liberation forces', 'the Lao Resistance Government'];
        if (era === 'II' && year >= 1956) n[2] = 'the Lao Patriotic Front';
        return n;
      },
      start: { logistics: 6, economy: -10, diplomacy: -8 },
      edge: { LOGISTICS: 1.3, COVERT: 1.1, ECONOMY: 0.85 }, power: -0.24,
    },
    french_union: {
      bloc: 'south', tier: 'major', flag: 'fra', name: 'French Union', years: '1945–1956', difficulty: 'Standard',
      blurb: 'The French Far East Expeditionary Corps. Heavy firepower and Western aid. It hands command to Saigon in April 1956.',
      names: (era) => (era === 'II' ? ['the French Union', 'the Expeditionary Force', 'the French High Command'] : null),
      start: {}, edge: { MILITARY: 1.1 }, power: 0,
      handoff: { ym: [1956, 4], to: 'state_of_vietnam',
        text: 'The last units of the French Expeditionary Corps sail from Saigon (April 1956); command passes to the Vietnamese national government.' },
    },
    state_of_vietnam: {
      bloc: 'south', tier: 'major', flag: 'sov', name: 'State of Vietnam → RVN', years: '1949–1975', difficulty: 'Hard',
      blurb: 'Bao Dai\'s associated state, the Republic of Vietnam from 1955. Weak at first, but it gets more out of aid and markets.',
      names: (era, year) => {
        if (era !== 'I') return null;
        if (year < 1949) return ['the Provisional Central Government', 'the Vietnamese nationalists', 'the Hanoi provisional cabinet'];
        return ['the State of Vietnam', 'the Vietnamese National Army', "Bao Dai's government"];
      },
      start: { diplomacy: -8, logistics: -10, volatility: 6, economy: 2 },
      edge: { ECONOMY: 1.15, DIPLOMACY: 1.1, MILITARY: 0.9 }, power: -0.12,
    },
    cao_dai: {
      bloc: 'south', tier: 'minor', flag: 'caodai', name: 'Cao Dai army', years: '1945–1956', difficulty: 'Very hard',
      blurb: 'The armed wing of the Tay Ninh religious movement, allied to the French. Its army joins the national army in 1956.',
      names: () => ['the Cao Dai army', 'the Tay Ninh Holy See', 'the Cao Dai militia'],
      start: { covert: 10, logistics: -14, diplomacy: -12, economy: -6 },
      edge: { COVERT: 1.3, ECONOMY: 1.1, MILITARY: 0.85 }, power: -0.24,
      handoff: { ym: [1956, 2], to: 'state_of_vietnam',
        text: 'The Cao Dai army is folded into the national army (February 1956); command passes to the Saigon government.' },
    },
    hoa_hao: {
      bloc: 'south', tier: 'minor', flag: 'hoahao', name: 'Hoa Hao militia', years: '1945–1956', difficulty: 'Very hard',
      blurb: 'The armed Buddhist reform sect of the western Mekong Delta. Fierce, local and poorly connected abroad.',
      names: () => ['the Hoa Hao army', 'the Hoa Hao militia', 'the western Delta sect forces'],
      start: { covert: 8, logistics: -12, diplomacy: -14, economy: -4, volatility: 8 },
      edge: { MILITARY: 1.1, COVERT: 1.2, DIPLOMACY: 0.8 }, power: -0.24,
      handoff: { ym: [1956, 4], to: 'state_of_vietnam',
        text: 'The last Hoa Hao field commander is captured (April 1956); the sect militias are absorbed and command passes to the Saigon government.' },
    },
    royal_lao: {
      bloc: 'south', tier: 'minor', flag: 'rlg', name: 'Kingdom of Laos', years: '1945–1975', difficulty: 'Very hard',
      blurb: 'The Royal Lao Government in Vientiane, an associated state of the French Union. Diplomacy is its strongest weapon.',
      names: () => ['the Royal Lao Government', 'Vientiane', 'the Royal Lao Army'],
      start: { diplomacy: 4, logistics: -14, economy: -10 },
      edge: { DIPLOMACY: 1.3, ECONOMY: 0.9, MILITARY: 0.85 }, power: -0.24,
    },
  };
  const DEFAULT_FACTION = { north: 'viet_minh', south: 'french_union' };

  // ============================================================================================ shared schema
  // Everything below is declarative data that 03-engine.js evaluates.
  //   when  : { era: [...], structure: [...], status: [...], us: bool, flag: 'k', noFlag: 'k' } (all optional)
  //   goal  : [{ stat, gte } | { stat, lte }]. Stats: control, north_share, logistics, diplomacy, economy, exhaustion,
  //           volatility, covert, rival_strength, gdp, trade, maritime, stability, tech.
  //   effect: the engine's effect bundle: control, share, player{}, rival{}, north{}, south{}, pressure{}, flags{},
  //           status, plus unify: 'north'|'south' (forks only).

  // ============================================================================================ 1) agendas
  // Each faction's own historical objectives. From `ym`, the objective is open for `months`; it succeeds the first
  // month-end its goal is met, and fails at the deadline. Only the faction commanding at `ym` receives it.
  const ag = (key, ym, months, title, brief, goal, reward, penalty, when = null) =>
    ({ key, ym, months, title, brief, goal, reward, penalty, when });
  const AGENDAS = {
    viet_minh: [
      ag('vm_viet_bac', [1947, 10], 4, 'Hold the Viet Bac redoubt',
        'French columns and paratroopers are converging on the northern mountain base. Keep the leadership and the front intact.',
        [{ stat: 'control', gte: 44 }],
        { text: 'The Viet Bac holds; the French pincers close on empty jungle.', effect: { player: { diplomacy: 3, logistics: 3 } } },
        { text: 'The Viet Bac base is overrun in places; depots and printing presses are lost.', effect: { player: { logistics: -4, exhaustion: 3 } } },
        { structure: ['colonial'] }),
      ag('vm_border', [1950, 9], 3, 'Open the Chinese border',
        'Clear the French posts along Route Coloniale 4 so supplies from the new People\'s Republic can flow.',
        [{ stat: 'logistics', gte: 50 }],
        { text: 'The border is open: Chinese trucks and advisers cross at Cao Bang and Lang Son.', effect: { player: { logistics: 6 }, control: 2 } },
        { text: 'The border posts hold out; supplies still move by porter over the passes.', effect: { player: { logistics: -3 } } },
        { structure: ['colonial'] }),
      ag('vm_dbp', [1954, 3], 3, 'Win at Dien Bien Phu',
        'Take the fortified valley before the Geneva Conference decides the future of Indochina.',
        [{ stat: 'control', gte: 52 }],
        { text: 'The fortified valley falls; the delegates at Geneva negotiate under its shadow.', effect: { control: 4, pressure: { ceasefire: 0.4 } } },
        { text: 'The siege drags on and bleeds the assault divisions white.', effect: { player: { exhaustion: 5 } } },
        { structure: ['colonial'] }),
      ag('vm_trail', [1959, 5], 12, 'Open the Truong Son trail',
        'Group 559 must build a supply route through the mountains and Laos to the southern battlefields.',
        [{ stat: 'logistics', gte: 55 }],
        { text: 'The Truong Son trail is open: porters, bicycles and soon trucks move south under the canopy.', effect: { player: { logistics: 6, covert: 3 }, control: 1.5 } },
        { text: 'The trail is still a footpath; the southern fronts starve for weapons.', effect: { player: { logistics: -4 } } },
        { structure: ['partition'] }),
      ag('vm_hcm', [1975, 3], 3, 'Ho Chi Minh Campaign',
        'One final general offensive: from the Central Highlands to Saigon before the rainy season.',
        [{ stat: 'control', gte: 64 }],
        { text: 'The columns roll faster than the plan; the southern defense lines collapse one after another.', effect: { control: 6 } },
        { text: 'The offensive stalls short of Saigon; the divisions dig in for another year.', effect: { player: { exhaustion: 4 } } },
        { structure: ['partition'] }),
    ],
    nlf: [
      ag('nlf_nambo', [1945, 10], 3, 'Resist the return to Saigon',
        'French troops are retaking Saigon behind the British. Melt into the Plain of Reeds and keep the cadres alive.',
        [{ stat: 'covert', gte: 50 }],
        { text: 'The Nam Bo cadres slip out of Saigon intact and build bases in the Plain of Reeds.', effect: { player: { covert: 4 } } },
        { text: 'The Saigon committees are broken up and many cadres are arrested.', effect: { control: -1.5, player: { covert: -3 } } }),
      ag('nlf_stay', [1954, 9], 6, 'Hide the stay-behind cadres',
        'Most units regroup north under the settlement, but the best cadres must stay hidden in the south.',
        [{ stat: 'covert', gte: 55 }],
        { text: 'Thousands of cadres stay behind, arms buried, networks intact.', effect: { player: { covert: 5 } } },
        { text: 'The stay-behind networks are thin and easily exposed.', effect: { player: { covert: -5 }, control: -1 } },
        { structure: ['partition'] }),
      ag('nlf_dong_khoi', [1960, 1], 6, 'Concerted uprising (Dong Khoi)',
        'Start in Ben Tre: villages rise, expel Saigon\'s officials and form liberated zones.',
        [{ stat: 'control', gte: 50 }, { stat: 'covert', gte: 55 }],
        { text: 'The uprising spreads from Ben Tre across the Mekong Delta; whole districts slip from Saigon\'s grip.', effect: { control: 2.5, player: { covert: 3 } } },
        { text: 'The uprising is crushed district by district.', effect: { player: { volatility: 4, covert: -3 } } },
        { structure: ['partition'] }),
      ag('nlf_ap_bac', [1963, 1], 3, 'Beat the helicopter war',
        'Show that guerrilla units can stand and fight against helicopters and armored personnel carriers.',
        [{ stat: 'control', gte: 52 }],
        { text: 'At Ap Bac a guerrilla battalion shoots down helicopters and walks away; the world press takes note.', effect: { player: { diplomacy: 4 }, control: 1.5 } },
        { text: 'The new helicopter tactics catch the guerrilla battalions in the open.', effect: { player: { exhaustion: 4 } } },
        { structure: ['partition'] }),
      ag('nlf_prg', [1969, 6], 6, 'Form a Provisional Revolutionary Government',
        'Turn the Front into a government that can sit at the Paris table.',
        [{ stat: 'diplomacy', gte: 50 }],
        { text: 'The PRG is recognized by two dozen governments and takes its seat in Paris.', effect: { player: { diplomacy: 6 }, pressure: { drawdown: 0.3 } } },
        { text: 'The PRG is dismissed abroad as a front for Hanoi.', effect: { player: { diplomacy: -3 } } },
        { structure: ['partition'] }),
    ],
    pathet_lao: [
      ag('pl_thakhek', [1946, 3], 3, 'Defend Thakhek',
        'French columns are retaking Laos. Hold the Mekong town long enough to save the independence government.',
        [{ stat: 'control', gte: 44 }],
        { text: 'Thakhek holds long enough for the Lao Issara government to escape intact.', effect: { player: { diplomacy: 3 } } },
        { text: 'Thakhek falls; the Lao Issara flees across the Mekong into exile in Thailand.', effect: { player: { logistics: -3, exhaustion: 2 } } }),
      ag('pl_sam_neua', [1953, 4], 3, 'Liberate Sam Neua',
        'A joint offensive with the Viet Minh into upper Laos to win a base area of your own.',
        [{ stat: 'logistics', gte: 45 }],
        { text: 'Sam Neua is liberated: the Pathet Lao finally holds a capital of its own.', effect: { control: 2.5, player: { logistics: 3 } } },
        { text: 'The offensive runs out of rice and porters in the hills.', effect: { player: { exhaustion: 3 } } },
        { structure: ['colonial'] }),
      ag('pl_regroup', [1954, 8], 6, 'Regroup in Phongsaly and Houaphanh',
        'The settlement grants two northern provinces. Hold them as a political base.',
        [{ stat: 'diplomacy', gte: 30 }],
        { text: 'The two regroupment provinces become a functioning liberated zone.', effect: { player: { diplomacy: 3 } } },
        { text: 'Royal troops press into the regroupment provinces.', effect: { player: { volatility: 4 } } }),
      ag('pl_jars', [1961, 1], 4, 'Seize the Plain of Jars',
        'Take the strategic plateau and its airfields together with the neutralists.',
        [{ stat: 'control', gte: 50 }],
        { text: 'The Plain of Jars is taken; Soviet airlifts land at its airstrips.', effect: { player: { logistics: 5 }, control: 2 } },
        { text: 'The plateau changes hands twice and is lost again.', effect: { player: { exhaustion: 4 } } },
        { era: ['II'] }),
      ag('pl_panhandle', [1965, 6], 12, 'Guard the trail through the panhandle',
        'The southern supply corridor runs through your zone. Keep it open under the bombing.',
        [{ stat: 'logistics', gte: 55 }],
        { text: 'The panhandle corridor stays open despite the bombing.', effect: { player: { logistics: 5 } } },
        { text: 'Air strikes and commando raids choke the panhandle corridor.', effect: { player: { logistics: -5 } } },
        { era: ['II'] }),
    ],
    french_union: [
      ag('fu_return', [1945, 10], 3, 'Retake Saigon and Cochinchina',
        'Leclerc\'s expeditionary corps lands behind the British. Restore French authority in the south.',
        [{ stat: 'control', gte: 55 }],
        { text: 'Saigon and the main Delta towns are back under French control.', effect: { player: { logistics: 3, diplomacy: 2 } } },
        { text: 'The Delta stays in revolt; French columns control only the roads by day.', effect: { player: { volatility: 4 } } }),
      ag('fu_lea', [1947, 10], 3, 'Operation Lea',
        'Strike the Viet Bac with paratroopers and river columns, and capture the revolutionary leadership.',
        [{ stat: 'control', gte: 56 }],
        { text: 'The Viet Bac operation wrecks enemy depots and scatters the command.', effect: { control: 2, rival: { strength: -4 } } },
        { text: 'The leadership escapes; the columns withdraw from the mountains empty-handed.', effect: { player: { exhaustion: 4 } } },
        { structure: ['colonial'] }),
      ag('fu_delattre', [1951, 1], 6, 'The De Lattre line',
        'Ring the Red River Delta with concrete forts and hold it against the general offensive.',
        [{ stat: 'control', gte: 50 }, { stat: 'logistics', gte: 50 }],
        { text: 'The Delta line holds; enemy divisions break against it at Vinh Yen and Mao Khe.', effect: { control: 2, player: { diplomacy: 3 } } },
        { text: 'The fort line is porous; enemy regiments infiltrate the Delta at will.', effect: { control: -2 } },
        { structure: ['colonial'] }),
      ag('fu_navarre', [1953, 7], 6, 'The Navarre Plan',
        'Build a mobile reserve with American money and retake the initiative before negotiations.',
        [{ stat: 'economy', gte: 45 }, { stat: 'logistics', gte: 55 }],
        { text: 'New mobile groups take the field; the enemy is kept off balance.', effect: { player: { logistics: 4 }, rival: { strength: -4 } } },
        { text: 'The plan never gets its reserve; garrisons stay tied to their forts.', effect: { player: { exhaustion: 4 } } },
        { structure: ['colonial'] }),
      ag('fu_dbp', [1954, 3], 2, 'Hold Dien Bien Phu',
        'The fortified valley must hold under siege until the diplomats meet in Geneva.',
        [{ stat: 'control', gte: 48 }],
        { text: 'The valley garrison holds; the besiegers bleed in human-wave assaults.', effect: { control: 3, rival: { strength: -6 } } },
        { text: 'The strongpoints fall one by one; the airstrip is lost.', effect: { control: -3, pressure: { ceasefire: 0.4 } } },
        { structure: ['colonial'] }),
    ],
    state_of_vietnam: [
      ag('sov_elysee', [1949, 3], 6, 'Build an associated state',
        'The Elysee Accords make Vietnam an associated state. Win recognition and real authority.',
        [{ stat: 'diplomacy', gte: 45 }],
        { text: 'Washington and London recognize the State of Vietnam; ministries start to function.', effect: { player: { diplomacy: 4, economy: 2 } } },
        { text: 'The new state is seen as a French puppet at home and abroad.', effect: { player: { volatility: 4 } } },
        { era: ['I'] }),
      ag('sov_army', [1951, 7], 9, 'Raise the Vietnamese National Army',
        'General mobilization: build divisions of your own so the war stops being France\'s war.',
        [{ stat: 'logistics', gte: 50 }],
        { text: 'National divisions take over whole sectors from French units.', effect: { player: { logistics: 4 }, control: 1 } },
        { text: 'Draft dodging and desertion gut the new divisions.', effect: { player: { exhaustion: 3 } } },
        { era: ['I'] }),
      ag('sov_saigon', [1955, 4], 3, 'The Battle for Saigon',
        'The Binh Xuyen gangsters and the armed sects defy the government. Break them.',
        [{ stat: 'covert', gte: 45 }],
        { text: 'The Binh Xuyen is driven out of Saigon into the Rung Sat swamps.', effect: { player: { stability: 4, volatility: -6 } } },
        { text: 'Street fighting in Cholon leaves the government shaken.', effect: { player: { volatility: 6 } } },
        { era: ['II'] }),
      ag('sov_land', [1957, 1], 12, 'Land development',
        'Resettle refugees, redistribute rice land and build a rural economy.',
        [{ stat: 'economy', gte: 50 }],
        { text: 'Rice exports recover and the refugee settlements take root.', effect: { player: { economy: 4, gdp: 2, stability: 2 } } },
        { text: 'Reform stalls; landlords return behind the troops.', effect: { player: { volatility: 4 } } },
        { structure: ['partition'] }),
      ag('sov_hamlets', [1962, 3], 12, 'Strategic Hamlet Program',
        'Wall the villages off from the insurgency with fortified hamlets.',
        [{ stat: 'covert', gte: 50 }, { stat: 'volatility', lte: 55 }],
        { text: 'The hamlets hold; insurgent recruiting dries up in the core provinces.', effect: { control: 2, player: { covert: 3 } } },
        { text: 'Forced relocation turns villagers against the government.', effect: { player: { volatility: 6 }, control: -1.5 } },
        { structure: ['partition'] }),
      ag('sov_vietnamization', [1969, 6], 24, 'Vietnamization',
        'Western troops are leaving. Take over the whole war with your own forces.',
        [{ stat: 'logistics', gte: 60 }],
        { text: 'The army fights alone and holds; the drawdown does not become a collapse.', effect: { player: { logistics: 5, diplomacy: 2 } } },
        { text: 'Without Western firepower the army is stretched thin.', effect: { player: { exhaustion: 5 } } },
        { structure: ['partition'] }),
    ],
    cao_dai: [
      ag('cd_rally', [1947, 1], 6, 'Rally to the French',
        'An accord with the French brings weapons and pay in exchange for fighting the Viet Minh.',
        [{ stat: 'diplomacy', gte: 30 }],
        { text: 'French weapons and pay arrive at the Holy See.', effect: { player: { logistics: 6 } } },
        { text: 'The French arm you only grudgingly.', effect: { player: { logistics: -3 } } }),
      ag('cd_tayninh', [1949, 1], 12, 'Hold Tay Ninh province',
        'Make the province a self-governing sanctuary of the faith.',
        [{ stat: 'control', gte: 50 }],
        { text: 'Tay Ninh becomes an orderly fief of the Holy See.', effect: { player: { economy: 3, stability: 3 } } },
        { text: 'Viet Minh units raid deep into the province.', effect: { control: -2 } }),
      ag('cd_third_force', [1951, 6], 6, 'A third force',
        'Colonel Trinh Minh The breaks away to fight both the French and the Viet Minh. Use him or contain him.',
        [{ stat: 'covert', gte: 55 }],
        { text: 'The breakaway force fights the Viet Minh in your name.', effect: { player: { covert: 4, diplomacy: 2 } } },
        { text: 'The breakaway splits the army and shocks the French.', effect: { player: { volatility: 5 } } },
        { era: ['I'] }),
      ag('cd_front', [1955, 3], 2, 'United Front against Diem',
        'Join the sects\' front to defend your autonomy against the new prime minister.',
        [{ stat: 'diplomacy', gte: 35 }],
        { text: 'The sect front forces concessions from Saigon.', effect: { player: { diplomacy: 3 }, control: 1 } },
        { text: 'The front collapses as generals are bought off one by one.', effect: { player: { volatility: 5 } } },
        { era: ['II'] }),
    ],
    hoa_hao: [
      ag('hh_founder', [1947, 4], 6, 'Avenge Huynh Phu So',
        'The prophet-founder has been killed by the Viet Minh. Keep the faithful united and armed.',
        [{ stat: 'covert', gte: 50 }],
        { text: 'The sect closes ranks; Viet Minh cadres are driven from its villages.', effect: { player: { covert: 4 }, rival: { strength: -3 } } },
        { text: 'The sect splinters among rival commanders.', effect: { player: { volatility: 4 } } }),
      ag('hh_delta', [1948, 6], 12, 'Hold the western Delta',
        'Long Xuyen, Chau Doc and the Bassac must stay in Hoa Hao hands.',
        [{ stat: 'control', gte: 50 }],
        { text: 'The western Delta becomes Hoa Hao country.', effect: { player: { economy: 4 } } },
        { text: 'Viet Minh units cut the canals between the sect villages.', effect: { player: { economy: -3 } } }),
      ag('hh_rice', [1951, 1], 12, 'Rice for the war',
        'Tax and guard the Bassac rice trade to pay the militia.',
        [{ stat: 'economy', gte: 45 }],
        { text: 'Rice taxes fill the militia\'s war chest.', effect: { player: { economy: 3, logistics: 3 } } },
        { text: 'The rice barges are ambushed and the militia goes unpaid.', effect: { player: { logistics: -3 } } },
        { era: ['I'] }),
      ag('hh_ba_cut', [1955, 6], 6, 'Ba Cut\'s war',
        'The government army is coming for the sect. Fight from the swamps along the Cambodian border.',
        [{ stat: 'covert', gte: 55 }],
        { text: 'Government columns lose their way in the swamps; the militia survives.', effect: { player: { covert: 4 } } },
        { text: 'Sect strongholds fall one by one.', effect: { player: { exhaustion: 4 } } },
        { era: ['II'] }),
    ],
    royal_lao: [
      ag('rl_return', [1946, 4], 3, 'Restore the crown',
        'French troops return to Vientiane and Luang Prabang. Rebuild royal authority with them.',
        [{ stat: 'control', gte: 50 }],
        { text: 'The king is restored and a unified kingdom proclaimed.', effect: { player: { diplomacy: 3 } } },
        { text: 'The provinces stay in the hands of local strongmen.', effect: { player: { volatility: 3 } } }),
      ag('rl_sovereignty', [1953, 10], 3, 'Full sovereignty',
        'Negotiate the Franco-Lao treaty that ends French control of foreign affairs and defense.',
        [{ stat: 'diplomacy', gte: 50 }],
        { text: 'The treaty is signed: Laos is fully sovereign within the French Union.', effect: { player: { diplomacy: 5 } } },
        { text: 'Paris delays; the kingdom looks like a protectorate.', effect: { player: { diplomacy: -3 } } },
        { era: ['I'] }),
      ag('rl_coalition', [1957, 11], 6, 'The first coalition',
        'Bring the Pathet Lao into a national government and reintegrate its two provinces.',
        [{ stat: 'diplomacy', gte: 55 }],
        { text: 'The coalition government is sworn in; the two provinces return to royal administration.', effect: { player: { exhaustion: -4, volatility: -4 }, pressure: { neutrality: 0.2 } } },
        { text: 'The coalition collapses amid arrests and walkouts.', effect: { player: { volatility: 5 } } },
        { era: ['II'] }),
      ag('rl_nam_tha', [1962, 5], 2, 'Hold Nam Tha',
        'The northwestern garrison is surrounded. Hold it while the great powers negotiate.',
        [{ stat: 'control', gte: 48 }],
        { text: 'Nam Tha holds; the royal army keeps its northern anchor.', effect: { control: 2 } },
        { text: 'The garrison flees to the Mekong; the rout brings outside troops to the Thai border.', effect: { control: -2, pressure: { neutrality: 0.2 } } },
        { era: ['II'] }),
      ag('rl_vientiane', [1973, 2], 6, 'The Vientiane Agreement',
        'A last ceasefire and coalition. Make it stick before the region falls.',
        [{ stat: 'diplomacy', gte: 55 }],
        { text: 'The ceasefire holds and the coalition government starts working.', effect: { player: { exhaustion: -5 }, pressure: { neutrality: 0.3 } } },
        { text: 'The agreement is honored by no one.', effect: { player: { volatility: 4 } } },
        { era: ['II'] }),
    ],
  };

  // ============================================================================================ 2) decision points (forks)
  // At `ym`, if the faction is commanding and `when` matches, the fork is decided. The off-road branch (alternate
  // history) is taken only when the `test` is met AND the player's stance for that fork is 'off' (the default;
  // the player can switch it to 'hist' to follow history on purpose). Forks are shown 12 months ahead.
  const fk = (key, ym, title, when, test, off, hist) => ({ key, ym, title, when, test, off, hist });
  const FORKS = {
    viet_minh: [
      fk('vm_fontainebleau', [1946, 9], 'Fontainebleau talks', { status: ['august_revolution'] },
        [{ stat: 'diplomacy', gte: 42 }, { stat: 'control', gte: 48 }],
        { title: 'A real treaty at Fontainebleau', text: 'Fontainebleau succeeds: a full treaty replaces the modus vivendi and open war is postponed by a year.',
          effect: { flags: { war_delay: true }, player: { exhaustion: -3, economy: 4 }, pressure: { ceasefire: 0.3 } } },
        { title: 'Talks fail', text: 'The Fontainebleau talks fail; the delegation sails home with only a modus vivendi.' }),
      fk('vm_elections', [1956, 7], 'The 1956 elections', { structure: ['partition'] },
        [{ stat: 'control', gte: 54 }, { stat: 'diplomacy', gte: 55 }],
        { title: 'The elections are held', text: 'Under international pressure the nationwide elections are held after all; the northern list wins.',
          effect: { unify: 'north' } },
        { title: 'The elections pass unheld', text: null }),
    ],
    nlf: [
      fk('nlf_no_regroup', [1954, 10], 'Regroup north or fight on?', { structure: ['partition'] },
        [{ stat: 'covert', gte: 70 }],
        { title: 'The south fights on', text: 'The southern cadres refuse to regroup north; the armed struggle in the south never stops.',
          effect: { flags: { early_insurgency: true }, player: { covert: 3, volatility: 3 } } },
        { title: 'Regroupment', text: 'Southern regiments board Polish and Soviet ships for the north; the cadres left behind go quiet.' }),
      fk('nlf_neutral_south', [1969, 6], 'A neutral south?', { structure: ['partition'] },
        [{ stat: 'diplomacy', gte: 55 }, { stat: 'covert', gte: 60 }],
        { title: 'A neutral southern government', text: 'The PRG declares for a neutral, separate south; Hanoi reluctantly accepts a coalition track.',
          effect: { pressure: { neutrality: 1.0 }, player: { exhaustion: -4 } } },
        { title: 'Hanoi\'s southern arm', text: 'The PRG is proclaimed as Hanoi\'s southern arm; the war for unification goes on.' }),
    ],
    pathet_lao: [
      fk('pl_neutral_laos', [1962, 7], 'The Geneva neutrality of Laos', { era: ['II'] },
        [{ stat: 'diplomacy', gte: 50 }],
        { title: 'A neutral Laos holds', text: 'The Lao coalition holds: a genuinely neutral Laos closes its territory to both sides.',
          effect: { player: { exhaustion: -6, economy: 5, diplomacy: 5 }, north: { logistics: -6 }, pressure: { neutrality: 0.4 } } },
        { title: 'The coalition collapses', text: 'The 1962 coalition collapses within a year; the trail stays open and the war resumes.' }),
    ],
    french_union: [
      fk('fu_vulture', [1954, 4], 'Operation Vulture', { structure: ['colonial'] },
        [{ stat: 'diplomacy', gte: 58 }],
        { title: 'Washington strikes', text: 'Operation Vulture: American heavy bombers strike the siege lines around Dien Bien Phu.',
          effect: { share: -5, north: { strength: -10 }, pressure: { ceasefire: -0.3 } } },
        { title: 'Washington declines', text: 'Washington declines to bomb; the valley garrison is left to its fate.' }),
      fk('fu_stay', [1956, 3], 'Stay or leave?', { era: ['II'] },
        [{ stat: 'control', gte: 55 }, { stat: 'diplomacy', gte: 50 }],
        { title: 'France stays', text: 'Paris refuses to withdraw: the Expeditionary Corps stays on as the south\'s shield.',
          effect: { flags: { no_handoff: true }, player: { logistics: 5, volatility: 5, diplomacy: -4 } } },
        { title: 'France leaves', text: null }),
    ],
    state_of_vietnam: [
      fk('sov_bao_dai', [1955, 10], 'The 1955 referendum', { era: ['II'] },
        [{ stat: 'diplomacy', gte: 55 }],
        { title: 'Bao Dai keeps the throne', text: 'Bao Dai survives the referendum and courts a neutralist settlement with the north.',
          effect: { pressure: { neutrality: 0.8 }, player: { volatility: -3 } } },
        { title: 'The Republic is proclaimed', text: 'Ngo Dinh Diem wins a rigged referendum and proclaims the Republic of Vietnam.',
          effect: { player: { volatility: 2, diplomacy: -1 } } }),
      fk('sov_coup', [1963, 11], 'The generals\' plot', { structure: ['partition'] },
        [{ stat: 'volatility', lte: 45 }, { stat: 'covert', gte: 58 }],
        { title: 'The plot is exposed', text: 'The generals\' plot is exposed; the government survives and steadies.',
          effect: { player: { volatility: -5, diplomacy: -3 } } },
        { title: 'The coup succeeds', text: 'The generals overthrow the president; a carousel of juntas follows.',
          effect: { player: { volatility: 6 } } }),
    ],
    cao_dai: [
      fk('cd_refuse', [1956, 1], 'Integration into the national army', { era: ['II'] },
        [{ stat: 'covert', gte: 55 }, { stat: 'control', gte: 52 }],
        { title: 'The Holy See refuses', text: 'The Holy See refuses integration; the Cao Dai army fights on as an independent force.',
          effect: { flags: { no_handoff: true }, player: { volatility: 6, diplomacy: -5 } } },
        { title: 'Integration', text: null }),
    ],
    hoa_hao: [
      fk('hh_refuse', [1956, 3], 'The dragnet closes', { era: ['II'] },
        [{ stat: 'covert', gte: 62 }, { stat: 'control', gte: 50 }],
        { title: 'Ba Cut escapes', text: 'Ba Cut slips through the dragnet; the Hoa Hao militias fight on in the western Delta.',
          effect: { flags: { no_handoff: true }, player: { volatility: 5, diplomacy: -4 } } },
        { title: 'Capture', text: null }),
    ],
    royal_lao: [
      fk('rl_kong_le', [1960, 8], 'Captain Kong Le\'s coup', { era: ['II'] },
        [{ stat: 'volatility', lte: 45 }, { stat: 'covert', gte: 52 }],
        { title: 'The coup is foiled', text: 'Kong Le\'s coup is foiled in Vientiane; the royal army stays united.',
          effect: { player: { volatility: -5 }, control: 2 } },
        { title: 'The coup succeeds', text: 'Captain Kong Le seizes Vientiane; the kingdom splinters into three camps.',
          effect: { player: { volatility: 6 }, control: -2 } }),
      fk('rl_neutral', [1962, 7], 'The Geneva neutrality of Laos', { era: ['II'] },
        [{ stat: 'diplomacy', gte: 55 }],
        { title: 'A neutral kingdom', text: 'A genuinely neutral Laos: the trail is closed and the kingdom sits out the war.',
          effect: { player: { exhaustion: -6 }, north: { logistics: -8 }, pressure: { neutrality: 0.5 } } },
        { title: 'Neutrality fails', text: 'The neutral coalition fails; Laos slides back into the war.' }),
    ],
  };

  // ============================================================================================ 3) rival playbook
  // The rival's own historical operations. bloc = the rival's bloc ('north', 'south', or 'regional' in Era III).
  // Intel arrives `warn` months ahead. In the op month the rival attacks: 4d6 × strength/50 + 2 + 1.5 × power, against the
  // player's defense from the dice committed to the `counter` section. Effects are from the player's point of view.
  // When the world has left the historical path, the rival adapts: it retargets your weakest section, attacks
  // harder, and improvises extra operations (IMPROVISED_OPS).
  const op = (key, bloc, ym, name, plan, counter, power, when, win, lose) =>
    ({ key, bloc, ym, name, plan, counter, power, when, win, lose, warn: 3 });
  const RIVAL_OPS = [
    // ---------------------------------------------------------------- the Western-aligned bloc (vs a revolutionary player)
    op('lea', 'south', [1947, 10], 'Operation Lea', 'An airborne drop on the Viet Bac to capture the revolutionary leadership.',
      'MILITARY', 2, { structure: ['colonial'] },
      { control: -3, player: { diplomacy: -2 } }, { rival: { strength: -5 }, player: { diplomacy: 2 } }),
    op('delattre', 'south', [1951, 3], 'The De Lattre line', 'Concrete forts ring the Red River Delta to seal off its rice and recruits.',
      'LOGISTICS', 2, { structure: ['colonial'] },
      { player: { logistics: -4, economy: -2 } }, { rival: { logistics: -3 } }),
    op('lorraine', 'south', [1952, 10], 'Operation Lorraine', 'An armored thrust up the Clear River toward the Phu Doan supply depots.',
      'LOGISTICS', 2, { structure: ['colonial'] },
      { player: { logistics: -5 } }, { rival: { strength: -5 } }),
    op('castor', 'south', [1953, 11], 'Operation Castor', 'Paratroopers seize the valley of Dien Bien Phu to bait a set-piece battle.',
      'MILITARY', 3, { structure: ['colonial'] },
      { control: -2, player: { exhaustion: 3 } }, { rival: { strength: -6 }, pressure: { ceasefire: 0.2 } }),
    op('law_1059', 'south', [1959, 5], 'Law 10/59', 'Military tribunals tour the south to hunt down the stay-behind cadres.',
      'COVERT', 2, { structure: ['partition'] },
      { player: { covert: -6 }, control: -1.5 }, { player: { covert: 3 }, rival: { diplomacy: -3 } }),
    op('hamlets', 'south', [1962, 3], 'Strategic hamlets', 'Villages are fenced into fortified hamlets to cut the guerrillas off from the people.',
      'COVERT', 2, { structure: ['partition'] },
      { control: -2, player: { covert: -4 } }, { control: 1.5, rival: { diplomacy: -3 } }),
    op('rolling_thunder', 'south', [1965, 3], 'Operation Rolling Thunder', 'Sustained bombing of the northern rail lines, bridges and fuel depots.',
      'LOGISTICS', 4, { structure: ['partition'], us: true },
      { player: { logistics: -7, economy: -4 } }, { rival: { diplomacy: -4 }, pressure: { drawdown: 0.2 } }),
    op('junction_city', 'south', [1967, 2], 'Operation Junction City', 'A multi-division sweep into War Zone C to destroy the southern headquarters.',
      'MILITARY', 4, { structure: ['partition'], us: true },
      { control: -3 }, { rival: { strength: -6 } }),
    op('phoenix', 'south', [1968, 7], 'The Phoenix Program', 'Intelligence teams target the clandestine political infrastructure village by village.',
      'COVERT', 3, { structure: ['partition'] },
      { player: { covert: -7 } }, { rival: { diplomacy: -4 } }),
    op('lam_son', 'south', [1971, 2], 'Lam Son 719', 'Southern divisions thrust into Laos to cut the trail at Tchepone.',
      'LOGISTICS', 2, { structure: ['partition'] },
      { player: { logistics: -6 } }, { rival: { strength: -8 }, control: 2 }),
    op('linebacker', 'south', [1972, 12], 'Linebacker II', 'B-52 raids on Hanoi and Haiphong to force a settlement.',
      'LOGISTICS', 5, { structure: ['partition'], us: true },
      { player: { economy: -6, logistics: -5 }, pressure: { drawdown: 0.3 } }, { rival: { diplomacy: -6 }, pressure: { drawdown: 0.5 } }),
    // ---------------------------------------------------------------- the revolutionary bloc (vs a Western-aligned player)
    op('nambo', 'north', [1945, 11], 'The Nam Bo resistance', 'Resistance committees fall back to the Plain of Reeds to wage guerrilla war around Saigon.',
      'COVERT', 1, { structure: ['colonial'] },
      { control: -2, player: { volatility: 3 } }, { rival: { strength: -4 } }),
    op('hanoi_rising', 'north', [1946, 12], 'Nationwide resistance', 'Viet Minh units prepare to strike French garrisons in Hanoi and across Tonkin.',
      'MILITARY', 2, { structure: ['colonial'] },
      { control: -2.5 }, { rival: { strength: -5 } }),
    op('border_campaign', 'north', [1950, 9], 'The Border Campaign', 'Divisions mass against the Cao Bang ridge and Route Coloniale 4.',
      'MILITARY', 3, { structure: ['colonial'] },
      { control: -4, player: { exhaustion: 4 } }, { rival: { strength: -6 } }),
    op('vinh_yen', 'north', [1951, 1], 'General offensive on the Delta', 'Massed divisions plan to break into the Red River Delta at Vinh Yen.',
      'MILITARY', 2, { structure: ['colonial'] },
      { control: -3 }, { rival: { strength: -8 } }),
    op('dbp_siege', 'north', [1954, 3], 'Siege of Dien Bien Phu', 'Artillery has been dragged into the hills around the valley; the assault is coming.',
      'MILITARY', 5, { structure: ['colonial'] },
      { control: -5, pressure: { ceasefire: 0.5 } }, { rival: { strength: -10 }, control: 3 }),
    op('dong_khoi', 'north', [1960, 1], 'Concerted uprising', 'The southern countryside is ready to rise against the government\'s officials.',
      'COVERT', 2, { structure: ['partition'] },
      { control: -2.5, player: { volatility: 4 } }, { rival: { strength: -4 } }),
    op('ap_bac', 'north', [1963, 1], 'Ambush at Ap Bac', 'Guerrilla battalions dig in to meet helicopters and armored carriers.',
      'MILITARY', 2, { structure: ['partition'] },
      { control: -1.5, player: { diplomacy: -3 } }, { rival: { strength: -4 } }),
    op('ia_drang', 'north', [1965, 11], 'Ia Drang', 'Regular northern regiments move into the Central Highlands to cut the country in two.',
      'MILITARY', 3, { structure: ['partition'] },
      { control: -3 }, { rival: { strength: -6 } }),
    op('tet', 'north', [1968, 1], 'The General Offensive', 'Simultaneous attacks on the cities are planned for the Tet holiday truce.',
      'MILITARY', 5, { structure: ['partition'] },
      { control: -4, player: { volatility: 6 }, pressure: { drawdown: 0.4 } }, { rival: { strength: -10 }, control: 3 }),
    op('easter', 'north', [1972, 3], 'The Easter Offensive', 'A three-front armored invasion: across the DMZ, into the Highlands and toward An Loc.',
      'MILITARY', 5, { structure: ['partition'] },
      { control: -5 }, { rival: { strength: -10 } }),
    op('hcm_campaign', 'north', [1975, 3], 'The Ho Chi Minh Campaign', 'A general offensive from Ban Me Thuot toward Saigon.',
      'MILITARY', 6, { structure: ['partition'] },
      { control: -8 }, { rival: { strength: -12 }, control: 3 }),
    // ---------------------------------------------------------------- the regional rival (Era III)
    op('vi_xuyen', 'regional', [1984, 4], 'Vi Xuyen', 'Artillery duels and hill assaults are planned along the northern border.',
      'MILITARY', 3, { era: ['III'] },
      { control: -2, player: { exhaustion: 3 } }, { player: { diplomacy: 2 } }),
    op('johnson_reef', 'regional', [1988, 3], 'Johnson South Reef', 'Warships are moving to seize reefs in the Spratlys.',
      'DIPLOMACY', 3, { era: ['III'] },
      { player: { maritime: -5 }, control: -1.5 }, { player: { maritime: 3, diplomacy: 2 } }),
    op('island_building', 'regional', [2014, 12], 'Island-building', 'Dredgers are building artificial islands and runways in the Spratlys.',
      'DIPLOMACY', 4, { era: ['III'] },
      { player: { maritime: -5, diplomacy: -2 } }, { player: { diplomacy: 4 } }),
    op('vanguard_bank', 'regional', [2019, 7], 'Vanguard Bank standoff', 'A survey ship and coast-guard escorts are heading into the EEZ.',
      'DIPLOMACY', 4, { era: ['III'] },
      { player: { maritime: -4, trade: -2 } }, { player: { maritime: 3 } }),
    op('supply_coercion', 'regional', [2023, 1], 'Supply-chain coercion', 'Export controls and border-crossing slowdowns are being prepared.',
      'LOGISTICS', 3, { era: ['III'] },
      { player: { trade: -4 } }, { player: { trade: 3 } }),
  ];

  /** Ops the rival improvises when the war has left the historical path (one at most every 18 months). */
  const IMPROVISED_OPS = [
    { name: 'Improvised offensive', plan: 'The enemy staff throws out its old plans and masses for a blow at your weakest front.',
      win: { control: -3 }, lose: { rival: { strength: -5 } } },
    { name: 'Interdiction drive', plan: 'The enemy shifts forces to strangle your supply lines where they are thinnest.',
      win: { player: { logistics: -5 } }, lose: { rival: { logistics: -4 } } },
    { era3: true, name: 'Subversion campaign', plan: 'Enemy agents are being infiltrated to exploit unrest behind your lines.',
      win: { player: { volatility: 5, covert: -3 } }, lose: { rival: { diplomacy: -3 } } },
    { era3: true, name: 'Diplomatic offensive', plan: 'The enemy is lobbying foreign capitals to isolate you.',
      win: { player: { diplomacy: -5 } }, lose: { rival: { diplomacy: -4 } } },
  ];

  // ============================================================================================ 4) relations
  // Every other faction and four foreign patrons hold a relation score toward the player's faction (-100..100).
  // Status: ALLIED >= 50, FRIENDLY >= 15, NEUTRAL > -15, HOSTILE > -50, AT WAR <= -50.
  //   name   : how dispatches and the relations panel call it;
  //   weight : how much the actor matters (support, raids, defections);
  //   active : [from, to] months the actor exists as an independent force;
  //   bloc   : its natural side. Minor factions can switch sides (defect / be won over); majors and patrons cannot.
  // Each score also has a `hist` value: where history alone would put it. Scores drift back toward `hist`, and only
  // the difference between the two changes the balance, so playing history straight keeps the historical balance.
  const ACTORS = {
    viet_minh: { name: 'the Viet Minh', weight: 1.0, active: [[1945, 9], [1976, 6]] },
    nlf: { name: 'the NLF', weight: 0.6, active: [[1945, 9], [1976, 6]] },
    pathet_lao: { name: 'the Pathet Lao', weight: 0.4, active: [[1945, 9], [1975, 12]] },
    french_union: { name: 'the French Union', weight: 1.0, active: [[1945, 9], [1956, 4]] },
    state_of_vietnam: { name: 'the State of Vietnam', weight: 0.6, active: [[1948, 6], [1975, 4]] },
    cao_dai: { name: 'the Cao Dai', weight: 0.4, active: [[1945, 9], [1956, 2]] },
    hoa_hao: { name: 'the Hoa Hao', weight: 0.4, active: [[1945, 9], [1956, 4]] },
    royal_lao: { name: 'the Royal Lao Government', weight: 0.4, active: [[1945, 9], [1975, 12]] },
  };
  const PATRONS = {
    moscow: { name: 'Moscow (USSR)', flag: 'ussr', bloc: 'north', weight: 0.6, active: [[1945, 9], [1991, 12]] },
    beijing: { name: 'Beijing (PRC)', flag: 'prc', bloc: 'north', weight: 0.8, active: [[1949, 10], [2025, 12]] },
    washington: { name: 'Washington (USA)', flag: 'usa', bloc: 'south', weight: 1.0, active: [[1945, 9], [2025, 12]] },
    paris: { name: 'Paris (France)', flag: 'fra', bloc: 'south', weight: 0.8, active: [[1945, 9], [2025, 12]] },
  };

  /** Historical opening scores toward each playable faction (an actor joining later uses its row value then). */
  const REL_START = {
    viet_minh: { nlf: 85, pathet_lao: 65, cao_dai: -15, hoa_hao: -25, royal_lao: -40, french_union: -70,
      state_of_vietnam: -60, moscow: 25, beijing: 60, washington: 10, paris: -30 },
    nlf: { viet_minh: 85, pathet_lao: 40, cao_dai: -10, hoa_hao: -30, royal_lao: -30, french_union: -70,
      state_of_vietnam: -60, moscow: 20, beijing: 40, washington: -10, paris: -40 },
    pathet_lao: { viet_minh: 70, nlf: 40, cao_dai: -30, hoa_hao: -30, royal_lao: -30, french_union: -60,
      state_of_vietnam: -40, moscow: 15, beijing: 40, washington: -20, paris: -40 },
    french_union: { state_of_vietnam: 50, cao_dai: 30, hoa_hao: 15, royal_lao: 60, viet_minh: -70, nlf: -70,
      pathet_lao: -60, moscow: -40, beijing: -50, washington: 20, paris: 90 },
    state_of_vietnam: { french_union: 40, cao_dai: 20, hoa_hao: 10, royal_lao: 40, viet_minh: -70, nlf: -70,
      pathet_lao: -50, moscow: -50, beijing: -50, washington: 30, paris: 60 },
    cao_dai: { french_union: 35, state_of_vietnam: 25, hoa_hao: 20, royal_lao: 10, viet_minh: -20, nlf: -20,
      pathet_lao: -30, moscow: -30, beijing: -40, washington: 10, paris: 40 },
    hoa_hao: { french_union: 20, state_of_vietnam: 10, cao_dai: 20, royal_lao: 0, viet_minh: -40, nlf: -40,
      pathet_lao: -30, moscow: -30, beijing: -40, washington: 5, paris: 20 },
    royal_lao: { french_union: 60, state_of_vietnam: 40, cao_dai: 10, hoa_hao: 0, viet_minh: -50, nlf: -40,
      pathet_lao: -30, moscow: -30, beijing: -40, washington: 30, paris: 70 },
  };
  /** Patron scores re-based at the start of Era III, by the bloc now governing (the player's work is kept). */
  const REL_ERA3 = {
    north: { moscow: 60, beijing: -10, washington: -40, paris: 10 },
    south: { moscow: -50, beijing: -30, washington: 60, paris: 40 },
  };

  // Dated historical shifts. `to` = which players feel it: faction keys, 'bloc:north', 'bloc:south' or 'any'.
  const rv = (ym, to, actor, delta, text) => ({ ym, to, actor, delta, text });
  const NORTH_F = ['viet_minh', 'nlf', 'pathet_lao'];
  const REL_EVENTS = [
    rv([1946, 3], 'bloc:north', 'paris', 25, 'The March 6 Accords thaw relations with Paris.'),
    rv([1946, 11], 'bloc:north', 'paris', -45, 'After the Haiphong bombardment, Paris is the enemy.'),
    rv([1947, 1], ['viet_minh', 'nlf'], 'cao_dai', -30, 'The Cao Dai rallies to the French.'),
    rv([1947, 1], ['french_union', 'state_of_vietnam'], 'cao_dai', 25, 'The Cao Dai rallies to the French.'),
    rv([1947, 4], NORTH_F, 'hoa_hao', -35, 'The Hoa Hao founder is killed by the Viet Minh; the sect turns on the revolution.'),
    rv([1947, 4], ['french_union', 'state_of_vietnam', 'cao_dai'], 'hoa_hao', 20, 'The Hoa Hao, its founder killed by the Viet Minh, looks to the French.'),
    rv([1950, 1], 'bloc:north', 'moscow', 25, 'Moscow recognizes the DRV.'),
    rv([1950, 1], 'bloc:south', 'washington', 20, 'Washington recognizes the State of Vietnam.'),
    rv([1950, 6], 'bloc:south', 'washington', 20, 'War in Korea: Washington starts paying for the war in Indochina.'),
    rv([1954, 7], 'bloc:north', 'beijing', -15, 'At Geneva, Beijing presses for partition.'),
    rv([1955, 4], ['state_of_vietnam'], 'cao_dai', -45, 'The Sect Crisis: the government turns its guns on the sects.'),
    rv([1955, 4], ['state_of_vietnam'], 'hoa_hao', -50, 'The Sect Crisis: the government turns its guns on the sects.'),
    rv([1955, 4], ['cao_dai', 'hoa_hao'], 'state_of_vietnam', -45, 'The Sect Crisis: Saigon turns its guns on the sects.'),
    rv([1956, 4], ['state_of_vietnam'], 'paris', -30, 'The French leave on bad terms with Saigon.'),
    rv([1962, 7], ['royal_lao'], 'pathet_lao', 30, 'The Geneva coalition brings the Pathet Lao into the government.'),
    rv([1962, 7], ['pathet_lao'], 'royal_lao', 30, 'The Geneva coalition brings the Pathet Lao into the government.'),
    rv([1963, 4], ['royal_lao'], 'pathet_lao', -35, 'The Lao coalition breaks down in assassinations and walkouts.'),
    rv([1963, 4], ['pathet_lao'], 'royal_lao', -35, 'The Lao coalition breaks down in assassinations and walkouts.'),
    rv([1963, 11], ['state_of_vietnam'], 'washington', -20, 'Washington stood behind the generals\' coup.'),
    rv([1965, 3], 'bloc:south', 'washington', 20, 'American combat troops land at Da Nang.'),
    rv([1969, 3], 'bloc:north', 'beijing', -15, 'Sino-Soviet border clashes force Hanoi to balance between its patrons.'),
    rv([1972, 2], 'bloc:north', 'beijing', -20, 'Nixon is received in Beijing.'),
    rv([1973, 1], 'bloc:south', 'washington', -25, 'The Paris Accords: Washington is leaving.'),
    rv([1978, 11], 'bloc:north', 'moscow', 20, 'A treaty of friendship with Moscow is signed.'),
    rv([1979, 2], 'bloc:north', 'beijing', -60, 'Beijing invades the northern border provinces.'),
    rv([1991, 11], 'bloc:north', 'beijing', 45, 'Relations with Beijing are normalized.'),
    rv([1995, 7], 'bloc:north', 'washington', 55, 'Relations with Washington are normalized.'),
    rv([2014, 5], 'any', 'beijing', -20, 'The oil-rig crisis sours relations with Beijing.'),
    rv([2016, 5], 'any', 'washington', 15, 'Washington lifts its arms embargo.'),
    rv([2023, 9], 'any', 'washington', 15, 'A comprehensive strategic partnership is signed with Washington.'),
  ];

  // ============================================================================================ 5) heroes & influencers
  // Historical figures (all deceased). While history holds, a figure may join the faction in `for` around its
  // window (shifted per game); as history drifts they become rarer and generated people (see section 6) take over.
  // Up to 3 serve at once. Each month an active hero
  // rolls a D20 the player can commit to a section like a die: +1% per 2 points, +5% in its specialty (`spec`),
  // a natural 20 cannot fail, a natural 1 gives nothing and exposes the hero. Committed heroes risk being lost
  // (about 1.5%/month in wartime MILITARY/COVERT, +15% on a natural 1; enemy ops that succeed hit one 10% of the time):
  // `type` picks the fates (field: killed/wounded, covert: captured, political: falls, civil: leaves).
  //   gender: 'f' | 'm'; origin: 'local' | 'foreign' (with `nation`).
  const hero = (key, name, role, gender, origin, nation, forF, from, to, spec, type, bio) =>
    ({ key, name, role, gender, origin, nation, for: forF, active: [from, to], spec, type, bio });
  const HEROES = [
    // ---------------------------------------------------------------- revolutionary bloc
    hero('giap', 'Vo Nguyen Giap', 'Commander-in-chief', 'm', 'local', null, ['viet_minh', 'nlf'], [1945, 9], [1975, 12],
      'MILITARY', 'field', 'A history teacher turned general who built the People\'s Army from a platoon.'),
    hero('nguyen_thi_dinh', 'Nguyen Thi Dinh', 'Guerrilla leader of Ben Tre', 'f', 'local', null, ['nlf', 'viet_minh'],
      [1945, 9], [1975, 12], 'COVERT', 'field', 'Organizer of the 1960 Ben Tre uprising, later deputy commander of the southern forces.'),
    hero('mac_thi_buoi', 'Mac Thi Buoi', 'Delta guerrilla', 'f', 'local', null, ['viet_minh'], [1948, 1], [1951, 12],
      'COVERT', 'field', 'A young guerrilla of the Red River Delta, remembered as a heroine of the resistance.'),
    hero('ton_that_tung', 'Ton That Tung', 'Surgeon', 'm', 'local', null, ['viet_minh', 'nlf'], [1946, 1], [1975, 12],
      'ECONOMY', 'civil', 'A pioneering liver surgeon who ran the field hospitals of the resistance.'),
    hero('pham_van_dong', 'Pham Van Dong', 'Chief negotiator, then premier', 'm', 'local', null, ['viet_minh'], [1954, 1], [1975, 12],
      'DIPLOMACY', 'political', 'Led the delegation at Geneva and the government for three decades.'),
    hero('wei_guoqing', 'Wei Guoqing', 'Chief Chinese military adviser', 'm', 'foreign', 'China', ['viet_minh', 'pathet_lao'],
      [1950, 7], [1954, 12], 'LOGISTICS', 'field', 'Head of the Chinese military advisory group in the Viet Bac.'),
    hero('burchett', 'Wilfred Burchett', 'War correspondent', 'm', 'foreign', 'Australia', ['viet_minh', 'nlf', 'pathet_lao'],
      [1954, 3], [1975, 4], 'DIPLOMACY', 'civil', 'An Australian journalist who reported the war from the revolutionary side.'),
    hero('nguyen_huu_tho', 'Nguyen Huu Tho', 'Chairman of the NLF', 'm', 'local', null, ['nlf'], [1960, 12], [1975, 12],
      'DIPLOMACY', 'political', 'A Saigon lawyer who became the public face of the National Liberation Front.'),
    hero('souphanouvong', 'Souphanouvong', 'The Red Prince', 'm', 'local', null, ['pathet_lao'], [1945, 9], [1975, 12],
      'DIPLOMACY', 'political', 'A royal prince and engineer who led the Lao Issara left, then the Pathet Lao.'),
    hero('kaysone', 'Kaysone Phomvihane', 'Pathet Lao commander', 'm', 'local', null, ['pathet_lao'], [1949, 1], [1975, 12],
      'MILITARY', 'field', 'Founder of the Lao resistance army and its party leader.'),
    // ---------------------------------------------------------------- Western-aligned bloc
    hero('leclerc', 'Philippe Leclerc', 'Expeditionary commander', 'm', 'foreign', 'France',
      ['french_union', 'cao_dai', 'hoa_hao', 'royal_lao'], [1945, 10], [1946, 7], 'MILITARY', 'field',
      'The liberator of Paris, sent to restore French rule; he soon argued for negotiation.'),
    hero('de_lattre', 'Jean de Lattre de Tassigny', 'High commissioner and commander', 'm', 'foreign', 'France',
      ['french_union', 'state_of_vietnam', 'royal_lao'], [1950, 12], [1951, 11], 'MILITARY', 'field',
      'A flamboyant general who restored French morale in 1951.'),
    hero('friang', 'Brigitte Friang', 'War correspondent and paratrooper', 'f', 'foreign', 'France',
      ['french_union', 'state_of_vietnam'], [1951, 1], [1954, 7], 'DIPLOMACY', 'civil',
      'A Resistance veteran who jumped with the paratroopers to report the war.'),
    hero('de_galard', 'Genevieve de Galard', 'Flight nurse', 'f', 'foreign', 'France', ['french_union'], [1953, 6], [1954, 7],
      'ECONOMY', 'civil', 'The only woman in the besieged valley, caring for the wounded to the end.'),
    hero('bao_dai', 'Bao Dai', 'Head of state', 'm', 'local', null, ['state_of_vietnam', 'french_union', 'cao_dai', 'hoa_hao'],
      [1949, 3], [1955, 10], 'DIPLOMACY', 'political', 'The last emperor, returned as head of the State of Vietnam.'),
    hero('lansdale', 'Edward Lansdale', 'CIA adviser', 'm', 'foreign', 'United States', ['state_of_vietnam', 'royal_lao'],
      [1954, 6], [1956, 12], 'COVERT', 'covert', 'An advertising man turned counterinsurgency adviser.'),
    hero('dooley', 'Tom Dooley', 'Navy doctor and author', 'm', 'foreign', 'United States', ['state_of_vietnam', 'royal_lao'],
      [1954, 8], [1960, 12], 'ECONOMY', 'civil', 'A doctor who treated refugees and ran jungle clinics.'),
    hero('madame_nhu', 'Tran Le Xuan (Madame Nhu)', 'First lady', 'f', 'local', null, ['state_of_vietnam'], [1955, 10], [1963, 10],
      'DIPLOMACY', 'political', 'The outspoken sister-in-law of the president and head of the Women\'s Solidarity Movement.'),
    hero('vann', 'John Paul Vann', 'Field adviser', 'm', 'foreign', 'United States', ['state_of_vietnam'], [1962, 3], [1972, 6],
      'COVERT', 'field', 'An outspoken adviser who spent a decade in the field.'),
    hero('truong', 'Ngo Quang Truong', 'Corps commander', 'm', 'local', null, ['state_of_vietnam'], [1966, 1], [1975, 4],
      'MILITARY', 'field', 'Widely regarded as the ablest southern general.'),
    hero('abrams', 'Creighton Abrams', 'Allied commander', 'm', 'foreign', 'United States', ['state_of_vietnam'], [1968, 6], [1972, 6],
      'LOGISTICS', 'field', 'The tank commander who ran the allied war during the drawdown.'),
    hero('pham_cong_tac', 'Pham Cong Tac', 'Head of the Cao Dai', 'm', 'local', null, ['cao_dai'], [1945, 9], [1956, 2],
      'DIPLOMACY', 'political', 'Spiritual leader of the Tay Ninh Holy See.'),
    hero('trinh_minh_the', 'Trinh Minh The', 'Cao Dai colonel', 'm', 'local', null, ['cao_dai', 'state_of_vietnam'],
      [1945, 9], [1955, 5], 'MILITARY', 'field', 'A young commander who led his own Cao Dai force.'),
    hero('ba_cut', 'Le Quang Vinh (Ba Cut)', 'Hoa Hao commander', 'm', 'local', null, ['hoa_hao'], [1945, 9], [1956, 4],
      'MILITARY', 'field', 'A fierce, unpredictable sect commander of the western Delta.'),
    hero('tran_van_soai', 'Tran Van Soai', 'Hoa Hao general', 'm', 'local', null, ['hoa_hao'], [1945, 9], [1956, 4],
      'ECONOMY', 'political', 'The sect general who controlled the rice trade of the Bassac.'),
    hero('souvanna', 'Souvanna Phouma', 'Neutralist prime minister', 'm', 'local', null, ['royal_lao'], [1951, 1], [1975, 12],
      'DIPLOMACY', 'political', 'A prince who spent two decades trying to keep Laos neutral.'),
    hero('vang_pao', 'Vang Pao', 'Hmong general', 'm', 'local', null, ['royal_lao'], [1960, 1], [1975, 5],
      'MILITARY', 'field', 'Commander of the Hmong forces in the northern mountains.'),
  ];
  /** Fates by hero type when a hero is lost. Phrased neutrally; these are alternate-history outcomes. */
  const HERO_FATES = {
    field: ['is killed in action', 'is badly wounded and evacuated', 'is captured in an ambush'],
    covert: ['is captured by enemy security', 'has their cover blown and is withdrawn', 'disappears behind enemy lines'],
    political: ['falls from power in an intrigue', 'is forced into exile', 'is sidelined by rivals'],
    civil: ['falls gravely ill', 'leaves the country', 'is silenced and withdraws from public life'],
  };

  // ============================================================================================ 6) dynamic history
  // Everything above follows history while the campaign stays close to it. The engine keeps a "history drift" meter
  // (0-100). Under DRIFT_RAILS history plays out as written (dates still shift by a month or two per game); above it,
  // scripted items happen less often and generated ones take their place: heroes, orders, enemy operations,
  // diplomatic incidents. All randomness goes through rngFor(seed, turn, salt), so a seed still replays exactly.
  const DRIFT_RAILS = 15;
  /** Expected northern share by year in real history (Eras I-II), used to measure drift. */
  const HIST_SHARE = [[1945, 46], [1947, 44], [1950, 50], [1953, 56], [1954, 60], [1955, 50], [1960, 52], [1965, 54],
    [1973, 56], [1975, 95]];
  /** Anchors that always happen (the story's spine); the rest may not, once history drifts. */
  const CORE_ANCHORS = ['independence', 'prc_founded', 'korean_war', 'stalin_death', 'soviet_collapse', 'asian_crisis'];

  // ---------------------------------------------------------------- generated people
  const NAMES = {
    viet: { family: ['Nguyen', 'Tran', 'Le', 'Pham', 'Hoang', 'Phan', 'Vu', 'Dang', 'Bui', 'Do', 'Ho', 'Ngo', 'Duong', 'Ly', 'Trinh', 'Dinh', 'Lam', 'Mai'],
      mid: { m: ['Van', 'Duc', 'Minh', 'Huu', 'Quoc', 'Thanh', 'Cong', 'Dinh'], f: ['Thi', 'Ngoc', 'Thu', 'Kim', 'Thanh', 'My'] },
      given: { m: ['Hung', 'Dung', 'Tuan', 'Quang', 'Long', 'Hai', 'Son', 'Khanh', 'Phong', 'Bao', 'Thang', 'Vinh', 'Loc', 'Tai', 'Hieu', 'Nam', 'Trung', 'Cuong'],
        f: ['Lan', 'Mai', 'Hoa', 'Hanh', 'Thu', 'Hong', 'Linh', 'Ngoc', 'Yen', 'Trang', 'Phuong', 'Nga', 'Huong', 'Diep', 'Xuan', 'Tam', 'Van', 'Cuc'] },
      order: 'family-first', adj: 'Vietnamese' },
    lao: { family: ['Phommachanh', 'Sengdara', 'Vongsa', 'Inthavong', 'Keomany', 'Siharath', 'Chanthavong', 'Sisouk', 'Phothisane', 'Luangrath'],
      given: { m: ['Kham', 'Somphone', 'Bounthavy', 'Sisavath', 'Khamphanh', 'Vilay', 'Thongsay', 'Bounmy', 'Sengphet', 'Oudom'],
        f: ['Manivanh', 'Souksavanh', 'Chanthala', 'Keo', 'Vanida', 'Phonsavanh', 'Noy', 'Davone', 'Bouakham', 'Sengdeuane'] }, adj: 'Lao' },
    chinese: { family: ['Wang', 'Li', 'Zhang', 'Liu', 'Chen', 'Yang', 'Zhao', 'Huang', 'Zhou', 'Wu'],
      given: { m: ['Wei', 'Jun', 'Lei', 'Gang', 'Ming', 'Bo', 'Tao', 'Qiang'], f: ['Hua', 'Lan', 'Mei', 'Ying', 'Fang', 'Xia', 'Jing', 'Yan'] },
      order: 'family-first', adj: 'Chinese', nation: 'China' },
    russian: { family: ['Petrov', 'Volkov', 'Sokolov', 'Orlov', 'Kuznetsov', 'Morozov', 'Lebedev', 'Kozlov', 'Novikov', 'Pavlov'],
      given: { m: ['Sergei', 'Nikolai', 'Pavel', 'Viktor', 'Alexei', 'Yuri', 'Boris', 'Mikhail'], f: ['Olga', 'Tatiana', 'Galina', 'Irina', 'Natalia', 'Vera', 'Lyudmila', 'Nina'] },
      femaleSuffix: 'a', adj: 'Soviet', nation: 'the Soviet Union' },
    german: { family: ['Schmidt', 'Fischer', 'Weber', 'Becker', 'Hoffmann', 'Wagner'],
      given: { m: ['Klaus', 'Werner', 'Dieter', 'Horst', 'Gerhard'], f: ['Ursula', 'Ingrid', 'Renate', 'Helga', 'Monika'] }, adj: 'East German', nation: 'East Germany' },
    cuban: { family: ['Garcia', 'Rodriguez', 'Perez', 'Fernandez', 'Morales', 'Diaz'],
      given: { m: ['Jose', 'Luis', 'Raul', 'Manuel', 'Alberto'], f: ['Carmen', 'Rosa', 'Elena', 'Marta', 'Isabel'] }, adj: 'Cuban', nation: 'Cuba' },
    french: { family: ['Martin', 'Bernard', 'Dubois', 'Laurent', 'Moreau', 'Lefevre', 'Garnier', 'Rousseau', 'Fournier', 'Girard'],
      given: { m: ['Jean', 'Pierre', 'Michel', 'Henri', 'Louis', 'Andre', 'Jacques', 'Paul'], f: ['Marie', 'Jeanne', 'Claire', 'Simone', 'Odette', 'Helene', 'Colette', 'Yvonne'] },
      adj: 'French', nation: 'France' },
    american: { family: ['Miller', 'Harris', 'Clark', 'Lewis', 'Walker', 'Young', 'Hall', 'Wright', 'Carter', 'Mitchell', 'Turner', 'Parker'],
      given: { m: ['James', 'Robert', 'William', 'Frank', 'Thomas', 'Walter', 'Richard', 'Donald'], f: ['Mary', 'Helen', 'Dorothy', 'Ruth', 'Betty', 'Margaret', 'Joan', 'Carol'] },
      adj: 'American', nation: 'the United States' },
    australian: { family: ['Kelly', 'Murphy', 'Campbell', 'Stewart', 'Robertson', 'Thompson'],
      given: { m: ['Ian', 'Graham', 'Neil', 'Bruce', 'Colin'], f: ['Judith', 'Gwen', 'Shirley', 'Elaine', 'Robyn'] }, adj: 'Australian', nation: 'Australia' },
    korean: { family: ['Kim', 'Park', 'Lee', 'Choi', 'Jung', 'Kang'],
      given: { m: ['Min-ho', 'Jae-won', 'Sung-min', 'Dong-hyun', 'Tae-woo'], f: ['Ji-yeon', 'Soo-jin', 'Hye-won', 'Eun-ji', 'Min-ji'] },
      order: 'family-first', adj: 'Korean', nation: 'South Korea' },
    japanese: { family: ['Sato', 'Suzuki', 'Tanaka', 'Watanabe', 'Ito', 'Nakamura'],
      given: { m: ['Hiroshi', 'Kenji', 'Takashi', 'Daisuke', 'Satoshi'], f: ['Yuki', 'Akiko', 'Naomi', 'Emi', 'Haruka'] }, adj: 'Japanese', nation: 'Japan' },
  };
  /** Which cultures a generated hero may come from: local by faction, foreign by bloc and era. */
  const CULTURES = {
    local: { viet_minh: 'viet', nlf: 'viet', state_of_vietnam: 'viet', french_union: 'viet', cao_dai: 'viet', hoa_hao: 'viet',
      pathet_lao: 'lao', royal_lao: 'lao' },
    foreign: {
      'north:I': ['chinese', 'russian', 'french'], 'north:II': ['russian', 'chinese', 'german', 'cuban', 'australian'],
      'south:I': ['french', 'american'], 'south:II': ['american', 'australian', 'korean', 'french'],
      'north:III': ['japanese', 'korean', 'russian', 'french', 'american'], 'south:III': ['japanese', 'korean', 'american', 'french'],
    },
    actor: { viet_minh: 'viet', nlf: 'viet', state_of_vietnam: 'viet', french_union: 'french', cao_dai: 'viet', hoa_hao: 'viet',
      pathet_lao: 'lao', royal_lao: 'lao', moscow: 'russian', beijing: 'chinese', washington: 'american', paris: 'french' },
  };
  /** Roles by era group and section: [role, type]; `foreign` lists are for foreign-born heroes. */
  const ROLES = {
    war: {
      MILITARY: { local: [['Regiment commander', 'field'], ['Sapper captain', 'field'], ['Militia leader', 'field'], ['Artillery officer', 'field'], ['Mountain guide', 'field']],
        foreign: [['Military adviser', 'field'], ['Volunteer pilot', 'field'], ['Liaison officer', 'field']] },
      LOGISTICS: { local: [['Trail engineer', 'field'], ['Convoy organizer', 'field'], ['Quartermaster', 'civil'], ['River pilot', 'field'], ['Bridge builder', 'civil']],
        foreign: [['Supply attache', 'civil'], ['Railway engineer', 'civil']] },
      DIPLOMACY: { local: [['Envoy', 'political'], ['Radio broadcaster', 'civil'], ['Student leader', 'political'], ['Delegate abroad', 'political'], ['Poet of the resistance', 'civil']],
        foreign: [['War correspondent', 'civil'], ['Sympathetic diplomat', 'political'], ['Photographer', 'civil']] },
      COVERT: { local: [['Intelligence cadre', 'covert'], ['Spymaster', 'covert'], ['Codebreaker', 'covert'], ['Double agent', 'covert'], ['Courier', 'covert']],
        foreign: [['Station chief', 'covert'], ['Signals expert', 'covert']] },
      ECONOMY: { local: [['Agronomist', 'civil'], ['Field doctor', 'civil'], ['Rice merchant', 'civil'], ['Village organizer', 'political'], ['Treasurer', 'political']],
        foreign: [['Volunteer doctor', 'civil'], ['Aid administrator', 'civil']] },
    },
    III: {
      MILITARY: { local: [['Tech founder', 'civil'], ['Infrastructure minister', 'political'], ['Defense engineer', 'civil']],
        foreign: [['Chip-plant manager', 'civil'], ['Returnee engineer', 'civil']] },
      LOGISTICS: { local: [['Port director', 'civil'], ['Trade negotiator', 'political'], ['Logistics tycoon', 'civil']],
        foreign: [['Shipping executive', 'civil'], ['Investment envoy', 'political']] },
      DIPLOMACY: { local: [['Foreign minister', 'political'], ['Maritime-law scholar', 'civil'], ['ASEAN delegate', 'political']],
        foreign: [['Friendly ambassador', 'political'], ['Think-tank analyst', 'civil']] },
      COVERT: { local: [['Investigative journalist', 'civil'], ['Anti-corruption inspector', 'political'], ['Security chief', 'covert']],
        foreign: [['Cyber-security consultant', 'civil']] },
      ECONOMY: { local: [['Reform economist', 'civil'], ['Central banker', 'political'], ['Factory founder', 'civil']],
        foreign: [['Development banker', 'civil'], ['Foreign investor', 'civil']] },
    },
  };
  const SPEC_PHRASE = {
    war: { MILITARY: 'daring field command', LOGISTICS: 'keeping supplies moving under fire', DIPLOMACY: 'winning friends abroad',
      COVERT: 'reading the enemy\'s mind', ECONOMY: 'keeping people fed and paid' },
    III: { MILITARY: 'building new industries', LOGISTICS: 'opening trade routes', DIPLOMACY: 'steady diplomacy at sea and abroad',
      COVERT: 'exposing corruption', ECONOMY: 'growth that reaches the villages' },
  };
  const HERO_EXITS = {
    field: ['is promoted to a staff post far from the front', 'retires, worn out by years of war', 'is reassigned to another front'],
    covert: ['goes to ground and is never heard from again', 'is quietly pulled out', 'retires to a cover job'],
    political: ['is moved aside in a reshuffle', 'retires from public life', 'is sent abroad as an ambassador'],
    civil: ['retires', 'emigrates for a quieter life', 'returns home to their family'],
  };

  // ---------------------------------------------------------------- generated orders, operations, incidents
  /** Order templates per stat: titles use {zone}/{city}/{patron}; goal = current + 6..12 within 4..8 months. */
  const ORDER_TEMPLATES = {
    control: [['Retake {zone}', 'The front has moved; push it back.'], ['Hold the line in {zone}', 'Do not give up another district.']],
    logistics: [['Reopen the roads to {city}', 'Supply has collapsed; get the convoys moving.'], ['Stockpile for the dry season', 'Fill the depots before the next offensive.']],
    diplomacy: [['Win recognition from {patron}', 'A new government is weighing its options.'], ['Send a delegation abroad', 'Make your case before the world.']],
    covert: [['Root out the spy ring in {city}', 'Enemy agents are reading your mail.'], ['Plant agents in {zone}', 'You need eyes behind the lines.']],
    economy: [['Bring in the harvest in {zone}', 'Hunger is the enemy\'s best ally.'], ['Stabilize the currency', 'Prices double every season.']],
    gdp: [['Hit the growth target', 'The plan promised growth; deliver it.']], trade: [['Sign a trade deal with {patron}', 'A new market is opening.']],
    maritime: [['Patrol the Spratlys', 'Foreign ships are testing the claim lines.']], stability: [['Calm the protests in {city}', 'Land disputes have turned into street protests.']],
    tech: [['Open a chip plant near {city}', 'An investor wants a site in six months.']],
  };
  const ORDER_PLACES = { zone: ['the Red River Delta', 'Thanh Hoa', 'Quang Tri', 'the Central Highlands', 'the Mekong Delta', 'the Viet Bac'],
    city: ['Hanoi', 'Hue', 'Da Nang', 'Saigon', 'Haiphong', 'Can Tho'], patron: ['New Delhi', 'Stockholm', 'Jakarta', 'Tokyo', 'Canberra', 'Ottawa'] };
  /** Name parts for generated enemy operations. */
  const OP_NAMES = {
    south: { first: ['Iron', 'Silver', 'Thunder', 'Jade', 'Monsoon', 'Eagle', 'Steel', 'Lotus', 'Typhoon', 'Swift'], second: ['Hammer', 'Arrow', 'Sweep', 'Gate', 'Lance', 'Tide', 'Anvil', 'Shield'] },
    north: { first: ['Dry-season', 'Winter-Spring', 'Highland', 'Delta', 'Border', 'Coastal', 'Route 9', 'Red River'], second: ['Offensive', 'Campaign', 'Strike', 'Uprising'] },
    regional: { first: ['Blue', 'Golden', 'Harmony', 'Ocean', 'Pearl'], second: ['Patrol', 'Survey', 'Initiative', 'Exercise'] },
  };
  /** Random diplomatic incidents (more frequent as history drifts). [text, delta range]. */
  const REL_INCIDENTS = [
    ['A border incident sours relations with {actor}.', -12, -5], ['A trade mission warms relations with {actor}.', 4, 10],
    ['A scandal involving envoys of {actor} makes headlines.', -10, -4], ['{Actor} sends a goodwill delegation.', 4, 9],
    ['A refugee dispute strains ties with {actor}.', -9, -3], ['A secret meeting with {actor} goes well.', 5, 12],
  ];

  // ============================================================================================ 7) war: provinces & battles
  // Vietnam's 8 bands (north→south) are provinces whose northern control fractions add up to the northern share; Laos is
  // two more provinces fought over by the Lao factions. `home` = factions that see the province as theirs (they ask
  // for help there).
  const PROVINCES = [
    { key: 'viet_bac', label: 'Viet Bac', adj: ['red_river', 'laos_upper'], home: ['viet_minh'] },
    { key: 'red_river', label: 'Red River Delta', adj: ['viet_bac', 'thanh_nghe'], home: ['viet_minh', 'french_union'] },
    { key: 'thanh_nghe', label: 'Thanh–Nghe', adj: ['red_river', 'quang_tri', 'laos_upper'], home: ['viet_minh'] },
    { key: 'quang_tri', label: 'Quang Tri', adj: ['thanh_nghe', 'central_coast', 'laos_lower'], home: [] },
    { key: 'central_coast', label: 'Central Coast', adj: ['quang_tri', 'highlands', 'laos_lower'], home: ['state_of_vietnam'] },
    { key: 'highlands', label: 'Central Highlands', adj: ['central_coast', 'saigon', 'laos_lower'], home: ['nlf'] },
    { key: 'saigon', label: 'Saigon–Gia Dinh', adj: ['highlands', 'mekong'], home: ['state_of_vietnam', 'cao_dai', 'french_union'] },
    { key: 'mekong', label: 'Mekong Delta', adj: ['saigon'], home: ['nlf', 'hoa_hao'] },
    { key: 'laos_upper', label: 'Upper Laos', adj: ['viet_bac', 'thanh_nghe', 'laos_lower'], home: ['pathet_lao', 'royal_lao'], laos: true },
    { key: 'laos_lower', label: 'Lower Laos', adj: ['laos_upper', 'quang_tri', 'central_coast', 'highlands'], home: ['royal_lao', 'pathet_lao'], laos: true },
  ];
  /** Where each side historically struck, by period (used while history holds; off-road the AI picks weak spots). */
  const HIST_TARGETS = [
    { from: 1945, to: 1946, north: ['saigon', 'mekong'], south: ['red_river', 'saigon'] },
    { from: 1947, to: 1949, north: ['red_river', 'mekong'], south: ['viet_bac', 'red_river'] },
    { from: 1950, to: 1952, north: ['viet_bac', 'red_river', 'laos_upper'], south: ['red_river', 'thanh_nghe'] },
    { from: 1953, to: 1954, north: ['laos_upper', 'viet_bac', 'red_river'], south: ['viet_bac', 'laos_upper'] },
    { from: 1955, to: 1963, north: ['mekong', 'highlands', 'laos_lower'], south: ['mekong', 'highlands'] },
    { from: 1964, to: 1969, north: ['highlands', 'quang_tri', 'saigon', 'central_coast'], south: ['highlands', 'quang_tri', 'laos_lower'] },
    { from: 1970, to: 1975, north: ['quang_tri', 'highlands', 'saigon', 'laos_lower'], south: ['laos_lower', 'quang_tri'] },
  ];
  /** Battle narration. {A} attacker, {D} defender, {P} province, {X} an allied faction joining, {W}/{L} winner/loser. */
  const BATTLE_TEXT = {
    open: ['{A} artillery opens up on {D} positions around {P}.', '{A} infantry moves out under cover of morning fog.',
      '{D} scouts spot {A} columns on the roads into {P}.', 'Mortars and machine guns start the fight for {P}.',
      '{A} sappers cut the wire around a {D} outpost at night.'],
    pressA: ['{A} assault waves hit the {D} line.', '{A} outflanks {D} in the paddies.', 'A strongpoint held by {D} falls to {A} sappers.',
      '{A} reinforcements arrive by night march.', 'Supply carriers get through to {A} under fire.'],
    pressD: ['{D} counterattacks at dusk and retakes a hill.', '{D} artillery breaks up an assault by {A}.',
      '{D} ambushes a column of {A} on the road.', 'Monsoon rain bogs down {A} supply columns.', '{D} snipers pin down {A} officers.'],
    ally: ['{X} joins the fight on the flank.', '{X} sends a battalion to {P}.', '{X} guides the column through the hills.'],
    win: ['{W} breaks through; {L} falls back from {P}.', '{L} is routed and abandons {P}.', '{W} holds {P}; {L} withdraws exhausted.'],
    draw: ['Both sides dig in; the fighting dies down around {P}.', 'Neither side can break through at {P}; the line holds where it was.'],
  };
  /** Requests allies send. {P} province, {E} enemy. */
  const REQUESTS = {
    defend: ['{F} asks you to help defend {P} against {E}.', '{F} is hard pressed in {P} and begs for reinforcements.'],
    attack: ['{F} proposes a joint attack on {E} in {P}.', '{F} wants your help to drive {E} out of {P}.'],
    supply: ['{F} asks for supplies and ammunition.', '{F} needs rice, fuel and ammunition to keep fighting.'],
  };

  /** Enemy operations that are fought as battles in a province (the rest stay as raids, bombing or covert drives). */
  const OP_PROVINCE = {
    lea: 'viet_bac', castor: 'viet_bac', lorraine: 'red_river', delattre: 'red_river', junction_city: 'saigon', lam_son: 'laos_lower',
    nambo: 'saigon', hanoi_rising: 'red_river', border_campaign: 'viet_bac', vinh_yen: 'red_river', dbp_siege: 'viet_bac',
    dong_khoi: 'mekong', ap_bac: 'mekong', ia_drang: 'highlands', tet: 'central_coast', easter: 'quang_tri', hcm_campaign: 'saigon',
    vi_xuyen: 'viet_bac',
  };

  // ============================================================================================ 8) weather
  // Each month every climate region gets a weather type, rolled from its real seasonal pattern. `sec` = section odds
  // shift (%) in the player's home region; `battle` = strength multipliers (attack, defend, air = the side with air
  // power); `drain` = extra monthly loss of forces.
  const WEATHER = {
    clear: { label: 'Clear skies', icon: '☀', sec: { MILITARY: 3, DIPLOMACY: 2 }, battle: { attack: 1.0, defend: 1.0, air: 1.12 },
      note: 'Clear skies: aircraft and artillery observers see everything.' },
    dry: { label: 'Dry season', icon: '🌤', sec: { LOGISTICS: 4, ECONOMY: 2 }, battle: { attack: 1.06, defend: 1.0, air: 1.1 },
      note: 'Dry season: roads are firm and columns move fast.' },
    fog: { label: 'Fog and drizzle', icon: '🌫', sec: { COVERT: 6, MILITARY: 2, LOGISTICS: -2 }, battle: { attack: 1.12, defend: 0.95, air: 0.7 },
      note: 'Fog and drizzle (crachin) hide the attackers until they are on the wire.' },
    heat: { label: 'Heat wave', icon: '🔥', sec: { ECONOMY: -3, MILITARY: -2 }, battle: { attack: 0.92, defend: 0.96, air: 1.0 },
      note: 'A heat wave: men collapse on the march.' },
    rain: { label: 'Monsoon rain', icon: '🌧', sec: { LOGISTICS: -6, MILITARY: -3, COVERT: 3 }, battle: { attack: 0.85, defend: 1.05, air: 0.8 },
      drain: { supply: 1 }, note: 'Monsoon rain turns the roads to mud; attacks bog down.' },
    flood: { label: 'Floods', icon: '🌊', sec: { ECONOMY: -8, LOGISTICS: -8 }, battle: { attack: 0.8, defend: 1.0, air: 0.8 },
      drain: { supply: 1.5 }, note: 'Floods drown the paddies and wash out the bridges.' },
    typhoon: { label: 'Typhoon', icon: '🌀', sec: { LOGISTICS: -12, ECONOMY: -6, MILITARY: -6 }, battle: { attack: 0.7, defend: 0.85, air: 0.5 },
      drain: { supply: 2, arms: 1 }, note: 'A typhoon tears through: both sides take cover.' },
  };
  /** Seasonal weights per climate region: [months, {type: weight}] (months 1-12). */
  const CLIMATE = {
    north: [[[12, 1, 2, 3], { fog: 45, clear: 30, dry: 25 }], [[4, 5, 6], { heat: 30, clear: 35, rain: 35 }],
      [[7, 8, 9, 10], { rain: 45, typhoon: 20, flood: 15, clear: 20 }], [[11], { clear: 50, rain: 30, dry: 20 }]],
    central: [[[9, 10, 11, 12], { rain: 40, typhoon: 25, flood: 20, clear: 15 }], [[1, 2, 3, 4], { dry: 40, clear: 40, fog: 20 }],
      [[5, 6, 7, 8], { heat: 40, clear: 40, rain: 20 }]],
    south: [[[5, 6, 7, 8, 9, 10], { rain: 60, clear: 20, flood: 10, heat: 10 }], [[11, 12, 1, 2, 3, 4], { dry: 60, clear: 30, heat: 10 }]],
  };
  /** Which climate region each province sits in. */
  const PROVINCE_CLIMATE = { viet_bac: 'north', red_river: 'north', thanh_nghe: 'north', laos_upper: 'north', quang_tri: 'central',
    central_coast: 'central', highlands: 'central', laos_lower: 'central', saigon: 'south', mekong: 'south' };
  /** Heroes in battle: lines for the log. {H} hero, {P} province. */
  const HERO_BATTLE_TEXT = {
    join: ['{H} goes to the front at {P}.', '{H} takes personal command at {P}.', '{H} rallies the troops at {P}.'],
    killed: ['{H} falls in the fighting at {P}.', '{H} is struck down leading a counterattack.'],
    wounded: ['{H} is badly wounded and carried from the field.'],
    captured: ['{H} is cut off and captured.'],
  };

  BC.factions = { FACTIONS, DEFAULT_FACTION, AGENDAS, FORKS, RIVAL_OPS, IMPROVISED_OPS, ACTORS, PATRONS, REL_START,
    REL_ERA3, REL_EVENTS, HEROES, HERO_FATES, DRIFT_RAILS, HIST_SHARE, CORE_ANCHORS, NAMES, CULTURES, ROLES, SPEC_PHRASE,
    HERO_EXITS, ORDER_TEMPLATES, ORDER_PLACES, OP_NAMES, REL_INCIDENTS, PROVINCES, HIST_TARGETS, BATTLE_TEXT, REQUESTS,
    OP_PROVINCE, WEATHER, CLIMATE, PROVINCE_CLIMATE, HERO_BATTLE_TEXT };
})(typeof window !== 'undefined' ? window : globalThis);
