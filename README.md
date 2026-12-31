# Wildlings Cards

## Publish on GitHub Pages
1. Create a repository and upload all files from this folder to its root.
2. Settings → Pages → Deploy from a branch → `main`, `/ (root)` → Save.
3. Open the address shown there. On a phone use "Add to Home screen".

The game is saved in the browser. Use Settings → Backup to move it to another device.
The collection has 600 species across twelve elements. The Shop includes single-element caches, dual-element packs, and rarity-focused packs. The Battle screen has 25 routes, including boss duels and high-level routes up to level 999. Coin transfers between players are not part of the game; trade coins can be earned in battles and spent on card listings.

## Tokens
Winning a battle route gives tokens (1–6, more on harder routes and bosses). The daily gift adds 3, and the Shop sells one for 1000 coins. Tokens buy:
- battle slots 4, 5 and 6 (15, 35 and 70 tokens),
- opening 3, 5 or 10 packs at once (10, 30 and 60 tokens).

## Trades with Supabase
1. In Supabase, open Authentication → Providers and enable Anonymous sign-ins.
2. Open SQL Editor and run all of `supabase-setup.sql`. If you already ran an earlier copy, run this updated file again to remove the unused coin transfer functions and account codes.
3. Keep `supabase-config.js` with the project URL and publishable key in the site files. A publishable key is intended for browser use; never use a service-role or secret key here.
4. Publish/redeploy the site, then open Trades. Each browser gets an anonymous trade account. The first connection seeds its trade wallet from that browser's current coin balance.

Trade coins are a separate server-side balance after first connection. Listings escrow the card in the trade database; cancelling returns it. The game save remains local to each browser, so players should keep a backup. Anonymous trade accounts are tied to the browser and cannot be recovered if browser storage is cleared.

## Friend duels
Run `supabase-duels.sql` in the Supabase SQL Editor (run it again after updating from an older version — teams with more than 3 cards need it). In the game open Battle, choose a team, then one player creates a room and the other types its code. Duels are turn based: both players choose at the same time (Attack, Ability, Defend, Break, Focus or a card switch). Duels give no coins or XP. Teams are sent by each player's device, so this is meant for playing with friends.

## 3D jízda městem

V nastavení otevři herní terminál a zadej `drive`. Město a auto se vykreslují ve WebGL s kamerou za autem. Ovládání funguje pomocí WASD, šipek nebo dotykových tlačítek. Mezerník brzdí a Escape otevře terminál. Pokud WebGL není dostupné, hra použije pohled shora.
