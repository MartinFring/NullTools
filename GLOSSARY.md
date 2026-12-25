# NullTools

NullTools is a read-only helper extension for the browser RPG Nullvald. It reads game pages and the game's API and turns what it learns about the player and the market into advice.

## Language

### The player

**Player context**:
Everything NullTools knows about the player that advice depends on: their snapshot, inventory, Bank, keep-all choices, tracked items, boons, travel speed, where they are, the gold they can spend (carried and in the Bank), what a training session gives them and market settings. Every surface (popup, hub, in-game window, background) gives the same advice for the same Player context.
_Avoid_: ctx, state, settings

### The market

**Price book**:
NullTools' record of what each item costs on the Marketplace: cheapest listing, quantity for sale, buy order, and when each was last seen.
_Avoid_: prices map, price cache

**List read**:
A reading of the Marketplace list page. Only a full, unfiltered List read can tell that an item is no longer listed.
_Avoid_: market sync, scan

**View read**:
A reading of one item's Marketplace page. It tells about that item only.
_Avoid_: item scan

### Keep or sell

**Next step**:
What the player is about to make or build: the next rank of the weapon type they use, the next armour set of the weight they wear, the next tool for gathering skills they have levelled, improvements not yet built in their home, gathering orders for each skill's best open spot, a few crafts of healing items and meals, and tracked recipes. An item's next-step needs are added up and kept.
_Avoid_: soon, current goal

**Later use**:
Any other known use of an item, further up than the Next step (the next home's improvements, higher gear ranks, tools for skills not yet trained).
_Avoid_: future need

**Worth keeping**:
Spare stock that a Later use needs. It is never suggested for sale and never counted in what the player can sell for.
_Avoid_: reserve, safe to keep

### Get stronger

**Next-step monster**:
One of the nearest monsters above the strongest one the player already beats 95% of the time, in any hunting ground, at most 10 levels above them. Bosses are left out. A monster the player pins comes first. Not the same as the Keep-or-sell Next step.
_Avoid_: target, next monster

**Battle stats**:
Trained stats plus what weapon, armour, school and Boons add: the Training Hall's "In battle". Fights use these.
_Avoid_: real stats, total stats

**Mastery echo**:
A smaller version of a mastered school's signature ability that works in every fight, whatever weapon is held. The school in use works in full instead of its own echo.
_Avoid_: passive, echo bonus

**Guild land**:
The territories the player's guild holds, counted per hunting ground (at most 3). Each makes journeys to and from that ground 5% shorter and adds 2% bonus material chance there.
_Avoid_: territory bonus, claims (a claim isn't land yet)

**Win chance (model)**:
NullTools' own estimate from playing a fight out many times with the wiki's rules. The game's % from a monster card read at full health wins over it.
_Avoid_: odds, simulated %

