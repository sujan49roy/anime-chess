# Anime chess

A 3D chess game for the browser: a walk past pictures of its story, a flight through the clouds, and a floating colosseum of carved stone between a sky of light and a sky of darkness. Play a friend online, the computer, or someone on the same screen.

## Run it

Needs Node.js 22.18 or newer.

    npm install
    npm run build
    npm start          # game and match server on http://localhost:8787

On Windows, double-click `start-game.bat` to do all of this and open the game.

While developing, run `npm run server` and `npm run dev` in two terminals. `npm test` checks the rules, the computer opponent and the match server.

## Host it

One Node process serves everything. It must allow WebSockets. Settings, all optional:

- `PORT`: the port to listen on.
- `SESSION_SECRET`: signs the tickets that give players their seats back. Set it to any long random text, or seats cannot be reclaimed after the server restarts. `render.yaml` asks Render to make one.
- `REDIS_URL`: keeps matches in Redis. Games then survive a restart, and any number of servers can share the players. Without it, matches live in memory and only one server can run.

Before a restart the server answers `/health` with 503 and tells every player to reconnect, which their browser does by itself.

To see how many matches a server can carry, start it with `LOADTEST=1 npm start` and run `npm run loadtest -- 400 1` in a second terminal. `LOADTEST=1` lifts the limits per address, so never use it on a public server.

## Where things are

- `src/game`: rules, computer opponent, messages shared with the server
- `src/scene`: skies, floating realms, 3D figures, arena, board, pieces, particles, camera
  - `Arena.tsx` the island and its walls, `Islets.tsx` the courts' floating platforms, `Relics.tsx` the Astral Crown, the crystal prison and the children, `Titans.tsx` the battle in the sky, `Clouds.tsx`, `Contact.tsx` the shadows under the pieces, `Fallen.tsx` the captured pieces in the stands and the light that carries them
- `src/ui`: opening, clouds, score bar, settings, panels
  - `Landing.tsx` and `landing.css` the opening: scrolling walks to story mode, zooming in (wheel up at the start, pinch, double click or +) flies to the match panel
- `public/opening`: the story pictures on the road, the comic page behind it and the view it dives into
- `src/characters.ts`: the twelve characters and where they float
- `public/characters`: the same characters as moving 3D models (GLB, shrunk by `scripts/characters.mjs`) and as pictures (cut from the character sheets by `scripts/cast.py`)
- `public/models`: the 3D pieces and board (GLB), and the living bodies the pieces turn into when they move (`steed.glb` and `alive-*.glb`, made by `scripts/alive.mjs`)
- `src/story` and `public/story`: story mode, with its own scenes and models. It is loaded only when it is opened
- `public/textures`: carved relief for the stone, gold and rock (made by `scripts/textures.py`)
- `public/arena`: snapshots of the universe, the arena and the board
- `server`: online matches, limits and the match store

## Mobile app later

Wrap the built web app with Capacitor and set `VITE_SERVER_URL` (for example `wss://your-server/ws`) before `npm run build`, so the app knows where the server is. Invite links use the page's own address, so the app will also need its public web address for them.
