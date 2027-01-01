# NullTools privacy policy

Last updated: 1 January 2027

NullTools is a free, open-source browser extension for the game Nullvald (nullvald.com). It is a fan project and is not made by or affiliated with Nullvald.

## What NullTools reads
- **Game pages you open** on nullvald.com, such as your inventory, the market, fights, deeds and profiles. NullTools also fetches some of your own game pages in the background (such as home, inventory, market, shops and fight log) to keep its numbers up to date.
- **Your fight and loot history**, which it builds from the fight log.
- **An optional Player API key**, only if you add one in Settings › Player API.

## Where it is kept
Everything stays in your browser's extension storage on your own device. NullTools has no server, no account, no analytics and no tracking. The developer never receives your data.

## What is sent, and to whom
- **nullvald.com:** NullTools loads game pages from nullvald.com with your normal game login, like your browser does. If you added a Player API key, it is sent only to `https://www.nullvald.com/api.php` in the `Authorization` header.
- **Google Fonts:** the popup, Settings and Library pages load fonts from fonts.googleapis.com and fonts.gstatic.com, so Google sees your IP address when those pages open. See Google's privacy policy: https://policies.google.com/privacy
- Nothing else. NullTools never sells or shares your data, never uses it for anything but the extension's own features, and never uses it for credit or lending decisions.

## The Player API key
- Stored only on that device, in `chrome.storage.local`, never synced.
- Left out of backups, CSV exports and layout codes. Game pages can't read it.
- **Remove key** in Settings deletes it.

## Your control
- Settings can export or delete what NullTools has stored.
- Removing the extension deletes all of its stored data.

## Changes and contact
Changes to this policy are listed in this file's history on GitHub. Questions: open an issue at https://github.com/MartinFring/NullTools/issues
