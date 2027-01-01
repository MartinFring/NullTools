# Changelog

All notable changes to NullTools, newest first.

## 0.64.0 – Less to read, easier to tap
- **Now shows one thing first.** Next up stays on top with a bigger button. Below it, "Also ready" lists the next two steps, one line each; tap one to see why. The training line no longer repeats what Next up already says (it still shows when bonus focus is about to fade).
- **Library › Plan starts with one step.** "Do this next" is one large card with its reason. The rest are short rows under "Also ready", each with its kind (Hunt, Mission, Gold…), instead of six cards that all looked equally urgent.
- **Keep or sell gives one answer per item.** A row says "Sell 1,228 · keep 1" and what that brings, instead of the same item under both Sell and Worth keeping. The empty Keep card is gone.
- **Library › Items: the "to sell" count makes sense now.** The header says how many you have *spare to sell* and has a **Show them** button (and a **Spare to sell** filter) that lists exactly those items, biggest value first. Before, it counted spare items from every group while the group called "Safe to sell" only held boss trophies; that group is now called **Boss trophies**. Each group shows how many of its items have some to sell, items you sell part of also count as kept, and Sell tags are green like everywhere else.
- **Millions read "1.5m",** the way the game writes them, not "1475.1k".
- **Phones: five buttons along the bottom.** Now, Goals, Training, Items and More. More opens the other sections, the Library and Settings, with their counts. If you changed the section order in ✎ Customise, your first four sections stay in the bar.
- **Easier to read and tap.** No text smaller than 12 px (count badges 11 px). Title bar buttons are bigger (28 px on a computer, 44 px on a phone) and every one has a name for screen readers. The pin and Customise buttons use clear icons instead of emoji, and "Keep all" lost its ✋.
- **Empty views tell you where to go.** When a view has nothing yet, it says why and has a button to the game page that fills it (Hunting Grounds, Training Hall, Inventory, Deeds, Lodgings, Marketplace).
- **Calmer for those who want it.** With "reduce motion" turned on in your system, the window, popup and Library don't animate.
- **The popup uses the window's names:** Plan, Hunting, Gathering, Training, Inventory, Library. The second Library button at the bottom is gone.

## 0.63.0 – Pin the window beside the game
- **📌 Pin the window to the side.** A new 📌 button in the window's title bar docks it to the right edge of the page, and the game moves over to make room, so the window never covers it. On a wide screen the game only slides into its empty edge; on a smaller one it gets a little narrower. Press 📌 again to let the window float. Minimise or close the window and the game gets its full width back. Computers only: on a phone the window stays a sheet at the bottom.
- **Dock left and Dock right work the same way now.** Before, a docked window sat on top of the game's edge. It also no longer covers the page's scrollbar.
- **Fixed: the home upkeep reminder names the right deed.** Once Homeowner is done, the upkeep nudge in Goals › Deeds points to Home Comforts instead.
- **A privacy policy.** PRIVACY.md says what NullTools reads, that it all stays in your browser, and what is sent where (only nullvald.com, plus Google Fonts for the fonts on the Settings and Library pages). The README says the same.

## 0.61.2 – Upgrades say what they mean
- **Upgrades show what the % is.** Items › Upgrades has a box for your next monster with your chance to win: with what you wear now, and with each weapon or armour in the list. Hover a % to see what it means. The materials the shop wants have their own line, with how many you have; click a material to open it on the Marketplace.
- **A weapon you can't use yet waits its turn.** When a weapon needs a higher school rank than you have, it is never marked affordable and comes after what you can use now. It shows the school XP you still need (read from the Training Hall) and roughly how many days of hunting that takes, when that is longer than saving up the gold.

## 0.61.1 – Market sale times fixed
- **Fixed: market sale times.** The game writes the times of the latest sales in realm time (UTC), but NullTools read them as your own local time. In Sweden every sale looked an hour older than it was, so a sale near the edge could fall outside "last 7 days" or the price trend. The fight log already had this fix in 0.59.

## 0.61.0 – Cards, hover hints and what items are for
- **Every block in the window is its own card,** with a coloured edge that shows what kind it is: green to sell, gold to keep, blue for later, teal for gathering, orange for training, red for fights, purple for goals.
- **Explanations hide until you hover them.** Grey help text moved into a small ⓘ on its card; buttons, tabs and badges show a hint when you rest the mouse on them. On a phone, tap the ⓘ. The grade legend in Items › Keep or sell folds away under "Item rankings".
- **Hover an item name to see what it's for.** More lists in the window now show the item card when you rest the mouse on a name: Market › Deals right now and Prices, Hunting drops, the materials in Tracked, and your tools and gear in Items. Names with a card have a dotted underline. To look up any item by name, use the search in Library › Items.

## 0.60.0 – Tabs that match the game, and your home counted right
- **The window's tabs now follow the game's own menu:** Now and Goals first, then Training · Market · Hunting · Gathering · Items. If you know where something is in the game, you know where to look in NullTools. Hover a tab for the game place it belongs to.
- **Plan is split up, so each part has one home:** today's training, the happy jump kit and the Train Planner are one view, Training › Kits; "Get stronger" is Training › Gains, "Where gold buys the most training" is Training › Programme, weapon, armour and tool upgrades are Items › Upgrades, your home and horses are Goals › Save for, and Gathering has its own tab.
- **New: Hunting › Monsters** lists where to hunt, with your win chance and gold and XP per courage. **New: Market › Prices** shows what you own whose price is rising or dropping, backed by real sales.
- **Gathering always lists your five skills,** with your level, what the spot you can use gives (and what it's used for), the next spot and the best material later in the game.
- **Item grades in colour:** S orange, A purple, B yellow, C white, wherever a grade shows: Items › Keep or sell, item tooltips, the Library and the Marketplace page. Keep or sell explains the grades in a small legend instead of one line of text.
- **⟳ Refresh in the title bar** reads your inventory, market prices, shops and training again in one press.
- **"📍 For this page":** when the game page you're on has its own view in NullTools, a line at the top takes you there in one press. The window never switches by itself.
- **Each view says what it's for** the first three times you open it, and **⤢ Larger** opens the bigger copy in the Library.
- **The Library is a reference now:** its menu shows Items and Recipes. Plan, Training calc, Hunting stats, Tracked, Tools and Market prices open from ⤢ Larger in the window.
- **On phones** the tab bar has two rows, with an icon and a short name on each button.
- **✎ Customise** still hides, reorders and renames tabs and views. Moving a view to another tab is gone, so the game's menu and "For this page" always point to the same place. Your old layout moves over by itself; a hidden Log becomes a hidden Hunting.
- **A warning before you travel with no health potions.** On Hunting Grounds, every Travel button gets a red "No health potions packed" line when your travel pack has no Healing Draught or Elixir of Life. Press Travel anyway and NullTools asks "Are you sure you want to go empty handed?" first. NullTools checks your pack once a minute while you're on the page.
- **Fixed: a pinned Healing Draught counted as packed.** The Inventory page also names pinned items that are not packed right now, and NullTools read those as packed. So the "Pack healing draughts first" step in Next up never showed. Now only what is really in your pack counts. Items › Bag also warns when your pack has things in it but no health potions.
- **Home improvements are now in "Where gold buys the most training"** (Training › Programme). Each Study, Garden, Bathhouse or Household staff you haven't built is listed with its gold, the logs it needs and how many you have. They are often the cheapest way to more focus.
- **Moving to a better home is worked out with the focus you'd really have.** Improvements stay behind when you move, so they are no longer counted in the new home. A move that gives no more focus than you have now is named as such.
- **The game's own prices.** NullTools reads what the Lodgings page asks for each home after your trade-in, so "Save for it" and "you can afford it" use that amount.
- **A home's cost counts what you get back.** You get 75% of what you paid back when you move or sell, so only the quarter you lose, plus upkeep, counts against it. Homes no longer look two to three times dearer than they are.
- Open Lodgings once after updating so NullTools sees your improvements, trade-in and prices.
- **New kits in the Train Planner: Budget, Medium cost/gain and Best gains>cost** (Training › Kits). They replace Starter, Mid and Late.
  - **Budget:** the most training per gold that fits your gold (carried and Bank). Boosters you own count as free. It only buys materials that really sell on the market. If nothing fits, it uses what you own first and the rest from shop gold.
  - **Medium cost/gain:** where more gold stops paying. Past it, another 1,000 g buys less than half the training per gold you got so far.
  - **Best gains>cost:** the biggest jump one booster cooldown holds. Only on an exact tie do you get the cheaper one.
- **Kit prices count everything.** Materials are priced at market price when they really sell, otherwise at what a merchant pays. Tolerance is priced too, at what cleansing it at the Temple costs at your level. It's free below level 10. You can turn this off in Settings › Item tier list.
- **Your own focus per session.** A training session uses 2 to 3 focus. NullTools now uses your exact number: from the Player API if you have a key, otherwise read from the Training Hall's own estimate. Without either, it uses 2.5.
- **Every kit includes a Dawnbreak Elixir.** Each kit ends with the Elixir and a second Train max, even if you don't have one yet. A full day of Guild missions gives you one. The kits are picked with that second round counted, so they lean more on sweets.
- **The kits follow "Bars now" and "Full bars".** Before, they were always worked out from full bars. With "Bars now" picked, a kit of your own could beat Late. Now Best gains is the best for the bars you're looking at.
- **Fixed: kits could miss the best mix of energy and focus.** The kit search stopped at +5,000 extra focus, so with Starfall Sugarwork it filled the kit with Honey Cakes, sometimes losing over a third of the extra training. It also stopped up to 24 energy short of the 1,000 cap. Both are fixed, and every kit is now checked against a search of every kit that fits.
- **Library › Items has categories.** A bar above the list: All items, Materials, Consumables, Loot and Special Items. Consumables and special items (event and supporter items) are listed too now. They get no keep or sell advice, and bound items show as bound.
- **Event items count as the usual item.** A Yuletide Stormbrew Mead works like a Stormbrew Mead, so the happy jump planner and kits count it. The happy jump helper uses the event copies first, since they can't be sold.
- **"New" marks.** Items that turn up in your inventory for the first time get a "New" tag in Library for 7 days, and the Items button shows how many there are.
- **The happy jump is easier to read.** It shows one kit at a time. A switch flips between Best value, Biggest and, when it differs, With your gold now. The kit you track shows first.
  - One list per kit: each item with how many you have and a Buy button. The full steps, the Max warning and the finer numbers are under "How to do it".
  - Next programme now lives only in Training › Programme. "Sweets for the energy you have now" only shows when eating sweets now pays off. The gold bar only shows when you can't afford the kit.
  - Best monsters shows 3 rows, with "Show more" for the rest.
  - Small text in the NullTools window is a bit bigger and lighter.
- **Keep or sell counts what you really need next.** An item's needs for your next step are now added up, not just the biggest one. Oak Log for your next bow and your home's improvements is kept for both.
  - **Your next step:** the next rank of the weapon type you use, the next armour set of the weight you wear, the next tool for gathering skills you've levelled, and the improvements you haven't built in your home. Gear ranks you're already past no longer hold materials back. Open your Inventory once so NullTools sees what you wear; until then it keeps the next rank of every weapon type and armour weight.
  - **Home improvements count.** Logs your home's Study, Garden, Bathhouse and Household staff still need are kept. Open Lodgings once so NullTools knows which ones you've built.
  - **Gathering orders:** 10 are kept only of the material from each skill's best open spot, the only one the guild asks for. Open Gathering once so NullTools knows your levels.
  - **New: "Worth keeping".** Spare items that a later use needs, like your next home's improvements or gear further up, are shown as Worth keeping. They are never suggested for sale and not counted in what you can sell for.
  - **Guild hall:** logs now say which hall level uses them and how many each upgrade needs. NullTools doesn't hold them back for the guild; use ✋ Keep all if you want to give them.
- **New: Training › Gains (Get stronger).** Which stat gets you to a 95% win against your next monsters, and how far.
  - Shown like this: "Next step: Fey Knight 71% today · Fastest to 95%: Defense +2,800 (~22 sessions) · Alternatives: Accuracy +2,900 · Evasion +3,900". The two harder monsters after it are listed below.
  - **Your next step** is the nearest monsters above the strongest one you already beat 95% of the time, in any hunting ground, up to 10 levels above you. Bosses are left out. Pick "Pin your own monster" to put one first.
  - **How it's worked out:** NullTools plays the fight out many times with the wiki's fight rules, your battle stats and martial school from the Training Hall, and each monster's stats from the wiki. Against the game's own % it comes out 0 to 6 points lower, so it errs on the careful side. A % with ~ in front is this estimate; once NullTools has read a monster card at full health, the game's own % is shown.
  - It also says how much health a won fight costs at 95%, so you know when to bring healing potions.
  - Open the Training Hall once after updating so NullTools sees your battle stats and school.
- **New: Save for.** One list of what to save gold for, each with its own gain: the next training programme, the best step for your home (an improvement or the next home), and horses.
  - **Horses:** one quality up on the horse you ride, and the other kinds at Common. Each shows how much quicker your journeys get, the minutes it saves a day from your own trips over the last week, pack slots and feed per day. You get a warning when the feed is more than your courage earns a day.
  - NullTools counts your journeys from now on (it sees where you stand on the Hunting Grounds and Gathering maps). Open the Stables once so it knows your horses; until then it works your horse out from your journey times.
  - **Weapons and armour:** the next weapon at Brannoc's Forge that beats yours and the next full armour set of the weight you wear, each with your win chance against your next-step monster before and after ("Fey Knight ~71% → ~84%"), the price and the materials. Open Arms & Armour once so NullTools knows what you wear.
- **Gathering advice only shows when it pays off:** when a skill's best spot gives more gold per courage than your best hunt (a material you need for your next step counts at its Marketplace price), or a new spot opens within one level. The (!) next to each skill tells what its materials are used for, now and at the next spot.
- **Armour you can gather yourself:** when the next armour set is your best gear step, Gathering lists the materials you still lack, where to gather them, the courage it takes and what they would cost on the Marketplace.
- **Guild territories count:** open Territories once and NullTools knows your guild's land. Journeys to and from a hunting ground where your guild holds land are 5% shorter per territory, and gathering there has +2% bonus material chance per territory (wiki: Territories).
- **Mastery echoes count in the win chance:** a mastered school's echo works in every fight, so Get stronger now counts it too.
- **Fixed:** the Stables page is read as the game draws it now: the horse you ride and every horse you own.
- **Next up: a happy jump kit short of materials is still a plan.** Materials you lack (like Wild Honeycomb for Candied Figs) now count at their Marketplace price, so Next up says "Get your jump kit" and what to buy instead of "Train now". When no kit is in reach, the Train step says why. The booster cooldown only stops a jump when it is near its 24 h limit.
- **Armour upgrades are suggested on their own.** Whenever the next armour set of the weight you wear is within your gold (with the materials you lack at their Marketplace price), Items › Upgrades says "Upgrade your armour: tier N set", what it adds and what to buy. Open Arms & Armour once so NullTools knows what you wear.
- **Gear shows its tier.** Every armour piece is marked "Tier 1" to "Tier 6" and every weapon with the school rank it needs ("Rank 2"), on the game's Inventory page and in Items › Bag. Hover for the details.
- **Suggest a feature.** A link at the bottom of the Library menu opens a new idea on GitHub. NullTools sends nothing by itself.

## 0.59.1 – Safer market sale reading
- **Fixed:** reading the "Latest sales" table on a market item page could freeze the tab on unusual page markup. It now reads it in one quick pass. Prices and sales come out the same as before.
- **Fixed:** a sale without a gold price in that table no longer swallows the sale below it.

## 0.59.0 – Next up plans your next happy jump
- **Next up now plans backwards from your next happy jump.** When the booster cooldown has room, it no longer just says "Train": it walks you through getting the kit, emptying your courage, the jump, the Dawnbreak Elixir and training again. A line under it shows the steps that follow.
- **Courage first, if you have a Dawnbreak Elixir.** The Elixir fills courage too, so what you have left would be lost. Mission orders come first, then gathering close by. Without an Elixir your courage is left alone.
- **Hold or train?** Close to a jump, Next up tells you to keep your energy. Further away it says to train. It works this out from your own bars and refill speed.
- **Bosses are back.** A new Bosses card on Now shows who is awake, how long is left and when you can claim one again. Next up sends you when you have a fair chance, enough courage and time to get there. No alerts: the game has its own.
- **When will a boss wake?** NullTools notes when bosses wake while you play. If a boss turns out to keep a rhythm, you get a likely time window and Next up says when to leave. If there is no rhythm, it says nothing rather than guess. This needs at least 10 sightings of a boss, so it takes a while.
- **Not enough courage for an awake boss?** If you will have enough before it leaves, Next up says to save it, and from when you can fight.
- **Notify me when ready:** steps that wait for a time, like enough courage for an awake boss or a happy jump, now have a 🔔 button. When the time comes you get a note in the game, and a desktop notification if you allow it. Before telling you, NullTools checks that the boss is still there. Your browser has to be open.
- **Exterminations:** open your guild's Exterminations tab and Next up reminds you of a party you can join, or to look again later.
- **Donate your Extermination pay** (off by default): choose the guild treasury or the Common Chest in Settings and Next up reminds you after a win.
- **No healing draughts in your pack?** Next up says to pack some before it sends you travelling.
- Missions that end within 3 hours and can still be finished now come before the jump.
- **Fixed: boss wins counted as losses** in your statistics and win chances. Fights already saved are corrected.
- **Fixed: fight times.** The game writes them in realm time (UTC), but NullTools read them as your own local time. Statistics per day, mission progress and boss waits now use the right time, also for fights already saved.
- Players who turned happy jumps off, or can't afford a kit, get training, courage and missions as before.

## 0.58.0 – Told when you're undercut
- **NullTools now watches My market for you.** Every 10 minutes it reads your listings. When another seller asks less, a small note in the corner of the game says which item, their price and yours, with a link to My market. The Now tab shows it too.
- **You are told once per offer.** Dismiss it or open My market and it stays away until somebody asks a new price.
- **Same advice as the ↓ button:** when merchants pay more than undercutting would, or the other seller asks far too little, the note says so.
- **Desktop notification, if you want it:** off by default. Turn it on under Settings › Market values and your browser asks for permission.
- It only works while your browser is open and you are logged in. It never changes a price; you still do that yourself.

## 0.57.2
From a last check of 0.57.0 and 0.57.1 before release.
- **Hunt or gather** now looks at the hunt that pays most with its loot, not only the best gold hunt. The same goes for a savings goal. *Best gold* still means gold alone, like on the Hunting Grounds page.
- **Loot per fight follows your win chance now.** Old losses no longer make a monster's drops look rarer than they are.
- **Guild missions and Deeds use the same win chance** as the planner, your latest fights included.
- **First look at a hunting ground while hurt:** those monsters are no longer called too hard. Open the page at full health for the real chance.
- **Archie and Daisy** also leave *Don't miss* when the game says today's pets are done.
- **Upkeep warning:** a Bank amount older than a week is no longer trusted.

## 0.57.1
Checked against the live game pages.
- **Training gains fill themselves in.** The Training Hall shows what a session should give. NullTools now reads that, so the planner, happy jumps and the training calculator show real stats without calibrating by hand. The calibration fields are gone.
- **The focus bonus is exact** at any amount of focus, also between and above the wiki's steps.
- **A Train max is rounded up once**, like the game does. The calculator used to round every session up and showed a little too much.
- **Travel times count the seconds.** "6 min 48s" was read as 6 minutes, so journeys looked shorter than they are.
- **Fight log places** no longer carry "9h 37m ago" along in lists and exports. Fights already saved are cleaned up.
- **Archie and Daisy:** the reminder also hides when the game says today's pets are done, for example after petting on your phone.

## 0.57.0
Every number NullTools works out was checked against the wiki and the game's own pages. These were off:
- **Your Bank counts.** The game pays with the gold you carry first, then your Bank. "You can afford it", happy jump kits, tools, tracked recipes and your savings goal now count both. "Bank your gold" still looks only at what you carry. NullTools sees your Bank when you open it, and stops counting it after a week.
- **Win chances follow you as you grow.** Old losses used to keep a monster looking hard long after you had outgrown it. Now the game's own win chance at full health leads, and your fights since then adjust it.
- **Looking at Hunting Grounds while hurt** no longer makes monsters look too hard. NullTools remembers your chance at full health.
- **Spend courage: hunt or gather?** Gathering was compared with a hunt's gold only. It now counts the loot too.
- **Loot and gathering are priced for the whole haul.** One buyer who wanted a single piece at a high price used to set the price for all of them.
- **"A normal day" is a real day.** Happy jumps were compared with one full energy bar and looked up to five times better than they are. They are now compared with all the energy you get back in 24 hours, also at the faster supporter refill.
- **Exact gold.** Amounts the game shortens ("15.4k") are read in full where the page has them, and some big prices that were missed are now read. Undercutting a shortened price goes low enough to really be cheaper.
- **Courage for gathering missions** was twice too high (a gather gives 2 on average). Bonus finds now get an estimate too.
- **Constitution Boon** raises the tolerance limit shown for kits.

## 0.56.3
Small fixes from a design review.
- **Gold per hour is the same everywhere.** Log › Fights divided your gold by all the time between your first and last fight, sleep included, so it showed far too little. It now counts hunting time only, like Stats does.
- **Readable links in the in-game window.** *Settings* and *Hide* in Log › Stats and *Open Lodgings once* in My goals were dark blue on dark brown. They now follow your theme.
- **Tidier Library.** Titles in Hunting stats all start on the left, the Training and Shopping cards in Plan have space around their text, and the *Daily* tag is as wide as its word again.
- **Labels for screen readers** on the Training calculator's fields, the fight range in Log › Fights and *Restore a backup* in Settings.

## 0.56.2
- **Gold reads "670.4k", not "670.4kg".** Big gold amounts everywhere (Hunting stats, Training calculator, Plan, market pages, the in-game window) now end in just *k*. Small amounts still read "600g".
- **Training calculator counts the Dawnbreak Elixir, like the happy jump does.** The happy jump's *Biggest* kit (8 Stamina Tonics + 17 Candied Figs) looked worse in the calculator than 10 + 9. Both sums were right, but the planner counted a second Train max after drinking a Dawnbreak Elixir (it keeps your extra focus), and the calculator didn't. The calculator now has a *Dawnbreak Elixir after Train max* box, ticked when you own one, so the two give the same answer.
- **Scan market & inventory is back in the Library sidebar** under *Update now*, next to Sync fight log. The button on the Market prices page stays too.

## 0.56.1
- **Undercut on My market: red, locked label when merchants pay more.** When undercutting would pay you less than a merchant after tax, the listing shows a red **🔒 ✋ merchants pay 2,800g** (with the merchant price). Press it to unlock a red **✋ ↓** button if you still want to undercut. *Undercut all* never touches these rows.

## 0.56.0
One Training section, two happy jumps to pick from, a calculator that counts your tonics, and a clearer Market prices page.
- **Plan: everything about training in one place.** In the Items hub, "Training with the energy you have now", the Happy jump and the shopping for them are now one Training section. Shopping & crafting below only lists your tracked recipes.
- **Both happy jumps can be tracked.** Best value (most training per gold) and Biggest (most training one booster cooldown holds) each have a Track this kit button. The kit on your tracking list becomes your plan: the steps, the shopping list and "ready" follow it.
- **Fix: the kit counted sweets you already own as bought.** With 1 Honey Cake in your bag, a kit with 4 cakes said to buy all 4. It now uses yours first, in the happy jump and in today's training.
- **Clearer numbers.** "+99 extra sessions" really meant 99 sessions' worth at ×1 focus, so it now says *sessions at ×1* and how much more that is than a normal day. Big gold reads "21.8k g", not "21.8kg".
- **Tolerance fades.** The happy jump guide now counts the 10% a day that tolerance fades by itself: it says how many days in a row you can do the jump, or that it never reaches the limit.
- **Stamina Tonic and Honey Cake before the shops are read.** The planner and calculator knew only the crafted boosters until you opened the shops, so the first happy jump could pick Heartwood Tonics.
- **Training calculator: tonics count.** "Energy to train" is now your *Natural max energy*. Pick tonics and sweets together; the energy you train is your max plus the tonics (up to 1,000). The verdict compares what the sweets cost per extra session with what more energy would cost, counting how focus drains over a long Train max.
- **Sync fight log in the hub sidebar** for a quick update. Over the game the sidebar no longer repeats the Settings button from the top bar.
- **Don't miss is only for what you can miss.** Deadlines (day reset, upkeep, events) and lost deeds stay there. Progress with no hurry, like a new ground for Wanderer, moved to *Tips for open deeds* at the bottom of the Deeds tab.

**Market prices (Library)**
- **Grouped and foldable.** Items are grouped into Materials, Food & potions, Gear & tools, Boss trophies and Other. Click a group's heading to fold it; NullTools remembers which ones you folded.
- **Market trends up front.** Each item shows how many sold in the last 7 and 30 days, the price trend with a small chart, the fair price, how many are for sale and from what price, and what you'd get per item after tax.
- **Click an item for the details:** a 30-day chart of price and units sold per day, shop value and what a merchant pays, the buy order, the cheapest offer and why the price check says what it says.
- **Real buttons instead of small links.** *Show:* My items, All items or Unknown use. *Sort:* Most gold for me, Most sold, Dropping, Rising or A–Z.
- **New: Unknown use.** Lists every item NullTools knows no use for yet (the "No known use" items in Sell or keep), with what the market says about them and a Copy list button, so they are easy to follow up when the game reveals what they are for.
- **Scan market & inventory is on the Market prices page**, next to what it updates.
- The long explanation moved into *How prices are checked* at the bottom.

## 0.55.0
The same advice wherever you look.
- **Same "Next up" in the popup, the Items hub and the in-game window.** Each one used to gather what it knows about you in its own way, so they could suggest different things. They now all start from the same picture of you, so for the same data they show the same Next up, sell advice, deals and travel times.
- **Your horse, Wayfarer Boon and where you are now count everywhere.** Travel times in the popup and the hub used to be on foot. They now use your horse and Wayfarer rank like the in-game window, and say *you're here* when you're already at a hunting ground.
- **Gold-based advice no longer goes missing.** When your gold wasn't in the last inventory read, only the hub fell back to the gold from your last page. Every view does that now.
- **Fix: the background suggested selling or flipping items you keep.** Items in the Train Planner Bank or marked ✋ Keep all could still come up as sell suggestions or as deals to buy and resell. They are never suggested for sale or flipping now. A cheap offer on one of them is still shown as a deal to buy, without a resale profit.
- **Settings and boons apply right away.** Changing a setting, your Haggler or Wayfarer rank, the Bank, keep-all or your tracking list updates the in-game window's advice without a page reload. Changes to things advice doesn't use don't make it recalculate.
- **Recipes before you've opened the shops.** Until NullTools has read the shops, the popup and the in-game window use the recipes from the wiki, like the hub already did, so boosters and the happy jump are planned from the start.

## 0.54.0
- **Don't miss (new, in Goals › Deeds).** A short list at the top of the Deeds tab shows deed progress you would lose or easily miss, most urgent first. Press ✕ to hide one.
  - **Weekly mission goal:** how many hand-ins are left today and the hours until the game day ends.
  - **Archie and Daisy:** pets left today.
  - **Upkeep:** a warning when your bank and gold won't cover your home's next upkeep, since a missed payment restarts the 14 days for the home deeds.
  - **Guarded, Voice of the Realm, Ever Watchful:** a warning if one is lost, because its 5 Boons go with it.
  - **The Stolen Presents:** how long the event has left.
  - **Wanderer, Every Crown, Well Supplied:** grounds, bosses and supply kinds you haven't done yet. A Player API key makes this more exact.
- **Hints on the game's pages.** A dot on the Hunting Grounds map marks grounds that are new for Wanderer. On the Marketplace, the sell form tells you when a sale won't count for Stallkeeper (sales must be worth 1,000g in all) and when an item is a new kind for Jack of All Wares. A buy under 1,000g warns that it won't count for Bargain Hunter.
- **Fix: weekly mission goal.** NullTools said 4 hand-ins make a day count. Since 14 Dec you need all of the day's missions, and it now says so.

## 0.53.1
Fixes for prices that went missing or stayed when they shouldn't.
- **Fix: prices you just saw on the Marketplace could be lost.** When a background price check finished at the same time as you opened a Marketplace page, one of them could overwrite the other, so NullTools showed an older price or none at all. Every price NullTools learns, from your page or from the background, is now saved one after the other, so none is lost and deals are built on the latest prices.
- **Fix: items no longer for sale kept their old cheapest price.** Opening the Marketplace list with no filter now counts as a full check, like the background's: items not listed any more lose their cheapest offer, and NullTools doesn't fetch the list again right away. A category, search or type filter only updates the items it shows and leaves the rest alone.
- **An item page that can't be read is tried again an hour later**, instead of on every price check, so one broken page doesn't slow down the rest.
- Your own Marketplace visits still fill in prices when background price sync is off. The market value, merchant price and tax hints on the page update with what it shows a moment after it loads.

## 0.53.0
Fixes for wrong numbers.
- **Fix: Player API numbers in Log › Stats were added up when they shouldn't be.** *Level reached* showed 74 for a level 20 player, and *Strength › end of day* showed 34.9k for 8k strength, because NullTools added each day's value together. Levels and end-of-day stats now show the latest day. Gains, gold, XP and fights are still totals for the chosen days.
- **Fix: Next up's "Best gold" disagreed with the Hunting Grounds page.** Next up added the loot's sell value on top of the gold, so it picked Owlbear while the page's ★ best gold was Barkskin Troll. Both now use the same table and the same number (gold per courage). Loot is shown beside it (*+ ~500g loot per fight*). Gathering is still compared with hunting including loot.
- **Fix: travel times out on a hunting ground.** NullTools now also reads *Return to Nullvald · 6 min 48s* from the place you're at, so it learns your horse's speed without going back to the city first. Times show like the game (*6m 48s*). Next up says *you're here* instead of a travel time when you're already there.
- **Now refreshes sooner.** Next up is worked out again as soon as a fight, a map read, your gold, your skills or prices change, instead of waiting for its 15-second cache.

## 0.52.0
- **Fix: the ⋯ menu on Next up vanished.** It opened half hidden behind the card and disappeared within a second, because the window refreshes its timers every second. It now opens on top and stays until you pick something, click elsewhere or press Esc.
- **Travel times count your horse and Wayfarer Boon.** Open the Hunting Grounds once while you're in Nullvald: NullTools reads your real journey times from the map and shows those everywhere (Now › Travel, Next up, Goals). With a horse that makes Whispering Wildwood 6 min instead of 8. Until then it uses your Wayfarer rank from the Boons page.
- **Pet the cats reminder (new).** On the home page the napping cat (Archie or Daisy) gets a soft glow and a tag like *Pet Daisy · 3/14 today*. Only 14 pets a day count for each cat's deed (the wiki says 14), so the glow goes away after 14 and comes back the next game day (UTC). NullTools only counts your own pets – it never pets for you. Turn it off under **Settings › Features**.

## 0.51.0
- **Sell or keep: no more guessing on items with no known use.** If NullTools knows no recipe, meal, gear, tool or Guild mission that uses an item, it no longer says *Safe to sell*. The item goes in a new group, **No known use – your call**, with grade **?**. The game may give it a use later, so you decide. ✋ Keep all still works on them.
  - **Boss trophies** (Grimtusk's Tusk, Heart of Vulcanor and the rest) are still *Safe to sell*: they're made to be sold.
- **Copper Kettle meals count as a use.** Fish, game and the other meal materials (Pond Perch, Ice Char, Wild Garlic, Saffron…) are now kept for meals, with the meal named in the reason.
- **Player API for supporters (new).** Supporters can paste their Player API key in **Settings › Player API**. Log › Stats then shows the game's own numbers for the chosen days (experience, gold, hunting, training, gathering) under *From the game*.
  - **Your key stays safe.** It's kept only on this device, in the browser's extension storage (not synced), and shown as ••••••••1234. It's sent only to www.nullvald.com over HTTPS, in a header. It's never put in backups, CSV exports or layout codes, and game pages can't read it. **Remove key** deletes it from NullTools.
  - NullTools asks the game at most a few times a minute and remembers answers for 15 minutes (↻ Refresh asks again).
  - Not a supporter? Nothing changes; one line in Stats tells you about it, and **Hide** removes it.

## 0.50.0
- **One Settings, easy to find.** The ⚙ **Settings** button now sits at the bottom of the window's left menu, right above **Library** (in the bottom bar on phones). It opens the one settings page with everything in it: look, window, features, market numbers and backup. The Library's *Settings* opens the same page.
  - The window's size, height, text size, opacity, position and Alt+N are now on that page too, under **Window**, so nothing lives in two places any more. The ⚙ in the title bar is gone.
- **Now: the other suggestions open up.** The one-line suggestions under *Next up* (like *Best gathering*) now open when you press them, just like Next up: why it's suggested and a **Go to …** button. Press again to close.
- **Now: shortcuts moved down.** *Most used* and *Travel* now come after missions, pack and training, so what to do next stays at the top. You can still move them in ✎ Customise › Now.

## 0.49.0
Bug fixes after the game's December updates.
- **Fix: the window could run off the bottom of the screen.** With a set height (Tall, or after dragging the corner), a bigger text size or a smaller browser window, the bottom of the window and its resize corner ended up below the screen, so you couldn't reach Start jump. The window now always shrinks to fit under its top edge.
- **Starter, Mid and Late kits are now really different, and fitted to you.**
  - **Starter:** from what you have. Boosters already in your bag are used first (they cost you nothing now), the rest only from shop gold and within the gold you carry.
  - **Mid:** the most extra training per gold. If that's the same as Starter, Mid steps up to the best-value kit that trains at least a quarter more.
  - **Late:** the biggest jump one booster cooldown holds.
  - Boosters you own are never put on the shopping list in any kit. Each button now shows the gold still to spend (for example *buy 4,800g*).
- **Fix: gathering was valued far too low.** A gather gives 1–3 of the main material (2 on average) and a 25% chance of a bonus material (+0.5% per Luck rank), as the wiki says. NullTools counted only one main material and no bonus, so *Best gathering* and the gathering table looked much worse next to hunting than they are.
- **Fix: big gold amounts in the fight log turned into "loot".** Since 13 Dec the game writes amounts of 10,000 and up as *11.7k g*. Those showed up as items in Log › Loot collected and were missing from your gold. Fights you already have are repaired by themselves.
- **Fix: item values on the Marketplace and in Library › Items could be far too high.** Since 9 Dec the Marketplace shows *Merchants pay* instead of the shop value, so NullTools lost the shop value of every item. Without it the merchant price and the limits that keep thin market prices honest stopped working. It reads *Merchants pay* now; values correct themselves the next time the Marketplace is read (within 30 minutes, or open it once).
- Monster gold ranges and gold on hand also read the new *12.5k g* style.

## 0.48.0
- **Quick undercut on My market.** On Marketplace › My market, every listing where *Someone else asks* less now gets a small **↓ 2,944g** button. Press it and NullTools fills in a price 1g under theirs.
  - **↓ Undercut all** next to *Save all changes* does it for every listing at once.
  - **Nothing is saved for you.** NullTools only fills in the price field. You check it and press the game's own **Save all changes**. **↺ Undo** puts your old price back.
  - **Never below what merchants pay.** If 1g under would pay less than a shop after tax, you get ✋ *merchants pay more* instead of a button.
  - **⚠ on the button** means the other offer is far under what the item really sells for (someone may be dumping). *Undercut all* skips those, so you decide yourself.
- Change how much to undercut by (default 1g), or turn it off, under **All settings › Market values**.

## 0.47.0
- **Compare another adventurer with you.** Open someone's profile and every stat gets a small number under it: green **+N** when you have more, red **−N** when you have less, and a grey **=** when you're level.
  - Works for Duels won, Attacks fought off, Monsters slain, Bosses slain, Missions done, Days in Nullvald, Level, the five gathering skills, each Deeds category and the deed ranks done.
  - **Martial school:** compared in ranks (Novice to Master) only when you're both in the same school. Otherwise it shows your own school and rank.
  - **Adventurers' Guild:** compared in ranks from F to S.
  - Guild, home and pledges aren't compared, since there's no "more" or "less" there.
- Your own numbers come from your own profile. NullTools reads it quietly when you look at someone else (at most every 10 minutes), and remembers it when you open it yourself. Nothing shows on your own profile.
- Hover a number to see your own value. Turn it off under **All settings › Features › Compare profiles with yours**.

## 0.46.1
- **Fix: the Mid button looked like it did nothing.** When the best-value kit for you is the same as the Starter kit, pressing Mid loaded it, but Starter stayed highlighted. Now the button you press stays highlighted, Mid shows *same as Starter* underneath, and a short note says why.

## 0.46.0
- **A cleaner Train Planner, in three steps.**
  1. **Pick a kit:** one switch with Starter, Mid, Late and Custom, and your saved kits under it. Picking a kit fills your next jump right away.
  2. **Your kit:** one list to edit with − and +. Going down to 0 removes an item, and **＋ Add a booster** adds one. There's no separate "Your own kit" builder and no "Use as my next jump" step any more.
  3. **What you get:** your energy, courage and focus after the kit, the total sessions (and how much more than a normal day), plus one status line: ready, when to start, what to buy (with ⭐ Track), or that the kit is too big.
- **▶ Start jump** is now a big button at the bottom, with **💾 Save kit** next to it.
- **The order is automatic:** tonics, then sweets, then Train max, then the Elixir and Train max again. The ↑↓ buttons are gone.
- **Less text on screen:** today's bars are a row of small chips, the explanations are behind ⓘ, and Later / For sale stay at the bottom.

## 0.45.0
- **Kit presets in the Train Planner.** Three ready-made happy jump kits, picked for training gain from the boosters the shops sell you:
  - **Starter kit:** shop gold only, nothing to farm. The most extra training per gold.
  - **Mid kit:** any booster you can make, with materials counted at what they'd sell for. The most extra training per gold.
  - **Late game kit:** the biggest jump one booster cooldown holds, whatever it costs.
- Each preset shows your energy and focus after the kit, the sessions and how much more training it gives than a normal day, the gold still to spend and any materials you're missing. They're worked out again from your own bars, programme, boons and what you own, so they grow with you. If two presets come out the same, you see one.
- **Use** makes a preset your next jump. **Edit** opens it in ✎ Build my own kit so you can change it first. Your Dawnbreak Elixir is added when you have one.

## 0.44.0
- **Bank is now the Train Planner (Items › Train Planner).** The view is about training first: your happy jump, what it gives you and when to start. "Later" and "For sale" are still there, as small buttons at the bottom.
- **See your bars after the kit.** Under your next jump, and while you press + and − in **✎ Build my own kit**, NullTools shows the energy, courage and focus you'll have once every item is used. It follows the game's rules: energy stops at 1,000, courage at twice your max, and focus has no cap but the extra fades at the next quarter hour. Switch between **Bars now** and **Full bars** to see either.
- **What the kit gives in training.** How many sessions one Train max gives and at what focus bonus, a second round after the Dawnbreak Elixir if the kit has one, and the total compared with a normal day (or in stats, if you've set up the training calculator).
- **When to start.** A line says *Ready now*, or the best start time and what you're waiting for: a full energy bar, full focus or room in the booster cooldown. It also says if the kit is too big for one booster cooldown, which items you still need to get, and how much tolerance it adds.
- **Today's bars at the top:** energy (and when it's full), focus and its bonus, how many sessions you can train right now, and how long until your booster cooldown is clear.

## 0.43.1
- **Safety fixes from GitHub's code scanning.** Text read from game pages is now unescaped exactly once, so something like `&amp;lt;` can no longer turn into a real `<`. Suggestion titles you ignore in Goals (and the folded sections in the popup) are turned into plain text with the browser's own parser instead of a quick find-and-replace. Nothing you see should change, except the "Ignored: …" note no longer shows stray formatting.
- The automatic test run on GitHub now only gets read access to the code.

## 0.43.0
- **✋ Keep all: tell NullTools not to sell an item.** Some cheap early items cost courage to farm again, so you may want to hold on to them. In the Library, open an item and press **✋ Keep all, don't sell**; in the window, Items › Sell or keep has a **✋ Keep all** button on every line it would sell (with Undo). The item then shows *✋ Keep all* and drops out of every sell suggestion: Safe to sell, Worth listing, the tags on your Inventory page and "Sell N spare items" in Now and Plan.
- **Change your mind any time.** Press **Follow NullTools advice** on the item, or find all of them under Goals › My goals › *Items I keep all of*.

## 0.42.0
- **A tidier Items page in the Library.** One line per item: picture, name, stage, how many you have, the advice (Keep / List N / Merchant / Use) and what it's worth. Press a line to open its details on the right (a sheet from the bottom on phones): why that advice, what it makes, prices and the actions. Filters are small buttons at the top (Owned, Tier, Stage, Tracked), and each tier can be folded away.
- **See what a setting does before you pick it.** Settings in the window now has a preview next to it (a foldable strip on phones): point at a setting and the part it changes lights up in a small copy of the window. The All settings page has the same preview on the right, and pointing at a feature shows a sample of what it adds in the game.
- **Customise does much more.** ✎ Customise now has four tabs:
  - **Layout:** start from Everything, Minimal, Hunter or Trader (with Undo), rename sections and views, pick a section icon, move a view to another section, and choose which view the window opens on.
  - **Now:** per card options. Next up shows 1, 3 or 5 suggestions with or without the why line; pick which shortcuts are always shown and how many; chips on one line; training as a line or a card.
  - **Window:** side rail with icons and names, icons only or names only; badges as numbers, dots or off; item tags on game pages and in NullTools, only in NullTools, or off.
  - **Share:** the layout code, as before. Using someone's code now keeps your own main goal.

## 0.41.0
- **One main goal instead of a priority list.** Goals › My goals now asks what you're working toward: **Reach the next hunting ground**, **Reach a level** (pick the level) or **Save gold for something** (an amount and what it's for). NullTools spells out the plan: XP or gold still to go, the best monster for it, and about how many days it takes. Now and Plan put what serves your goal first.
- **Where gold buys the most training.** Goals › My goals compares a happy jump every day, the next Training Hall programme and the next two homes: how much more training a day each one gives, what it costs (homes: price minus the 75% you get back for your current home, plus daily upkeep) and the gold per extra session over 30 days. The best value is marked, and **Save for it** makes it your goal.
- **Track a home from the Lodgings page.** Every home for sale gets a **🎯 Track as goal** tick box. NullTools also remembers your current home and max focus from that page, so home upgrades count in the training maths.
- **The last Guild mission comes first.** When only one mission of the day is left (for example 7/8 handed in and 4 more Rabbit Pelt to go), Next up says **Finish the last Guild mission**, with what is still needed and where, ahead of everything else. All 8 handed in gives the Dawnbreak Elixir.

## 0.40.1
- **Hunting suggestions say where to go.** "Best gold: Old Mill Spider" (and Best XP, Spend courage, Farm X) now shows the hunting ground with its walk time, e.g. *📍 Nullvald Outskirts · no travel time*, and the button says **Go to Nullvald Outskirts**. It opens Hunting Grounds with that place marked on the map and in the list; when you're already there, the monster's own card is marked instead. Works in the window, the popup and the Library.

## 0.40.0
- **Know where you are.** The Bag now says it loudly: a red banner when you're outside Nullvald ("only your travel pack is with you", and storage is greyed out), and an amber one in the city when your travel pack is empty.
- **Saved loadouts you can find and use.** Name a loadout when you save it (for example *Foraging* or *Fighting*). All of them are listed under **Loadouts** at the top of the Bag: **Load** fills in the amounts, **🎒 Pack it** packs everything in one press, × deletes it. Tools and weapons can be part of a loadout too: tick **take** next to them. Your old loadout becomes "My loadout".
- **Fold the Bag.** Press a heading (Loadouts, Consumables, Tools, Weapons & armour) to fold it away; NullTools remembers. Each item is one line where it fits, and the long explanation moved behind ⓘ.
- **Happy jump marks look different from travel pins.** Boosters in your jump plan now show a purple **🍯 In jump ×11** button (dashed **🍯 Jump** when they're not). The game's own pin on packed items is now called **📍 Keep packed**.
- **Build your own happy jump kit.** Items › Bank → Next jump → **✎ Build my own kit**: every booster the shops sell (yours first) with + and −, and how much of the booster cooldown it fills. **Use as my next jump**, or **Save kit** with a name; saved kits sit in the tray, one press to use.
- **A better item picker.** "Add an item you own" opens a list with item pictures, how many you have, and the same groups as the game's Inventory (Consumables, Materials, Loot, Tools, Weapons, Armour). Type to filter.

## 0.39.0
- **No more "move on" too early.** NullTools only says *Move on to the next hunting ground* when you win 80% or more against every monster of your current ground that it has numbers for. Otherwise it shows **Coming up** and names what still stands in the way (for example "Bandit Captain ~69% win, Goblin Raid Leader ~7% win: train until you win 80%+"). When it hasn't seen enough of the monsters yet, it says so instead of guessing.
- **Shortcuts on Now.** The four big energy / courage / health / focus tiles are gone by default (the game's top bar already shows them). In their place: your **most used** pages (counted as you play) and **Travel** buttons for the hunting grounds you're strong enough for, with the walk time. A Travel button opens the Hunting Grounds page with that place marked; you still press the game's own Travel. Want the tiles back? ✎ Customise → Cards on Now.
- **Library button in the window.** It now sits at the bottom of the side rail (the bottom bar on phones), so it's always one press away.
- **Customise no longer blocks the tabs.** Pressing a section or a tab while ✎ Customise is on now ends Customise and opens that view.
- **Market settings in one click.** Settings → Market values has four styles: **Balanced**, **Quick sales**, **Patient** and **Bargain hunter**. The numbers behind them moved under **Advanced**; if you changed them yourself, they stay as they are and show as "your own numbers".
- The "Keep healing-recipe materials for this many crafts" setting is gone. NullTools keeps enough for 5 crafts; put a draught on your tracking list if you want more.

## 0.38.0
- **New Items › Bank.** Set items aside in three drawers: **Next jump** (pinned for your next happy jump, in the order you'll use them), **Later** (things you plan to use, with a note why) and **For sale** (NullTools says merchant or Marketplace for each). Add anything you own from the box at the bottom.
- **Pin your next happy jump.** Press **📍 Pin** on a tonic, sweet or Dawnbreak Elixir in the Bag, or **Pin this kit** to take the planner's kit. The tray shows each item (dashed when you still need some), how much of the booster cooldown it fills, and ↑ ↓ to change the order. One press puts anything missing on your tracking list.
- **Happy jump helper.** Press **Start** and a small window opens beside NullTools: one step at a time, with a big **Use 6× Candied Figs** button, a ring that empties toward the next quarter hour (red in the last 2 minutes), your energy and focus, and what's next. Train max and the Elixir's second round are steps of their own. Fold it to a small bar while you train; it follows you to other pages. On phones it fills the bottom sheet and folds to a bar at the bottom. Every Use is your own press – NullTools never uses items by itself.
- Items in Next jump and Later are kept for you: sell advice (window, Library and popup) and quick focus jumps leave them alone.

## 0.37.0
- **The Items hub is now the Library.** Look-up views come first (Items, Recipes, Tools, Market prices), then the wider versions of window views (Plan, Training calc, Hunting stats, Tracked). Buttons that said "Items hub" now say "Library".
- **The popup is a launcher.** It shows Next up, what needs you (missions, pack, boosters, a fight in progress) and quick links, with **Library** and **Open NullTools** at the bottom. The full dashboard lives in the in-game window's Now section, so the two no longer show the same things twice.
- **Share your setup.** ✎ Customise → Share: **Copy my code** gives one line of text with your layout and your goals (priorities, what you don't do, ignored suggestions). Paste a guildmate's code and press **Use code** to try their setup, with Undo.

## 0.36.0
- **Your goals steer the plan.** New **Goals → My goals**: put Training, Hunting & travel, Gathering, Gold & selling, Crafting & gear, XP & level and Deeds & missions in your own order, and suggestions for your top priorities come first. The default follows a normal day: spend energy, spend courage, then deal with what you got. Press **Change order** to move them; the ↑ ↓ buttons hide again with Done.
- **I don't do.** Tick Hunting, Gathering, Crafting & forging, Happy jumps or Banking and NullTools stops suggesting them. "Spend courage" then only points where you actually go.
- **Ignore a suggestion.** Every suggestion on Now and in Plan has a **⋯** button: **Ignore this suggestion** hides it (with Undo), **Change my goals** opens My goals. Ignored suggestions are listed in My goals with **Turn on** to bring them back, any time.
- The popup and the full planner follow the same goals.
- **Reset my goals** puts everything back to the default, with Undo.

## 0.35.0
- **Four sections, one per question.** The window is now **Now** (what should I do now?), **Goals** (Plan, Tracked, Missions, Deeds: what you're working toward), **Items** (Bag, Sell or keep, Market: what to do with your stuff) and **Log** (Fights, Stats). Market now lives under Items, and Tracked moved to Goals. "Today" is now called "Plan".
- **✎ Customise.** Press ✎ in the title bar to arrange the window your way: move sections and the cards on Now up or down, and hide any section, view or card. The buttons only show while ✎ is on; press Done to put them away. Now always stays.
- Hidden cards are never lost: Now shows "1 hidden · Show" at the bottom, which opens Customise.
- **Keep/sell tags on or off.** Customise → Show turns off the Merchant, List and Keep advice on your Inventory page and in Sell or keep, if you'd rather decide yourself. Prices and the S–C grade stay.
- **Reset layout** puts everything back to the default, with Undo.
- Settings → Sections is gone; ✎ Customise does the same and more.

## 0.34.2
- **Happy jump: the Dawnbreak Elixir counts now.** The Elixir refills your energy but keeps focus above your maximum. So if you have one, drink it right after Train max, before the quarter hour, and Train max again at jump focus. The Plan now counts that second round when it picks the kit. That favours more sweets and fewer tonics (for example 9 tonics + 13 sweets instead of 11 + 4).
- **Clear steps.** The kit now shows a numbered list with the exact amount of each item, then Train max, then the Elixir. A warning says that tonics and sweets share one booster cooldown, and that **Max** fills the whole cooldown with one item.
- **49 boosters, not 48.** From an empty cooldown the game lets you use 49 half-hour sweets (it allows one more at exactly 24 h). The planner now plans with 49.

## 0.34.1
Market advice you can trust, and fewer missed deals.
- **Big stacks are no longer cut at 20.** "List 20" came from a wrong limit: you get 20 listings, but one listing holds any amount. NullTools now lists as many as really sell within your time window (14 days by default) and only sends the rest to merchants. Example: 300 of an item that sells about 50 a day was "List 20, 280 to merchants"; now it is "List 300, about 6 days".
- **Rare items are valued fairly.** A boss trophy or rare drop that sells only a few a week used to go to merchants as a "slow seller". When it has at least 3 real sales on 2+ days in the last 30 days at a steady price, and pays at least twice what merchants do, NullTools now suggests listing it, priced at the low end of those sales. Starter loot that barely sells still goes to merchants.
- **Deals are checked against the real price.** The Marketplace list used the game's 7-day average, which one gold-moving trade (like 10,600g) can blow up, so it could call an overpriced offer a "70% off" deal. Deals now use the same fair price (the middle of real sales) everywhere, and a falling price is judged on its recent sales.
- **New kinds of deals in Market → Your items:** offers cheaper than what merchants pay (certain profit, shown first) and rare items offered below every real sale of the last 30 days.
- **NullTools looks for deals on items you don't own.** After each Marketplace read (every 30 min) it checks a few item pages: new cheaper offers first, then items it hasn't seen. Change how many, or turn it off, in Settings → Market values.
- Merchant prices are rounded down, like the game does (20% of 13g is 2g, not 3g).
- Market tax uses your Haggler rank from the Boons page when the setting was left at 0.

## 0.34.0
- **One window, five sections.** The in-game window's eight icon tabs are now five named sections in the side rail: **Now** (the dashboard), **Plan** (Today, Missions, Deeds), **Items** (Bag, Keep or sell, Tracked), **Market** and **Log** (Fights, Stats). Pick a view with the tabs at the top; each section remembers the view you used last. Badges add up per section (Plan shows things to do now plus missions ready).
- **Settings inside the window.** The ⋯ menu is gone: the ⚙ button in the title bar opens Settings right in the window, with Look, Window and Sections. Press ⚙ again to go back. "All settings…" still opens the full settings page for market numbers, features and backup.
- **Choose what you see.** Settings → Sections lets you hide any view; a section with nothing left leaves the rail.
- **New: Market → Your items.** Your realistic value, what is worth listing (with how many, how long it should take and the gain over merchants), buy orders that pay more than merchants, and offers well under what an item really sells for. Like everywhere else, only items with real sales are suggested; slow sellers go to merchants.
- **New: Log → Stats.** A short version of the hub's hunting stats: fights and win rate, gold, XP and loot per hour, gold per day for the last week and your best monsters. "Full stats" opens the hub's view.
- Phones: the five sections sit in a bar along the bottom of the sheet, in thumb reach.
- The window is a little wider by default (400px) to fit the named rail. Sizes are now S 340, M 400, L 460, XL 540.

## 0.33.1
- Firefox / Android: the Items hub, full planner and Settings panel opened unstyled at the bottom of the page. Nullvald's security policy blocks inline styles in Firefox, so the panel now loads its styles the same way the in-game window does.

## 0.33.0
- **No more new windows.** The full planner, the Items hub and Settings now open over the game page, with "Items hub", "Settings" and "Back to the game" at the top (Esc or a click outside also closes it). From the popup they open over your Nullvald tab when it is in front. Works in the installed Nullvald app window too, which can't open tabs. On a phone it fills the screen with a one-line bar and finger-sized buttons.
- Items hub on phones: the planner, gathering and stats grids no longer push the page sideways on narrow screens.
- **The game's own icons.** New default icon set "Nullvald (game art)": energy, courage, health, focus, gold, hunt, gather, train, market, missions, inventory, loot, boss, potion, XP and materials use Nullvald's pixel icons, loaded from nullvald.com. Everything else keeps the iOS outline icons. Switch back any time in Look settings.
- **Next up stands out.** The next-up card gets a thin ember-to-gold line along its top, like the fire in Nullvald's logo, and its button is the game's gold button.
- **The default theme is now Nullvald itself.** "Brass" is renamed "Nullvald" and uses the game's own colours from nullvald.com: its near-black ground, panels, borders, text, gold headings, gold buttons and its success and danger colours. NullTools now looks like part of the game.
- Button borders in the Nullvald theme are stronger (3.5:1 instead of about 2:1), so buttons stay visible on the dark panels.
- The popup, Items hub and settings load Cinzel and Inter from Google Fonts, the same link the game uses; before, headings fell back to Georgia on most computers.
- Parchment: the success green is darker (#356b1c) so it is readable on the light page (5.4:1, was 4.1:1).
- Modern light: the accent is a deeper indigo (#4338ca) so white text on it is readable.
- Matches the NullTools design system (tokens, components and the "borrow from Nullvald first" rule).

## 0.32.1
- Under the hood: the in-game script is split into one file per window tab (`content/tabs/`), one per game page it adds to (`content/pages/`), the window itself and the start-up, instead of one 150 KB file. Nothing changes on screen.
- Removed leftover code from the old boss and medical tools (unused constants, the sidebar boss reader and their icons).
- README: the themes badge now says 8.

## 0.32.0
- **Hunting stats** in the Items hub (new 📊 view): gold, XP and loot value per hour of hunting, gold/XP/fights per day as bar charts (with a table view), a per-monster table (win rate, gold, loot and XP per fight and per hour, gold per courage) where each row opens its drops and drop rates, and the most valuable loot collected. Ranges: 24 h, 7 days, 30 days, all time. All from the fight log NullTools already imports.
- Hunting time is an estimate: each fight counts as the gap since the previous one, a pause over 20 minutes starts a new session. Loot is valued at what it would sell for now.

## 0.31.1
- Easier to reach the Items hub, especially on phones: new "Open the NullTools hub" button in the window's ⋯ menu, and an "Items hub" button in the popup footer.
- New high-resolution icon.

## 0.31.0
- **Android / Firefox support.** New `tools/build_firefox.py` builds a Firefox package from the same code (Firefox runs the background as an event page and needs an add-on id). Toolbar badge, window focus and the dev auto-reload are skipped where the browser doesn't offer them, so nothing breaks on Android.
- **Phone layout.** On a touch screen or narrow window the floating window becomes a bottom sheet with finger-sized buttons, starts closed on first run (just the round button), folds with a tap on the title bar, and drops the drag/resize/dock options. The popup, hub and settings pages now have a viewport tag and fit a phone screen: the hub's sidebar becomes a scrolling strip, cards go single-column.
- The extension description no longer mentions the removed boss and medical tools.

## 0.30.0
- Sell advice rebuilt around how fast an item really sells. A cheapest ask is no longer a price on its own: NullTools now needs real trades behind it and looks at units sold per day over the last week. Starter-monster loot that only sells a few per week (or has a single hopeful listing) goes to **merchants**, with the reason shown ("only 3 sold in 7 days – too slow to list").
- New "→ List N on Marketplace · ~Nd" suggestion for what does sell: it only recommends as many as should clear within your chosen window (Settings → "Only suggest listing what should sell within this many days", default 14), sells the rest to merchants, and uses buy orders first when they pay more.
- False listings are flagged: "⚠ ask not backed by sales" on the market list, "⚠ Possible false listings" and per-offer "⚠ 3.2× – not real" tags on item pages. Slow sellers and heavy oversupply ("40 listed · 6/wk") are marked too.
- Inventory totals, the popup, the hub's tier list and the Items tab now show a realistic value (merchants for slow items, Marketplace only for proven sellers) next to the all-merchants total. The planners (hunting, crafting, happy jump) value loot the same way.

## 0.29.0
- Happy jump now plans for the Dawnbreak Elixir (the Guild's reward for finishing a day of missions). It fills energy and focus to max but never above, so the planner shows it as a free second training round after Train max (sessions and stats), the "Happy jump ready" tip reminds you to drink it afterwards, and the how-it-works guide has the extra step. The kit choice itself is unchanged.

## 0.28.1
- Tracking list now notices when you've got everything: the Shops "Tracking list" tab counts and shows only what's still to get (obtained items appear as green "Obtained" chips below), badges and buttons switch to "✓ Obtained", and it all updates the moment your inventory changes.
- Obtained items no longer ask for materials: farm lists, material reserves, craft targets and "materials ready" planner tips only count what you still need. Quantity boxes in the Tracking list tab pre-fill with the amount still missing.

## 0.28.0
- Item tooltips: hover (or tab to) an item on your Inventory page, in the window's Items, Inventory and Tracker tabs, or on a Materials card in the hub to see what it's used for, its S–C grade and why it got that grade, where it drops or is gathered, how many you should keep, and what consumables do.

## 0.27.0
- Removed the Bosses and Medical tabs, their overview/popup chips, the Medical cooldown box and the boss-awake planner tips.
- Removed the boss tracker and medical planner toggles from Settings; old boss data is cleared on update.

## 0.26.0 – No more alerts
- **Desktop alerts and notifications are gone:** bars almost full, custom thresholds, bosses awake, missions ready or about to expire, bonus focus fading, cooldowns cleared, the update notice and the test alert. The game already tells you when a bar is full.
- Removed with them: the 🔔 button in the popup, the bells on the bar tiles, the whole Alerts section in Settings, and the extension's "notifications" permission.
- The boss list still remembers when each boss was first seen. Leftover alert data from older versions is cleared on update.

## 0.25.0 – More ways to make it yours
- **Four new themes:** Modern dark (neutral graphite with an indigo accent), Modern light (clean white), Forest and Crimson. That makes eight, and every text colour in them meets 4.5:1 contrast.
- **Accent colour:** keep the theme's own, or lay Gold, Amber, Rose, Violet, Blue, Teal or Green over any theme. Light themes automatically get a darker shade so text stays readable.
- **Icon styles that really differ:** iOS outline, iOS filled, and three full-colour Icons8 sets: **Colour** (flat), **Glossy** (Fluency) and **Pixel** (Arcade, pixel art). Fluent and Material are gone, since they looked the same as iOS outline. In colour sets, window controls (close, minimise, menu, info) stay plain.
- **Fonts:** headings in Cinzel, Serif, Inter or System; body text in Inter, System, Wide & readable (Verdana), Serif or Mono. Each button shows its own typeface. The font fallbacks now go to a real sans-serif, so "System" no longer turns monospace on some Linux setups.
- The same choices are in Settings, and all of them sync across the window, popup and Items hub.

## 0.24.0 – Readability pass
Changes from the design review:
- **Type scale:** the window uses four sizes (11 / 12.5 / 14 / 18px, plus big numbers) instead of 17, and nothing is smaller than 11px except the count badges. Most supporting text went up a step.
- **Headings:** section headings are plain Inter semibold with a coloured category bar, instead of small-caps Cinzel in category colours. Small labels are sentence case instead of all caps.
- **Contrast:** the dim text colour is lighter (5.1:1 in Brass and Midnight, up from 4.36:1).
- **One-line reasons:** planner rows show one short line, number first ("6.3g per courage · 90% win"). The full reason is in the hover text. The Next-up card still shows it all.
- **Planner:**
  - Training and Happy jump are one **Training** section. Today's advice comes first, then the planned jump, which folds to one line once its kit is on your tracking list.
  - Gathering and Upgrades & gold start folded, showing a one-line summary.
- **Plain units:** "sessions' worth" is now "extra sessions", and "g per session's worth" is now "g per extra session".
- **Side rail:** hovering or tabbing to an icon shows the tab's name beside it.
- **Settings menu:** split into Look and Window & tabs, with larger buttons (28px).
- **Inventory:** the pack amount is a labelled "to pack [n] Pack" control, and long names no longer squeeze the buttons.
- **Tracker:** Clear shows "Cleared N items · Undo" for 10 seconds.
- **Shopping & crafting:** status is one pill style: Buy, Ready or %.
- **Item pictures** that fail to load show a neutral icon. In Parchment, selected options get a stronger outline.

## 0.23.2
- Fix: the planner suggested eating sweets you'd bought for your happy jump ("Focus jump: 6× Honey Cake"). It now works like this:
  - Sweets on your tracking list are reserved and never offered for a quick jump.
  - Sweets you own are no longer treated as free. They count at what they'd cost to replace, so a small jump has to pay off like a bought one.
  - A quick "focus jump now" is only suggested when your energy bar is full.

## 0.23.1
- Tracker: once your inventory holds the tracked amount, an item moves to **Obtained (done)** ("✓ 12 / 12 in your inventory"). It no longer counts towards "Still to buy" or "Materials to get". Remove items one by one with ×, or all at once with **Clear**.

## 0.23.0 – Exact kits at every level
- **Boons are read** from your Boons page (every 6 hours, or when you open it):
  - **Iron stomach** makes each booster add less cooldown, so more items fit: 48 slots at rank 0, 53 at rank 3, 69 at rank 10. The happy jump, today's sweets and the "ready" check all use it.
  - **Discipline** (+0.5% gains per rank) counts in the stats shown, and the training calculator starts from your rank.
- **Mixed tonics:** a kit can combine different tonics, e.g. 12× Heartwood + 1× Hydrablood to land exactly on the 1,000-energy cap, and still gets the cheapest mix for the cooldown it has.
- **Tolerance:** each kit shows how much tolerance it adds (from the shop cards) and about how many jumps fit before the 5,760 limit.

## 0.22.2 – Ready for higher levels
- The focus multiplier no longer stops at 3,000. Past the wiki's last value it follows the same curve as the table (an estimate, marked as one in the guide). Players with big homes (up to 4,500 focus max) and late sweets like Festival Tickets get real suggestions.
- NullTools remembers every multiplier the Training Hall shows ("×1.31 Focus" at your current focus) and uses those real values next to the wiki table, so the curve gets more accurate the more you train.
- The happy jump and training searches go up to 5,000 focus over your max.

## 0.22.1
- Happy jump ⓘ now explains **why this kit**:
  - The price per focus point of every sweet, counting what its materials would sell for.
  - The chosen kit side by side with the alternatives: the same focus with each other sweet, spending the freed cooldown on more tonics, tonics only, and sweets only. Each shows focus, extra stats, gold, gold per stat and what any extra stats over the chosen kit cost each, compared with plain energy.

## 0.22.0
- **Shops: a "Tracking list" tab** next to Brannoc's Forge, The Iron Mantle, Willowmere Apothecary and The Honeycomb. It shows the real shop card of every tracked item in one place, with the quantity box set to your tracked amount, so you can buy straight from there. A purchase goes through that item's own shop.
- **"In tracking list" badge** on tracked items everywhere: shop cards, Inventory rows, Marketplace rows and item pages, and in the NullTools window (Inventory tab, Shopping & crafting).
- **Planner sections can be hidden:** the − button in each header folds a section down to a one-line summary, and Show opens it again. This is remembered. Happy jump folds itself after you press "Add kit to tracking list".

## 0.21.0 – Tracking list
- New **Tracker** tab in the in-game window: your tracking / shopping list.
  - For each item: how many you have, how many are still to get, and the price. You can change amounts with − / + or by typing, and remove items.
  - It shows the total gold still to buy against your gold on hand, every material needed with where to get it, and an "Add an item from the shops…" box.
  - It's the same list as Tracked in the Items hub.
- **"Add to tracking list"** button next to Buy on every shop item. It adds the amount in the shop's quantity box, shows "On tracking list ×N" once added, and a second click removes it.
- **"Add kit to tracking list"** button in the planner's Happy jump (window and hub). It puts the whole kit on your list, e.g. 9× Stamina Tonic + 12× Honey Cake.

## 0.20.1
- Planner: guide text now sits behind an ⓘ button in the header of Training, Happy jump and Best monsters. Hover, focus or click it to read; Esc or a click outside closes it. The button uses the Icons8 "info" icon in all four packs.
- Happy jump: a tidier kit card (kit, gain, energy and focus on separate lines), and the alternatives are a stacked list instead of a table that overflowed the narrow window.
- Training: a short verdict, a line for the next programme, and the per-target sweets as a list.

## 0.20.0 – Happy jump planner
- New **Happy jump** section in the planner (window and Items hub). It plans one full booster cooldown (48 half-hour slots) taken all at once: tonics for energy, then sweets for focus, then Train max before the quarter hour fades the focus. Taking them back to back means you never sit above max energy, so no regen is lost.
- It tries every tonic count with every sweet mix. It picks the jump that beats spending the same gold on plain energy by the most, and also shows "with your gold now" and "biggest jump".
- It shows the kit to buy, how far your gold on hand gets you, any materials you need, and the steps. When everything's in your inventory, your bars are full and the cooldown has room, it shows up under Do now as "Happy jump ready".
- It recalculates as your energy and focus max, programme, prices and the shops change, so it grows with you.
- Shopping & crafting lists what's still missing from the jump kit.
- A calibration you enter in the training calculator now feeds the planner, so it can show real stats.
- The Training section's per-target sweets table now folds away.

## 0.19.0 – Training calculator
- New **Training calc** view in the Items hub, to check a focus jump session by session:
  - Inputs: energy, starting focus, focus used per session (2/2.5/3), programme, Discipline Boon rank, and how many of each sweet you eat first.
  - Results: total and extra gain, the sweets' cost, gold per extra session's worth (compared with plain energy from tonics) and the booster cooldown used.
  - Also shows a chart of the focus multiplier per session, a session-by-session table and the formula.
  - **Calibrate** with one real session ("+3 at focus 88") to see stats instead of "sessions' worth". Each session is rounded up to a whole stat, as the game does.
  - "Use my numbers" fills in your current energy, focus and programme.
- The planner's Training section links to it.

## 0.18.1
- Training plan: the saved-energy jump now counts the regen you lose while sitting above max energy and waiting for booster room for the sweets (5 energy per 15 min). Torn's training guides warn about the same cost of stacking.

## 0.18.0 – Training plan and honest sell values
- **Training (focus jump):** a new planner section, like a happy jump in Torn. Using the wiki's focus multipliers (100 = ×1.35 up to 3,000 = ×2.72), it works out how many extra stats a pile of sweets buys for your energy right now, and with a saved-up bar plus a day of tonics.
  - It only recommends a jump when the extra stats cost less per session than plain energy from tonics. It picks the cheapest mix of sweets that fits your booster cooldown.
  - It reads your Training Hall (programme, next programme, stats) and suggests learning the next programme first, since that's a permanent boost.
- **Shopping & crafting** replaces "Craft next": it lists only what the training plan or your tracked recipes need, instead of picking a recipe per family.
- **Sell values** now count only what's certain: merchant price, buy orders, or a market price backed by enough real trades that isn't flagged as inflated. Asking prices on a young market no longer count. This changes "Sell spare items", loot value in the monster table and gathering value. The Materials tab shows the asking-price total separately.

## 0.17.0 – Planner overhaul
- The planner is now about what to do next: **Do now**, **Best monsters**, **Craft next**, **Gathering**, and **Upgrades & gold**.
- **Best monsters:** a table of the monsters you've seen, with gold and XP per courage (sortable) and win chance. It marks the best gold and best XP targets and shows how many kills your open guild missions still need.
- **Craft next:** for each consumable family (focus, energy, courage, health, Temple time) it picks the best-value recipe you can reach. It lists every missing material, where to get it (the monster that drops it, with your own drop rate, or the gathering spot) and a rough courage cost. Tracked recipes come first.
- Deeds and separate guild-mission entries are gone from the planner: they have their own tabs. Handing in missions still shows under Do now.
- The "best buy" suggestion is replaced by Craft next.

## 0.16.3
- New Icons setting with four Icons8 packs: iOS outline (default), iOS filled, Fluent and Material. Each choice shows a preview, and switching repaints every icon straight away. It's in the window's ⋯ menu and in Settings, and it applies to every page.
- Settings menu: selected options are easier to spot, "Done" is the main button, and the Alt+N line no longer looks like a heading.

## 0.16.2
- Planner suggestions get a colour per category: orange Now, red Hunt, green Gather, teal Mission, blue Upgrade, purple Deed, gold Gold. The colour shows on the icon chip, a category label and the hover.
- Titles are now neutral white with the description underneath, so they no longer blend in. Gold amounts in descriptions stand out.
- Deeds and tool prep show a progress bar with the percentage.
- Same styling in the window, the Next-up card, the popup and the hub planner, for all four themes.

## 0.16.1
- README: screenshots of the window, popup, Items hub and themes.
- Window: a smaller browser window no longer moves the saved window position.
- Items hub: section headings line up with their icons.

## 0.16.0 – credits & licence
- "Icons by Icons8" credit links in Settings → About & credits, the popup footer, the Items page sidebar and the in-game window's ⋯ menu.
- The interface icons now live only inside the code (`shared/icons.js`). No separate icon image files are shipped.
- Added "Credits & licence" to this README.

## 0.15.0 – Icons8 icons + design review fixes
- **Real icons instead of emoji.** One Icons8 set (iOS outline, `ios7`, locked in `icons8.json`) for the window's side rail and title-bar buttons, the popup's quick links and header buttons, the hub sidebar, the bar tiles, status chips and every planner suggestion. Icons are built into the extension (no network loading while you play) and take the theme's text colour, so they follow all four themes.
- **Readability:** the faintest text colours now meet the 4.5:1 contrast minimum in every theme (Brass dim 3.4 → 4.7, Parchment muted 4.1 → 5.3, Parchment dim 2.8 → 4.6, Midnight dim 3.3 → 4.7, Parchment warning 3.9 → 5.4).
- **Keyboard:** a visible gold focus ring on buttons, tabs and links in the window, popup and hub.
- Smaller fixes: the alert bell on bar tiles no longer takes the bar's colour, and the planner heading in the hub is aligned properly.

## 0.14.0 – one design everywhere
- **Shared look:** the themes (Brass, Midnight, Parchment, High contrast), heading and body fonts, density and corners now apply to every surface: the in-game window, the toolbar popup, the Items hub and the Settings page. Change them in any of these places (the ⋯ menu in the window, theme swatches in the hub sidebar, or Settings → Look) and the others follow straight away.
- **Popup:**
  - Same dashboard as the window: a Next-up card with a "Go to … →" button and two more suggestions.
  - Energy, Courage, Health and Focus as tiles in their own colours.
  - Status chips: missions, an awake boss, pack, medical and booster cooldowns, then a training line.
  - The detail sections below still fold.
- **Items hub:**
  - A labelled sidebar on the left: each view with its icon, name and a one-line description, and the Tracked count.
  - At the bottom of the sidebar: game links and quick theme swatches.
  - A big title for the current view.
- **Settings:** a new Look section.

## 0.13.0 – Superdesign redesign of the in-game window
Designed on the Superdesign canvas: the "glanceable dashboard" direction combined with the "power-user sidebar".
- **Side rail navigation:** all sections are icons in a slim column on the left, with badges and a gold marker on the active one. The section name is shown above the content.
- **New Overview:**
  - A "Next up" card with a "Go to … →" button.
  - Energy, Courage, Health and Focus as a 2×2 grid of tiles, each with a big number and a bar in its own colour. Full bars glow, and you can click a tile.
  - Status chips: missions ready, an awake boss, pack slots, medical and booster cooldowns.
  - Training summed up in one line.
- **Look settings** in the ⋯ menu:
  - Theme: Brass, Midnight, Parchment (light) or High contrast.
  - Heading font: Cinzel, Inter or System. Body font: Inter or System.
  - Density: Comfortable or Compact. Corners: Rounded or Sharp.
  - All of these sit next to the existing width, height, text size, opacity, docking, tabs and Alt+N options.

## 0.12.0 – design pass
- **In-game window:**
  - **Resize** it by dragging the ◢ corner. Size and position are remembered.
  - **⋯ view menu:** width (S, M, L, XL), height (Auto, Short, Tall), text size (A− to A++), opacity (65–100%, full when you hover), and position: floating or docked to the left or right edge at full height.
  - **Show or hide tabs** to suit you, and **Reset window**.
  - **Alt+N** shows or hides the window from any game page (not while you're typing). Double-click the title bar to minimise.
  - **When minimised**, the title bar shows ⚡ energy, 🔥 courage and ❤ health, with full bars highlighted. When open, it shows your level and gold.
  - **Tabs** have text labels (icons only on narrow windows) and **badges**: things to do now (Planner), missions ready, bosses awake, pack slots used.
  - **Overview** (formerly Meters) opens with a "Next up" card from the planner.
- **Popup:**
  - **Quick links:** Planner, Hunt, Gather, Train, Pack, Items.
  - "Next best" comes first, with the top suggestion highlighted.
  - Every section folds and remembers whether it's open.
- **Hub page** is now titled NullTools, with a one-line description of the current view.

## 0.11.0
- **In-game window, new 🧭 Planner tab:** the best next things to do (same engine as the Items page), with your best hunt and best gathering spot, and a button that opens the full planner.
- **In-game window, new 🎒 Inventory tab** (uses the Inventory page's own buttons, so the game applies all its rules):
  - **Travel pack:** slots used/total and what's packed, with Unpack, 📍 Pin and Unpin. Pinned items that aren't packed are listed too.
  - **Consumables:** amount and effect, Use, and a how-many box with Pack.
  - **🎒 Pack selected** packs everything you picked in one go and shows the slots it needs against the free ones.
  - **💾 Save as loadout** pre-fills your usual trip next time.
  - **Tools** with Pack. **Weapons & armour** shows what's equipped, with Equip/Unequip (unequip asks first).
  - The Inventory page reloads itself after changes made from the window.
- Options: an "Inventory & travel pack in the window" toggle.

## 0.10.0
- **Fair market prices.** The game's 7-day average is skewed by odd trades in this young market: 1g sales, 10,600g "sales" (gold moved between players), and early-game materials going for many times their shop value. NullTools now reads each item's daily sold-price history and latest individual sales, then:
  - ignores trades below the merchant price or above 10× the shop value (setting), and anything more than 4× away from the median;
  - counts several rows bought in the same minute as one trade;
  - takes the fair price as the quantity-weighted median of real trades in the last 7 days;
  - sets the trend by comparing the newest third of units sold against the rest;
  - gives a confidence level from volume, number of trades, days traded and price spread;
  - gives a verdict: ✓ Steady, 📈 Rising, 📉 Falling, ⚠ Inflated (2.5× or more the shop value) or ❔ Too few sales.
- **The value used everywhere** (inventory totals, keep/sell advice, popup, planner, best value) is the lower of the fair price and the cheapest offer. With too few sales it is at most 1.5× the shop value, and never above 3× the shop value (setting, 0 = no cap).
- **New 📈 Market tab:** shop value vs the game's average vs fair price, cheapest offer, × shop value, trend, sparkline, volume, verdict and what you'd get after tax. Sortable, for your items or all of them.
- **Item pages on the Marketplace** show the verdict, fair price, trend and confidence. Latest sales and offers are compared with the fair price, and trades NullTools ignores are marked "ignored".
- Material cards in the tier list get a verdict chip.

## 0.9.1
- **Auto-update for the unpacked install:** when new files are copied into the extension folder, NullTools sees the new version within seconds (or within a minute if no game tab is open). It then reloads itself, refreshes open Nullvald and NullTools tabs, and shows a small "NullTools updated" notification. No more Remove, unzip, Load unpacked.

## 0.9.0
- **🧭 Planner** (new first tab on the Items page; the popup's "Next best" shows the top 3):
  - Ranks the best next things to do from your level, bars, gold, inventory, fight log, monster cards, gathering skills and tools, deeds, guild missions, bosses, shop recipes and tracked recipes.
  - **Do now:** train when energy is full, spend courage before it caps, heal first, hand in ready missions, claim an awake boss, repair a nearly broken tool.
  - **Hunting:** best gold per courage (gold plus loot sale value, from your own fights after 5 or more), best XP per courage, a stronger monster worth training for, which monster drops your tracked loot, and when to move to the next hunting ground.
  - **Gathering:** best open spot per courage compared with your best hunt, tracked materials you can gather now, and skills close to opening the next zone (and what those materials make).
  - **Upgrades:** tools ready to forge or due soon, tracked recipes ready to make, and the best booster buy for the bar you're low on.
  - **Deeds** closest to a Boon, **money** (safe-to-sell total, bank your gold from level 10).
  - Tables of every monster you've seen (sortable by gold, XP or win chance) and every gathering spot, with value per courage.
- Options: a Planner toggle.

## 0.8.0
- **Sorting:**
  - Materials can be sorted by tier, most valuable, cheapest, progression or name.
  - Recipes can be sorted by shop, progression, cheapest, most expensive, best value or most per cooldown hour, or with ready-to-make recipes first.
  - Value sorting ranks within each effect, since focus and health points can't be compared.
- **Stage filter** (Starter / Early / Mid / Late / Endgame) on every item and recipe:
  - The wiki has no official beginner or late-game labels, so the stage comes from where the materials are found: the zone's skill level or the monster's level.
  - A 🔒 marks recipes whose materials are above your current skill or level.
- **📖 Recommended order** panel in Recipes:
  - Lists recipes by stage and marks the stage you're at.
  - Adds wiki facts: the Well Supplied deed, the tool-tier chain, armour and weapon material sources, and bonus finds.
  - Recipe cards show a 💡 tip from Odessa's advice on the wiki.
- **🎯 Tracking:**
  - Press ☆ Track on any recipe or tool upgrade, then set how many with −/+.
  - The new Tracked tab shows a combined farming list: have/need, where to gather each material, whether your skill allows it, the cost to buy the rest, total gold and how short you are.
  - Tracked materials are reserved in the tier list and in the inventory "keep" advice.
- Monster loot used in recipes now has the wiki's levels (Silverleaf Lv 14–17, Shark Tooth Lv 25–28, Sunstone Lv 62–65 and more).

## 0.7.0
- **🛠 Tools view** (Items & recipes → Tools): one card per gathering skill showing your current tool and condition, the next tier on Brannoc's Forge, every material with have/need, gold on hand vs. price, a progress bar, where to gather each missing material (and whether your skill level allows it yet), the market cost of buying the rest, and how many levels until the new zones open.
- Gathering page: each skill tile gets a "🛠 Next: …" line with the upgrade progress; click it to open the Tools view.
- **💰 Best value for the buck** at the top of Recipes, for each effect (focus, courage, energy, healing, Temple time):
  - It weighs the shop price plus your materials at what they'd sell for.
  - It picks the best item you can make right now with your gold and materials, the cheapest per point, and the most per cooldown hour.
  - Matching recipe cards get badges.
- Gold on hand is read from the Marketplace and shop pages. Gathering skills are read hourly and whenever you open Gathering.
- Tool materials count as "tool upgrade" keeps in the tier list. Previous tools are no longer listed as materials.

## 0.6 – Items & recipes, redesigned
- **Read from the shops themselves:** NullTools reads all 15 shop pages once a day (Willowmere Apothecary, The Honeycomb, The Iron Mantle light/medium/heavy, every Brannoc's Forge tab). Every recipe comes with the game's own icons, effects, prices and material IDs. Visiting a shop also updates it.
- **Materials view:** every material shows its icon and what it **makes**, as clickable chips with the product's icon and effect (e.g. Sugared Plums +50 focus ×1). A chip opens the shop with that item highlighted. Click the material's icon or name to open it in your inventory (or on the Marketplace if you don't own it), and click where it comes from to open Gathering or the Hunting Grounds.
- **Recipes view:** everything the shops sell, grouped by shop, with each material's icon and how many you have / need. Recipes you have the materials for are marked "✓ ready ×N". Filter by shop or search.
- **Booster ingredients are kept in full:** materials for sweets, ales and tonics are no longer partly "sell". Following the wiki: build energy with tonics, drink ales before long hunts, eat sweets right before a big training session (focus above max fades at the quarter hour). Healing-recipe materials keep a set number of crafts (Settings).
- Tier filters (S/A/B/C), "Only what I own", and a sticky header with links to Inventory and Shops.

## 0.5 – Item tier list (keep or sell)
- **Full tier list page** (popup → "Safe to sell", the 📦 tab, or Settings): every gathered material and monster loot item, built from the wiki's shop recipes, weapon/armour material lists and Guild mission rules:
  - **S – Always keep:** ingredients in several recipes or in gear upgrades (e.g. Wheat Sheaf, Wild Honeycomb, Copper/Tin Ore, Goat Hide/Horn, Silverleaf, Heartwood, Hydra Scale).
  - **A – Keep for recipes:** needed for one consumable.
  - **B – Keep a few for missions:** no recipe, but Guild gathering orders ask for 10 and collections for a few pieces of loot.
  - **C – Safe to sell:** no known use (e.g. Ash Burl, Millpond Pearl, Lucky Rabbit's Foot, Flint Nodule).

  Each card shows what the item is used for, where to get it, how many you own, how many to keep vs. sell, and market/merchant prices. Search it, or tick "Only items I own".
- **On your Inventory:** every material/loot row gets a tier badge and "Keep 10, sell 6 (~24g)". The summary at the top shows how much is safe to sell and what it's worth.
- **📦 Items tab:** in the in-page window, a sell list sorted by value (with the place that pays most) and a keep list.
- **Settings:** how many crafts' worth of recipe materials to keep (default 5).

## 0.4 – Adventurers' Guild mission tracker
- **On the Guild page:** a planner panel shows your rank progress, handed in / ready counts, the weekly goal (5 of 7 days), and a countdown to the reset at midnight UTC.
- **Each mission shows what it needs:**
  - *Hunts:* monsters left, level and hunting ground, your win chance, and expected courage. Hunts under 50% win are flagged as risky.
  - *Gathering orders:* which skill and spot (from the wiki's gathering table) and the courage per gather.
  - *Collections:* which monster drops the item.
  - *Training:* energy left.
- **Live progress between guild visits:** hunts update from your fight log, collections and gathering from your inventory, and the mission lines on the battle page update immediately.
- **Totals:** gold, XP and rank points left today, courage needed, and days to the next rank.
- **Alerts:**
  - When everything left is ready to hand in.
  - A reminder before missions expire (default 2 h before; adjustable). It tells you how many more hand-ins make today count for the weekly goal.
- **Also in:** the 📋 Missions tab in the in-page window, a Guild missions section in the popup, and 📜 mission tags (with how many are left) on the Hunting Grounds cards.
- **Background refresh:** the Guild page is read hourly, and again shortly after each daily reset.

## 0.3 – Deed planner
- **On the Deeds page:** a planner panel at the top sorts every deed into ⭐ Almost done, ⚡ Quick wins, 🎯 Suited for you now, 🧗 A stretch, and 🔒 Later / ⛔ Outgrown. Click a deed to jump to it; its folded category opens automatically.
- **Badge on every deed card:** its group, a time estimate at your pace (⏱ ~3d), and the reason.
- **How it judges suitability:** your real win chance from the Hunting Grounds cards first, then your own fight record against that monster, then the monster's level from the wiki bestiary (all 9 hunting grounds and bosses are built in). Bosses you're more than 15 levels above count as outgrown. PvP deeds are held back below level 10.
- **Time estimates:** NullTools records each deed's progress over time (hourly in the background, and whenever you open the Deeds page) and works out your pace.
- **Also in:** the 🏅 Deeds tab in the in-page window, and a Deeds section in the toolbar popup.

## 0.2
- **Automatic fight-log import:** your whole history is imported once by itself, then new fights are picked up in the background every few minutes, with Nullvald open or not.
- **Market values:**
  - *Inventory:* every tradable item shows its market value, what you'd receive after tax, the merchant price, which one pays more, and the total for your stack. A summary at the top shows your whole inventory's value.
  - *Marketplace:* each item shows its 7-day average. Offers at least 20% below it (configurable) are flagged 🔥 and highlighted. It also marks items cheaper than what merchants pay and how many you own.
  - *Item page:* a NullTools box with after-tax value, an undercut price, merchants vs. market, and what your stack is worth. Every offer is tagged with its distance from the 7-day average.
  - *Popup:* inventory value (Marketplace vs. merchants) and your most valuable items.
- **Background price updates:** the Marketplace list every 30 min, and the 7-day average for each item you own every 6 h. Requests go one at a time, spaced out.
- **Settings:** Haggler Boon rank (market tax), deal threshold, price sync on/off, manual refresh/re-import buttons.

## 0.1
- **Toolbar popup dashboard:** bars with live countdowns, cooldowns, bosses, missions, today's fights and loot, unread messages/events/boons. Click anything to open that page.
- **Toolbar badge:** your courage (or another bar), red when the bar is full.
- **Alerts** (extras on top of the game's own push notifications): almost full, custom "at ≥" thresholds, new boss, bonus focus fading, medical/booster cooldown cleared.
- **Background check:** keeps the dashboard and alerts fresh when no Nullvald tab is open (default every 5 min, configurable).
- **On the site:** hunting efficiency on monster cards, the loot & drop log from your Fight log, boss claim cooldowns, medical planner, and the draggable 🧰 in-page window.
- **Settings page:** per-feature toggles, alert setup, CSV export, JSON backup and restore.

