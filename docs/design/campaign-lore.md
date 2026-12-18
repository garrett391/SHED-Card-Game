# Shed — Campaign Lore Bible

Working document. Canon lives here; what ships lives in `src/campaign/story.ts`
(dialogue beats) and `src/campaign/characters.ts` (cast, quips, reactions).
Write freely here — nothing in this file is a commitment.

## The Story

**Act I — The Teaching.** Erich, Nick, and Garrett are students. Jake the
Elder comes into town and teaches them the ways of Shed, completely altering
their lives. They become disciples. Jake writes nothing down: the rules live
only in the telling ("as spake by Jake"). That oral tradition is what lets the
teachings drift in Act III, and what makes Chris's written copy matter in
Act IV.

**Act II — The Spreading.** The disciples go forth and spread the teachings
throughout the land. Things go well at first. Chris is one of the people they
teach (planned: he appears in the crowd of The Spreading), and he is the one
who starts writing the rules down.

**Act III — The Schisms.** Dissent emerges. The teachings fracture. Every
table now plays by its own corrupted rules. The disciples set out on a
campaign of redemption — a descent (Dante's Inferno structure, tentative)
through each schism, confronting its author at their own table, by their own
rules.

**Act IV — The Scribe.** At the bottom of the descent sits Chris — the one
who wrote the rules down. He holds the pen, and the pen is ultimate power:
he can rewrite the rules at any time, even mid-game.

## The Descent (boss ladder)

Locked nodes are real people and real house rules. Nothing goes on the
ladder until both are known; there are no placeholder nodes.

| Node | Variant | Host | The corruption | Status |
|------|---------|------|----------------|--------|
| 1 | Jake's Classic | Jake the Elder | None — the pure teaching (tutorial/origin) | Locked |
| 2 | The Spreading | The Farmhand, the Noble, the Barkeep | None — Act II made playable: you teach three novice pupils | Locked |
| 3 | Justin's Schism | Justin | Hard 8s: "the old rules were too soft" | Locked |
| 4 | Super Tens | Greg the Computer Lord | Writes his own rules, like code: 10s burn through 7s | Locked |
| 5 | The Outlaw Pass | The Bandit Chief, the Lookout | Stick-up: a bandit's 7 swaps their lowest card for your highest | Locked (Oct 2026) |
| 6 | Chaos Shed | Gio and Tati, the Chaos Twins | Two jokers: reverse play, swap hands (see below) | Locked |
| 7 | The Second Schism | Justin, the Acolyte, the Zealot | Justin returns having burned every 8: the deck is dealt without 8s | Locked (Oct 2026) |
| 8 | The Council of Schisms | Justin, Greg, Gio, Tati | Semi-finale: each plays by their own table's rules on their turn | Locked (Oct 2026) |
| … | (open slots) | | | |
| Finale | (unnamed) | **Chris the Scribe** | Holds the pen. Rewrites rules MID-GAME. | Not built |

Chris is the finale, however many nodes come before him. The shipped
ladder ends at the Council of Schisms until the next real table is decided.

The ending, for now (Oct 2026): beating the last node plays a short
"to be continued" cutscene (`ENDING_ID` in story.ts): the fog at the edge
of the world thins, Chris's tower appears, a light in its window, someone writing. Art
is cropped from the overworld by the map script. Afterwards the map header
reads "All N tables restored. Something stirs beyond the fog…" and tapping
the tower replays the ending. When Chris's table is built, this cutscene
becomes the lead-in to his node.

Justin's arc (Oct 2026): his first schism says the 8 must obey the 7
(hard 8s); when he returns, the 8 itself is the heresy, so his followers
burn every 8 and his table plays without them (`removedRanks: [8]`). The
first schism's cutscene ends on the disciples approaching his chapel; the
card-burning art belongs to his return.

Recurring schisms (from Jake's playtest, Oct 2026): the schism keeps
coming back, harder each time, as a running theme of disagreement you have
to keep winning to stay true. The Second Schism is the first return; more
returns (Justin or others) can fill the open slots. The Council is the
semi-finale: every dissenter at one table, and the rules change with
whoever's turn it is (`seatRules` on the preset, `homeTable` on each
character, `rules` on each seat in the engine). Justin brings his first
Schism's hard 8s to the Council (removing 8s can't be a single seat's
rule at a shared deck), Greg his Super Tens, the twins their jokers;
the player plays by Jake's Classic. The Acolyte and the Zealot are
unnamed archetypes, like the Spreading's pupils.

Removed (Oct 2026): The 69 (Nina), The OFCOM Standard (Trevor) and The
Backpacker's Codex (the Backpacker) were AI-generated filler from early
drafting and are gone from the game. The engine flags they used
(`sixNineReverse`, `tripleTransparentBurns`, `burnRankRestricted`,
`lastManStanding`) still exist and are tested, so a future real table can
reuse them. The 69 itself is a real house rule (game-rules-variations.md)
and is a candidate for a slot if a real host is attached to it.

Candidate material for the open slots (real, from our own notes):
- The 69: reverse rotation, or the 2-for-1 special.
- Wild / Tame Jokers.
- Unforced Play (invented by Christian the Davis?). Possibly Chris's base
  rule before the pen comes out.
- The Great Counselor / The Forerunner, Jake's tutor
  (storyboards/counsel-members.md): epilogue after Chris?

### Adding a node

Every per-node table is keyed by preset id, so a node is additive:
1. Preset in `RULE_PRESETS` and its id in `PRESET_ORDER` (presets.ts).
   Order there is the ladder order.
2. Map scene in `MAP_SCENES` (mapMeta.ts).
3. Host(s) in `CHARACTERS` and `VARIANT_OPPONENTS` (characters.ts), with
   portraits in assets/characters/.
4. Optional cinematic in `CINEMATICS` (story.ts).
5. Its region on the overworld map (see The Campaign Map).

## The Outlaw Pass — the bandits

Between Greg's machine land and the twins' desert, the road runs through a
red-rock canyon held by bandits (unnamed archetypes: the Bandit Chief and
the Lookout). They sell hand-copied rulebooks from a wagon, which is how
strange rules travel faster than the disciples (the wildfire slide).

Rule (`stickUp`): whoever plays a 7 at the pass swaps their worst hand
card for the best card of the next player. "Best" is by usefulness, not
face value (`cardWorth`): power cards outrank everything (10 > 2 > 8), then
Ace down to 3. (Ranking by face value once let a bandit take an Ace and
hand over a 2, a gift.) A 7 is never taken: a bandit who took your 7 just
got his ammo back and could rob forever (playtest, Oct 2026). Only robs
when it costs the victim. A straight steal would help the victim in Shed
(one fewer card to shed), hence the swap. Bandit bots play 7s eagerly
rather than saving them.

Everyone robs here (Oct 2026): the table itself has `stickUp`, so the
player's 7 robs too, bandits included. The bandits sit under their own
seat rules (the hidden `bandit` preset), and robbers skip anyone sharing
their seat rules, so bandits never rob each other.

Every stick-up involving the player, robbed or robbing, opens a
wanted-poster panel over the table (`StickUpCard`), and play waits until
it's dismissed: "STICK-UP!" with the card taken and the card given, or "No
stick-up this time" with the reason in one line. Playtest feedback (Erich,
Oct 2026): a caption alone made it hard to tell why some 7s traded and
others didn't. A robbing bandit's line goes in the panel, not as table
talk (`selfRob`, where `{card}` is the card taken, and `selfRobPassed`).
Several are Nick's: "This is a hold up!", "Get along, lil brokie."

## Foreshadowing Chris: the golden quill

From the pass on, the Scribe is hinted at, never shown:
- The bandits' rulebooks are sealed with a golden quill: the rules
  everyone plays by come from one hand (in real life, Chris's notes).
- The quill seal recurs, small and easy to miss: on the rulebooks, among
  Greg's printouts in his defeat scene, in the twins' tent.
- Tati names him first: "The Scribe says there are no rules. Only drafts."
  Gio's quip "Have you read the book? Everyone has read the book." hints too.
- The tower in the fog on the map wears the same quill.
- The letters: a quill-sealed envelope lies on the floor of Greg's fallen
  hall; a hooded, faceless visitor hands Justin the same letter and frees
  him. After Justin's second fall the disciples find it: a summons calling
  every dissenter to one table. That is the Council, and at its head stands
  an empty chair with a quill and inkwell set before it. The Scribe called it but never
  appears; the tower in the ending is the first time he is (almost) seen.

**The tutorial.** Chris teaches the tutorial, but only as "Chris, a Shed
enthusiast": a friendly stranger who knows the rules. He is never called
the Scribe there, and nothing in it mentions a quill, a book or keeping
the rules. The campaign's "Scribe" stays faceless and unnamed, so the
reveal at the tower is that the man who taught you is the one holding the
pen. (In real life everyone learns the rules from Chris's notes.) His
tutorial portrait is hooded, like the visitor who frees Justin; that is
left as a hint for now, and an unhooded tutorial portrait is the fix if
it gives too much away.

## Chaos Shed — the Chaos Twins

Gio (red and blue jester) and Tati (purple and green). You face them
together. They live in the desert, beyond the Outlaw Pass; their carnival
stands on the sand. Voice: unhinged, Batman's-Joker energy: laughing at the rules,
delighted by fire, talking to the deck. No real-world location.

The joker edition, shipped Oct 2026 (`jokers: true` on the preset):
- Two jokers per deck (four with two decks): a red joker and a black joker.
- Both are wild (playable on anything) and invisible on the pile, like the
  8: the next player plays on whatever is under them.
- Red joker: reverses the direction of play.
- Black joker: swaps your hand with another player's, after you draw back
  up to three. You choose who; a blind face-down flip swaps with the next
  player. If the joker was your last card you're out and nothing swaps.
  Swapping for an empty hand can put you out, and handing over an empty
  hand puts the other player out if their hand was all they had left
  (until Nov 2026 the engine missed this and the game froze on their turn).
- Bots save jokers for last and steal the smallest hand.

The 9 no longer reverses in Chaos Shed; it was a stand-in until jokers
existed.

## The Campaign Map

Shipped Oct 2026 as a 16-bit strip that climbed from bottom to top;
repainted Nov 2026 as one fairytale land, wider and taller than the screen,
that you pan across. No sea round it: the map runs to its edges. The three
heroes stand at the current node.

When a table is won and the next unlocks, the heroes walk the road to it
the next time the map comes up, and the map pans with them (where they
last stood is saved, so this holds across closing the app). Pan them off
screen and a button brings you back to them. With every table restored,
tapping the line at the top ("Something stirs beyond the fog…") pans to
the tower.

A button in the bottom-left corner shows the whole land at once, small,
with markers only. Tapping anywhere on it, or on a marker, goes back in
close on that spot. Nothing is laid over the painting (markers, heroes,
animations) until the painting itself has loaded.

The land: Jake's old wood in the south-west (deep forest, the campfire
clearing, one giant elder tree hung with lanterns, wisps between the
trunks); farmland and the village of The Spreading on a river (cottages,
wheat, a windmill, sheep); Justin's chapel on its hill with the graveyard;
a volcano in the east with Greg's machine keep at its foot, and small signs
of his technology in the ash (a power line from the volcano to the keep, a
dish, an aerial, terminals, circuit traces, cogs, a mine); the Outlaw Pass,
a red-rock canyon with the bandits' camp and their wagon of quill-sealed
rulebooks on its rim; Gio and Tati's carnival on the desert plain (big top,
checker plaza, balloons); a lake; Justin's dark cathedral in a dead marsh
for the Second Schism (red banners, burning cards, a ruin nearby); and the
Council's round table in a ring of pillars on a cliff-edged plateau with a
waterfall. Across the north runs a wall of snow peaks with glowing
crystals, and on the tallest, above the cloud, Chris's tower and quill.
The tower is scenery, not a node.

The road wanders: east along the south from the wood to the chapel, north
to the volcano, back west along the canyon floor, over the river to the
desert, round the lake both ways, through the marsh, up onto the plateau
and into the mountains. Four short side paths lead to places that aren't
tables (the windmill, the mine, the foot of the waterfall, the marsh
ruin). Each ends at a secret table from another world (see The Other
Worlds). Idea not decided: Chris hidden in the background.

The painting is still, but small things move over it: smoke from the
village chimneys and the volcano, the campfire and torches, the wisps in
Jake's wood, ripples running down the river, glints on the river and
lake, the waterfall, embers in the lava, bubbles that swell and burst in
the lava pools and the crater, the windmill's sails turning, a fold of
shadow crossing each banner, birds flying over now and then, and stars
that blink. The chimney smoke and the sails (`assets/map/sails.png`) are
not in the painting at all: the app draws them, so they can move. The map script notes where each is (`life` in
overworld.json) and `src/components/MapLife.tsx` animates a few pixels
over them. Held still when the device asks for reduced motion.

Each table's marker carries a small pixel icon on its own colour (a
playing card, the moon, the chapel, a flame, a bandit's hat, the big top,
a candle, the scales), drawn by the map script (`ICONS`) and named in
`src/campaign/mapMeta.ts`. A beaten table keeps its icon and gains a gold
rim and star. Only the table the heroes stand at shows its tagline; the
others show just a name, so the painting isn't covered. Tapping a locked
table says what unlocks it.

How it's built: `scripts/map/build_overworld.py` paints the land as pixel
art and writes `assets/map/overworld.png`, `assets/map/heroes.png`, the
marker icons in `assets/map/icons/` and the
node positions and the road between them (`walks`) in
`src/campaign/overworld.json`. app/campaign.tsx draws the
image larger than the screen, pans it both ways and lays live node markers
over it. Each table's landmark is drawn by its own region painter in a
small tile, which the script sets down wherever the land wants it. To add
a node, write a painter for it, add it to `REGIONS` in ladder order, give
it a place in `NODES`, `TILES`, `RESERVED` and `SCATTER_ON`, draw its
marker in `ICONS` (and name it in mapMeta.ts), add it to
`ROAD` (and its stretch to `ROUTE`, the way the heroes walk) and re-run the
script (a test fails if the map and `PRESET_ORDER`
disagree).

## The Other Worlds

Four secret tables, one at the end of each side path. They are a joke, not
canon: nobody there has heard of Jake, the schisms or the Scribe, the
story never mentions them, and nothing on the ladder waits on them
(Garrett, Dec 2026: "some fun random thing, like one node leads to a water
world, another to aliens playing Shed"). They use the splash art that had
no table.

| Where | Table | Rules | Hosts | Art |
|-------|-------|-------|-------|-----|
| Under the windmill (after The Spreading) | The Back Room | Every 2 is missing from the deck: no resets | Inspector Malone, Vivian Vale | noir |
| Down the mine (after Super Tens) | The Neon Deep | Three 8s in a row burn the pile; a 10 burns through a 7 | Zero, Miss Voltage | cyberpunk |
| By the marsh ruin (after The Second Schism) | The Visitors | Scrambled by radio: the 10 resets, the 2 burns, the 7 is invisible, 8 means play lower | Zorp, Blip, Bessie the abducted cow | space |
| Behind the waterfall (after The Council) | The Drowned Table | Every 9 reverses the direction of play | Queen Marina, Old Barnacle | Atlantis |

Each shows on the map as a "?" once the table its path leaves from is
beaten, with no name. A two-beat intro plays, then the table. Beat it and
the "?" becomes its icon and name, the table joins free play and the
rules screen, and its splash can be pinned as the Home scene. They don't
count toward "tables restored" or the campaign achievements. The rules
are all existing engine switches; none needed new engine code. The jungle
splash is still unused.

Where they live: `SIDE_TABLES` and the presets in
`src/campaign/presets.ts`, hosts in characters.ts, intros in story.ts,
`SIDE_SCENES` in homeScenes.ts, `SIDES` and their icons in the map script.

## Chris the Scribe — boss design notes

Origin (real life): Chris was not taught by Jake. Nick and Garrett taught him
later, and he took off writing the rules down in his phone notes and sharing
them. Whenever anyone asks for the rules now, they get sent Chris's notes. So
the written rules everyone plays by are Chris's version, and whoever holds the
notes can change them. In-world, the notes need a medieval equivalent (a
ledger, a scroll, a book of rules) — undecided.

Real-life gimmick source: Chris often played when it wasn't his turn.

The gimmick is architecturally cheap: the engine reads `state.ruleConfig` on
every call and nothing assumes it is constant. A rewrite is: swap the config,
emit a `ruleRewritten` event, announce it loudly in the UI.

Design directions (pick one, tune in playtesting):
- **Reactive rewrites (current favorite):** whenever a rule hurts Chris, he
  rewrites THAT rule. Burn his pile with triple 8s → triple 8s no longer
  burn. You exploit 7-or-lower → 7s become normal. Sore loser with a pen.
- **Scheduled rewrites:** every N turns, one rule flips, telegraphed a turn
  in advance ("Chris uncaps the pen...").
- **Escalating rewrites:** starts as Jake's Classic (the original manuscript)
  and drifts one rule per rewrite toward hostile config.

Constraints to respect:
- Every rewrite must be announced (interstitial + table-talk bubble + log
  entry). Silent rule changes will read as bugs.
- Rewrites should never invalidate cards already on the pile — only future
  plays. (Engine handles this naturally; each play re-checks current config.)
- The player should be able to open the rules sheet mid-game and see the
  CURRENT ruleset (the rules screen already renders from ruleConfig).
- Consider a hard cap (e.g. 3 rewrites per game) so the fight is unfair in a
  fun way, not a fair way of being unfair.

## The Protagonists

Erich, Nick, and Garrett — the three students (see reference art: the
Ancient Learners' Deck). In the story art: Erich has the beard, Nick wears
glasses, Garrett is clean-shaven (middle of intro1.png).

Real life: Jake taught Erich, and Erich taught Nick and Garrett. The story
has all three learn from Jake because it reads better.

Decided (Oct 2026): the player does NOT pick one of the three. A "choose
your disciple" picker shipped briefly and was removed. It changed only a name
and a portrait, the cinematics always speak of the three as a group, and it
blocked the first deal on a choice with no basis. The player stands in for
the disciples as a whole; in campaign the human seat is named by the player
(default "Player 1"), same as free play. "You" was rejected as the default
because engine log lines read "You picks up the pile".

The disciple portraits (erich.png, nick.png, garrett.png in
assets/characters/) are kept for later use, e.g.:
- Interstitial narration voice between nodes ("Nick swore he saw Greg's
  sleeve move").
- Multiplayer seats when local multiplayer lands (three heroes, three seats).

## Structure notes

- Cutscene writing: one or two short lines per caption (the Act I intro is
  the model). Each dissenter's cutscene names the rule you'll face. No
  compass directions or "above/below" in story text: the map's direction
  changes, so say "further along the road" or "beyond the fog" instead.

- Map direction: the overworld climbs UPWARD (start at the bottom) toward
  Chris's tower. A Dante-style descent would mean repainting the map.
- Pre-game dialogue: first visit to each node plays a short
  CharacterDialogue exchange (disciple vs. dissenter) before the deal.
  Beats live in src/campaign/story.ts, keyed by preset id.
- How the hosts play (Nov 2026): each has a `botStyle` in characters.ts,
  picked to fit them (strategy.md has the styles). Jake plays the plain
  strategic game; the pupils are novices; Justin, the Lookout and the
  Acolyte are cowards (smallest card first); the Bandit Chief and Tati are
  schemers (they loot small piles with power cards in them, then burn); Gio
  and the Zealot are reckless (biggest card first, jokers at once); Greg is
  sharp: the Computer Lord plays every option out before he moves, and is
  the strongest bot in the game.
- Post-game: the node's host speaks one line on the results screen, from
  `endLines` in characters.ts (a win pool and a loss pool). Every host has
  theirs. A host at more than one table can give a table its own pools
  (`tableEndLines`): Justin's lines change across his first schism, his
  return and the Council. At a shared table a random host speaks, except
  that a host who beat you always gets the last word.

## Home scenes

The Home screen sits you at a table in the campaign place the heroes have
reached: the same seat and hands every time, a different place. Beating a
table unlocks its scene for pinning in Settings; otherwise Home follows
the campaign. Scenes live in `src/campaign/homeScenes.ts`; a table without
art borrows the nearest earlier scene.

All scene art copies the layout of `assets/images/medieval/splash-medieval.png`
(768x1376, first person, hands and a fan of cards at the bottom, the top
quarter dark for the title, one main light between a quarter and halfway
down).

| Table | Scene | Art |
|-------|-------|-----|
| Jake's Classic | Jake's old wood by moonlight: stump table, hanging lantern | `forest/splash-moonlit-wood.png` |
| The Spreading | The village tavern | `medieval/splash-medieval.png` |
| Justin's Schism | The heretics' cathedral: crimson banners, the green-lit book | `cathedral/splash-cathedral.png` |
| Super Tens | Greg's machine hall: circuit-board table, glowing monitors | `machine-hall/splash-machine-hall.png` |
| The Outlaw Pass | The saloon | `wild-west/splash-wild-west.png` |
| Chaos Shed | The twins' big top: spotlight, curtains, cards in the air | `big-top/splash-big-top.png` |
| The Second Schism | Justin's cell: one candle, burning cards, no 8s | `cell/splash-cell.png` |
| The Council of Schisms | The round table in the ring of pillars, the empty chair | `council/splash-council.png` |

The noir, cyberpunk, space and Atlantis splashes belong to the other
worlds' secret tables and unlock as Home scenes when those are beaten
(`SIDE_SCENES`). The jungle splash belongs to no table yet. Card backs could later
ride on the same scenes (one theme: background, accent, card back).

## Backlog

- **Chris was there all along.** When Chris the Scribe is finally
  revealed, show that he has been in the background of the whole story,
  taking notes: in the crowd at Jake's teaching, watching through a
  window, riding with the bandits, in the stands at the twins' carnival.
  Plan:
  1. Settle his look first: one silhouette that reads at a glance
     (hood, quill, book of notes). He is probably the hooded visitor who
     freed Justin, so start from that design.
  2. Paint him small into existing story art (Gemini edits of the
     current slides), easy to miss on a first playthrough. He's never
     named or pointed out before the tower.
  3. At the reveal, a quick montage replays those scenes with him
     circled or lit up, ending at the tower: "He was there the whole
     time. Taking notes."
  This bends the rule "the Scribe is never shown before the tower":
  he's in plain sight but unseen until the reveal.

## Open questions

- Inferno framing: full commit (circle numbers, "descend" language, map
  inversion) or just structural inspiration?
- Does beating Chris restore Jake's Classic as "the one true rule set", or
  is the ending that all schisms are legitimate tables? (The second reading
  is warmer and matches how card games actually live.)
- Chris's variant name: The Scribe's Edict? The Manuscript? Errata?
- ~~Do the three protagonists have distinct roles/personalities, or are they
  interchangeable player skins?~~ Neither: they're the story's collective
  protagonist, not a player choice (see The Protagonists).