# Bridge Base

- Push finished, tested changes to `main` as well as the working branch. `main` is the live game: https://shilk3.github.io/bridge-base/. Ask first if a change is risky, such as one that breaks saved campaigns.
- `handbook.html` explains every mechanic. When a mechanic is added, changed or removed, update it in the same commit, then republish the handbook artifact (https://claude.ai/artifact/H9wT1ezxSetAMCXVFp44Zr) with `handbook.html` served as `index.html`, plus `js/game.js`, `js/story.js`, `js/puzzle.js` and `js/art.js`.
- The handbook covers only what is in the game. Leave out ideas and plans. Those the user wants to keep go in the ideas artifact (https://claude.ai/artifact/QGYqEih6jJmzxFViB8LPNH); take them off when they are built.
- Put tunable numbers in `RULES`, `SECTORS` or `TECH` in `js/game.js`, so the handbook picks them up.
- The game has no puzzle hints, by design. Don't add any, or features that reveal part of a solution in play.
- After changing numbers, run `npm test` and `npm run balance`.
