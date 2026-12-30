# Bridge Base

A browser game that mixes the logic puzzle Bridges (Hashiwokakero) with the sea-base building of Metal Gear Solid: Peace Walker and MGSV. The setting, names and art are original.

## How it plays

1. **Build.** Each sector is a Bridges puzzle. Give every platform as many bridges as its number, with at most two between a pair, no crossings, and everything joined together.
2. **Staff.** The solved puzzle becomes your base. A platform's number is how many crew it holds, and each bridge between two platforms of the same department boosts both.
3. **Launch.** Every operation is another, harder puzzle where wrong bridges fail the mission. Operations bring in recruits, funds and research. Side operations unlock story operations, and winning all of a sector’s story operations opens the next one.

4. **Defend.** Attacks arrive every few days. Build a route from one platform to another before the enemy, who moves each time you do.

There are seven sectors, about 70 story operations and about 470 puzzles in a full campaign. Every new campaign generates new puzzles, each with one solution that can be reached without guessing.

## Running it

There is no build step and nothing to install.

    npm start          # then open http://localhost:8000
    npm test           # rules and puzzle tests
    npm run balance    # a bot plays 15 campaigns and prints the pacing

## On an iPhone Home Screen

The orange header is pinned to the top, and iOS carries its colour up behind the clock with no fade. Leave out `apple-mobile-web-app-status-bar-style`: setting it to `black` would put a black strip there on newly added icons.

Each icon keeps its own save, and deleting an icon deletes it. Move a save with Menu, Move your save.

## Files

- `js/puzzle.js`: puzzle generator and solver
- `js/game.js`: campaign rules, with all the tunable numbers near the top
- `handbook.html`: every mechanic explained, reading its numbers from `js/game.js`
- `js/story.js`: the story operations and the names of side operations
- `js/art.js`: department icons and platform shapes
- `js/ui.js`, `style.css`, `index.html`: drawing and input
