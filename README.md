# INDOCHINA-2025 // BOARD_CMD

A fast, zero-AI monthly strategy and geopolitics board game covering **September 1945 to December 2025**
(964 monthly turns). It runs entirely in the browser: no server, no install, no account, no network calls.
Your campaign is saved in the browser's local storage.

**Play:** open the GitHub Pages link of this repo (`https://<user>.github.io/<repo>/`). You can also download the
repo and double-click `docs/index.html`. On a phone, use "Add to Home Screen" to get a full-screen app.

## How to play

1. At the start of each month you roll a **dice pool** (5 d6 by default).
2. Tap a die, then tap one of five sections to commit it: **MILITARY**, **LOGISTICS**, **DIPLOMACY**, **COVERT**
   or **ECONOMY**. Tapping a committed die returns it to the pool. You can spend any, all or none of your dice.
3. Each section has a base chance of 35–50%. Every committed die adds **+4% per pip**. Stacking dice adds
   synergy: +3% per extra die, +5% for doubles and +4% when the top two dice sum to 11 or more. The chance is
   capped at 95%. Dice you don't spend ease war exhaustion.
4. **END TURN → NEXT MONTH** resolves every section. It also:
   * moves the rival and the front line;
   * runs historical events and black swans;
   * picks alternate-history branches (early ceasefire, partition lines, escalation, neutral confederation,
     unification);
   * writes 2–4 dispatches;
   * rolls fresh dice.
5. In **1976** the war is over and the sections become Tech & Infrastructure, Trade & Supply Chains, Regional
   Diplomacy & Maritime Security, Domestic Stability, and GDP Growth. Your final score and grade are given in
   **December 2025**.

## The screen

The game is laid out like a tabletop board, with five tabs (a bottom bar on phones, a top bar on desktop):

* **BOARD** holds:
  * the **theater map**: a hex board of Vietnam, Laos and Cambodia built from real geography, so the hex shape
    follows the real coastline and borders and each hex is colored by the real terrain under it.
    * Vietnam is split into eight bands from north to south. Each band shows who controls it (a flag marker or a
      CONTEST marker) and wooden-block counters for the forces there.
    * The front line or partition parallel is drawn at its true latitude, and enemy operations due this month are
      flagged on it.
    * The board lies tilted on the table; tap ENLARGE for a flatter, bigger view;
  * your **dice tray**, with your heroes' gold D20s;
  * the five **sections**;
  * the **END TURN** bar.
* **BACKLOG**: everything still running, soonest first: enemy operations to counter, orders with deadlines,
  decision points (with their GO OFF-ROAD / FOLLOW HISTORY buttons), allies close to defecting, enemy factions you
  could win over, heroes about to leave, and the big dates of the timeline. Each item says what to do and what
  happens if you don't. The tab shows a red count of items due within a month.
* **FACTIONS**: relations with every other faction and patron, and your heroes (serving and gone).
* **LOG**: the full history of dispatches, month by month.
* **STATS**: the campaign timeline and every metric.

**News every turn.** When a month ends, a news popup shows the results of the five sections and the month's
dispatches as event cards (enemy operations, orders, decision points, heroes, relations, history, black swans). It
also lists anything due in the new month. Read it, then tap **TO THE BOARD**.

## War: provinces, forces and battles

Vietnam's eight map bands and Upper and Lower Laos are **provinces**. Each one is held by one side or contested, and
battles change their hands.

* **Forces.** The COMMAND panel shows four gauges, each refilled by dice on one section:
  * **MEN** by MILITARY;
  * **ARMS** by ECONOMY;
  * **SUPPLY** by LOGISTICS;
  * **SUPPORT** by DIPLOMACY.

  Only committed dice refill a gauge. Monthly upkeep and every battle drain them, so a long war means putting dice
  back into those sections.
* **Your order each month:**
  * **⚔ ATTACK** a province you don't fully hold. The best target is picked automatically, or choose one. It costs
    supply and arms up front.
  * **🛡 DEFEND** a province: it fights much harder if the enemy strikes there. "Auto" defends the most threatened one.
  * **⏸ HOLD.**

  Your MILITARY section's percentage multiplies your battle strength. The panel shows your strength against the
  enemy's before you commit.
* **The enemy attacks too.** While you stay close to history it goes for the historical targets: the Delta and the
  Viet Bac in the 1940s, Upper Laos and Dien Bien Phu in 1953–54, the Highlands, Quang Tri and Saigon in the 1960s
  and 70s. Enemy operations such as Operation Lea, the Tet offensive or the Easter Offensive are fought as battles
  in their province. Off-road, the enemy hunts for your weakest front, and attacks come more often as history drifts.
* **Battles** are fought in timed rounds (Day 1 05:30 …). Allied factions can join your side, and factions at war
  with you join the enemy's. A battle ends in victory, defeat or stalemate. The winner takes or keeps the province,
  both sides lose strength, and your gauges drain.
* **Allies.** In the FACTIONS tab, set each faction to **SUPPORT** (1.5 SUPPLY a month; relations rise and it fights
  harder beside you) or **IGNORE**. Factions whose relations sink to AT WAR fight against you.
* **Requests.** Allies ask for help: defend their province, a joint attack, or supplies. **ACCEPT** or **DECLINE**
  in the COMMAND panel or the Backlog. Accepted battles are fought beside them. Declining costs relations; ignoring a
  request costs more.
* **Pacing.** After END TURN the month resolves behind a 5-second "Resolving…" screen. Then the news cards appear
  one by one, and each battle plays out with live strength bars and a scrolling log. Tap **SKIP** to see everything
  at once.

## Weather

Each month the north, the center and the south get their own weather, following Vietnam's real seasons:

* the north has winter drizzle and fog (crachin), a hot season, then summer rain, floods and typhoons;
* the central coast has an autumn typhoon and flood season;
* the south has monsoon rain from May to October and a dry season from November to April.

The weather is shown under the header and on the map before you commit your dice. It changes how things go:

* **Your sections:** the weather in your home region shifts the odds. For example, monsoon rain gives LOGISTICS −6%,
  MILITARY −3% and COVERT +3%; fog gives COVERT +6%; floods give ECONOMY and LOGISTICS −8%; a dry season gives
  LOGISTICS +4%.
* **Your forces:** rain, floods and typhoons drain extra SUPPLY, and typhoons also drain ARMS.
* **Battles:** rain, floods and typhoons blunt attacks and ground aircraft; fog favours the attacker; clear skies
  favour the side with air power. Each battle log opens with the weather over the field.

## History drift: a world that keeps changing

The **HISTORY DRIFT** bar at the top measures how far your campaign has left real history, from 0% to 100%.

* **Under about 15%** ("on the rails of history"), history plays out much as it did. Dates still shift by a month or
  two in every game.
* **As it rises** (drifting, off the historical path, a different world), scripted history fades:
  * historical orders, enemy operations, diplomatic events, historical events and historical figures happen less
    often;
  * generated ones take their place: new orders aimed at your weak spots, improvised enemy operations with their own
    names, random diplomatic incidents, and new people rising to serve you.
* **What raises it:** going off-road at decision points, factions switching sides, losing historical figures, a
  front far from where it really was, a different post-war world, and, after 1976, relations far from history.
* The same seed and the same moves still replay the same game.

## Heroes & influencers

Up to three heroes serve you at once, and who they are is dynamic.

* **Historical figures** appear around their real dates (shifted a little per game), but only while your war stays
  close to history. Examples: Vo Nguyen Giap, Nguyen Thi Dinh, Wilfred Burchett, Jean de Lattre de Tassigny,
  Genevieve de Galard, Edward Lansdale, Ngo Quang Truong, Souvanna Phouma. The higher the drift, the rarer they get.
* **Rising figures** are generated people:
  * a random name in the right culture (Vietnamese, Lao, Chinese, Soviet, East German, Cuban, French, American,
    Australian, Korean, Japanese), a random sex, and a role that fits the era and side (sapper captain, trail
    engineer, codebreaker, radio broadcaster, field doctor, war correspondent, port director, reform economist…);
  * a random best section, a career length and a short bio;
  * a brilliant (critical) success can bring someone forward, and so can a faction you win over, whose people join
    you.

**Heroes in battle.** When a battle is fought, your heroes may go to the front.

* Fighters (MILITARY or COVERT specialists, field commanders, agents) usually go. Others go only if they are brave;
  each hero has a courage rating.
* Each hero at the front makes your side much stronger: +18% for a fighter, +8% otherwise.
* They may be **killed, wounded or captured**, more likely in a defeat or a long fight.
* Tap **KEEP SAFE** on a hero to keep them out of combat, or **MAY FIGHT** to let them go.

* Each month each hero rolls a **gold D20**. Its die can be committed to **any of the five sections**, like a
  normal die. It adds **+1% per 2 points** there, and **+5% more** in the hero's best section. Each hero card
  spells out this month's numbers, for example "+7% anywhere, +12% in MILITARY".
* A **20** means the section cannot fail. A **1** gives nothing and exposes the hero.
* **Heroes can be lost.** A committed hero can be killed, wounded, captured, exiled or fall from grace. The risk is
  about 1.5% a month in wartime MILITARY or COVERT, and much more on a natural 1. A successful enemy operation may
  also hit one. Heroes kept in reserve are almost safe.
* Heroes also leave when their historical time ends.

**[ 1Q / 1Y FAST-SIM ]** lets an advisor play 3 or 12 months for you. **[ NEW GAME ]** lets you pick a faction, a
seed (the same seed with the same moves replays the same game) and how many dice to roll each month.

## Factions

Every faction has its own flag (shown in the header), its own names in the dispatches, opening strengths and
weaknesses, and section edges: some sections give it bigger gains when they succeed (Eras I–II).

| Bloc | Faction | Tier | Difficulty | Notes |
|---|---|---|---|---|
| Revolutionary | Viet Minh → DRV | major | Standard | Gets more from Military successes |
| Revolutionary | Southern resistance → NLF | minor | Hard | Nam Bo cadres, then the NLF (1960) and the PRG (1969); strong Covert |
| Revolutionary | Lao Issara → Pathet Lao | minor | Very hard | Strong Logistics (the trail) |
| Western-aligned | French Union | major | Standard | Strong Military; hands command to the State of Vietnam in April 1956 |
| Western-aligned | State of Vietnam → RVN | major | Hard | Gets more from Economy and Diplomacy |
| Western-aligned | Cao Dai army | minor | Very hard | Strong Covert; folded into the national army in February 1956 |
| Western-aligned | Hoa Hao militia | minor | Very hard | Strong Military and Covert; absorbed in April 1956 |
| Western-aligned | Kingdom of Laos | minor | Very hard | Strong Diplomacy |

In Era III every faction governs a Vietnamese state, and the header flag changes to that state's flag.

## Command plan: history, and how to leave it

The **COMMAND PLAN** panel shows three things:

* **Orders.** Your faction's own historical objectives arrive on their real dates. Examples: hold the Viet Bac
  (1947), open the Truong Son trail (1959), the Dong Khoi uprising (1960), the Navarre Plan (1953), the Strategic
  Hamlets (1962), hold Nam Tha (1962).
  * Each objective has a goal and a deadline. Sections that serve an open objective get a ★ badge.
  * Meeting the goal gives a reward; missing it gives a penalty.
* **Decision points.** These are moments where history could have gone another way. Examples: Fontainebleau 1946,
  the 1956 elections, France staying in 1956, the sects refusing integration, a neutral Laos in 1962, Kong Le's
  coup, a neutral south in 1969.
  * If you meet the requirements in that month, history leaves its rails.
  * Each decision point has two buttons: **GO OFF-ROAD** (the default) and **FOLLOW HISTORY**, which keeps the
    real outcome even when you could change it.
* **Enemy intel.** The rival runs its own historical operations: Operation Lea, the De Lattre line, Rolling
  Thunder, Tet, the Easter Offensive, the Ho Chi Minh Campaign and, after 1976, the Spratly and border crises.
  * Intel arrives about 3 months ahead and names the section to defend. That section shows ⚠ in the op month.
  * Commit dice there in that month to beat the operation off.
  * Once the war has left the historical path, the enemy adapts: it retargets your weakest section, hits harder
    and improvises new operations.

## Relations: allies, enemies and patrons

The **RELATIONS** panel lists every other active faction and four foreign patrons (Moscow, Beijing, Washington,
Paris). Each one has a flag, a score from −100 to +100 and a status: ALLIED, FRIENDLY, NEUTRAL, HOSTILE or AT WAR.

* **History moves them.** For example:
  * the Hoa Hao turns on the Viet Minh after its founder is killed (1947);
  * the Sect Crisis sets Saigon against the sects (1955);
  * Beijing invades in 1979 and normalizes in 1991;
  * Washington normalizes relations in 1995.
* **You move them too.**
  * DIPLOMACY dice send envoys. The **Envoys →** selector in the DIPLOMACY card is set to **AUTO** by default; AUTO
    shores up a wavering ally, then a patron whose support is slipping, then an enemy faction you could win over.
    You can also pick a target yourself.
  * Successful ECONOMY dice pay your allied militias.
* **What relations do:**
  * Relations better than history make you stronger, and worse ones weaken you.
  * Allied factions help you fight off enemy operations.
  * Hostile factions raid your rear.
* **Factions can switch sides.** A minor faction that drops below −20 **defects** to the enemy, and an enemy minor
  faction you court above +20 is **won over**. If you leave relations alone, they follow history.

Keyboard: keys `1`–`5` commit your picked-up (or highest free) die to a section, `Ctrl+Enter` ends the turn and
`Esc` puts the die back down.

## Layout

| Path | What |
|---|---|
| `docs/index.html` | The page (GitHub Pages serves the `docs/` folder) |
| `docs/assets/js/01-templates.js` | 175 parameterized dispatch templates and the era lexicon |
| `docs/assets/js/02-factions.js` | Historical data: factions, agendas, decision points, the rival's playbook, relations, heroes |
| `docs/assets/js/03-engine.js` | Game engine: calendar, dice and odds, theater dynamics, status machine, black swans, anchors, command plan, radar, score, saves |
| `docs/assets/js/04-charts.js` | Campaign line chart, the hex theater map (real geography) and faction flags |
| `docs/assets/js/05-app.js` | UI controller: tabs, map, tray, news popup, backlog, factions, log, stats |
| `scripts/build_map.py` | One-off builder of the hex map data from Natural Earth (public domain) |
| `docs/assets/css/style.css` | Mobile-first styles (360 px phones up to desktop) |
| `docs/manifest.json`, `docs/assets/icon-*.png` | Installable web-app metadata |
| `scripts/verify_boardgame_sim.py` | Verification: repo, layout and Pages checks, plus a headless engine run |
| `scripts/engine_harness.js` | Runs the real engine under Node for the verifier |

The JS files are classic scripts that share one global (`window.BC`) and load in numeric order. There is no
build step and no dependencies.

## Publish on GitHub Pages

Push the repo, then go to **Settings → Pages → Build and deployment**, choose **Deploy from a branch**, branch
`main`, folder **`/docs`**. The site appears at `https://<user>.github.io/<repo>/`. After changing JS or CSS,
bump the `?v=` query on the asset links in `docs/index.html` so phones don't keep stale files.

## Verify

```sh
python scripts/verify_boardgame_sim.py      # Python 3.11+ (stdlib only) and Node.js on PATH; read the RESULT line
```
