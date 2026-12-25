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
