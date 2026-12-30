# Bridge Base

A browser game that mixes the logic puzzle Bridges (Hashiwokakero) with the sea-base building of Metal Gear Solid: Peace Walker and MGSV. The setting, names and art are original.

## How it plays

1. **Build.** Each sector is a Bridges puzzle. Give every platform as many bridges as its number, with at most two between a pair, no crossings, and everything joined together.
2. **Staff.** The solved puzzle becomes your base. A platform's number is how many crew it holds, and each bridge between two platforms of the same department boosts both.
3. **Launch.** Every operation is another, harder puzzle where wrong bridges fail the mission. Operations bring in recruits, funds and research. Winning a story operation opens the next sector.

4. **Defend.** Attacks arrive every few days. Build a route from one platform to another before the enemy, who moves each time you do.

There are seven sectors. Every new campaign generates new puzzles, each with one solution that can be reached without guessing.

## Running it

There is no build step and nothing to install.

    npm start          # then open http://localhost:8000
    npm test           # rules and puzzle tests
    npm run balance    # a bot plays 40 campaigns and prints the pacing

## On an iPhone Home Screen

The status bar style is `black` so that iOS draws no fade over the top of the page. iOS reads it only when the icon is added, so an older icon keeps the fade until it is added again. Copy the save first (Menu, Move your save), because deleting an icon deletes its save.

## Files

- `js/puzzle.js`: puzzle generator and solver
- `js/game.js`: campaign rules, with all the tunable numbers near the top
- `handbook.html`: every mechanic explained, reading its numbers from `js/game.js`
- `js/art.js`: department icons and platform shapes
- `js/ui.js`, `style.css`, `index.html`: drawing and input
