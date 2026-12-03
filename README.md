# Trainer Arena

Browsergame: versla iconische Pokémon-trainers. De gevechten draaien in de browser op de
Pokémon Showdown-simulator (`@pkmn/sim`, MIT). Er is geen server nodig.

## Starten
Vereist Node.js 20 of nieuwer.

    npm install
    npm run check   # controleert de teams
    npm run dev     # open het adres dat verschijnt

Online zetten: `npm run build` en upload de map `dist/` (GitHub Pages, Netlify, ...).

## Bestanden
- `src/trainers.js` trainers, teams, startteams
- `src/battle.js`   koppeling met de simulator
- `src/ai.js`       computertegenstander
- `src/main.js`     schermen

## Status
Getest met een nagebootste simulator, nog niet met de echte `@pkmn/sim`.
Teams zijn gebaseerd op de games maar uit het hoofd samengesteld en aangepast voor balans.

Niet-commercieel fanproject, niet verbonden aan Nintendo, Game Freak of The Pokémon Company.
