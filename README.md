# Anime chess

A 3D chess game for the browser: a walk past pictures of its story, a flight through the clouds, and a floating colosseum of carved stone between a sky of light and a sky of darkness. Play a friend online or the computer.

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
  - `Arena.tsx` the island and its walls, `Islets.tsx` the courts' floating platforms, `drift.ts` how they sail, `field.ts` the fighters on the battleground at the end of the road, `volleys.ts` the fire, arrows and lightning thrown across the sky, `far.ts` lighter shapes for things far off, `Relics.tsx` the Astral Crown, the crystal prison and the children, `tour.ts` the drone flight in after a story, `Titans.tsx` the Celestial and the Abyssal Titan with their blades locked in the sky, `Gods.tsx` the two gods beyond the courts, `moonlord.ts` the giant bishop behind Black, `giant.ts` what the other one is made of, `Clouds.tsx`, `Dust.tsx` cosmic dust and the belt of rock, `SkyPowers.tsx` the power of each figure in the sky, `Contact.tsx` the shadows under the pieces, `Fallen.tsx` the captured pieces in the stands and the light that carries them
- `public/sounds`: all sounds, in five packs, one for each part of the game, and the music as finished recordings; every recording in them is CC0 (`SOURCES.txt` lists each one and where it comes from)
- `src/sound.ts`: which sound belongs to what happens in the match, the arena and the sky; `src/story/sounds.ts` does the same for every story scene, and `src/story/foley.ts` hears footsteps, hooves and cloth in how people move
- `src/audio`: `balance.ts` is the mix (which part each sound plays, how loud a part is, how much is heard at once), `engine.ts` plays the sounds, `score.ts` the music, which is written down in `pieces.ts`
- `scripts/sounds.py`: makes the packs again from the free recordings; `scripts/sounds/recipes.py` says how each sound is built. `scripts/music.mjs` plays the written music and saves it in `public/sounds/music`
- `src/ui`: opening, clouds, settings, score, panels
  - `Landing.tsx` and `landing.css` the opening: scrolling walks to story mode, zooming in (wheel up at the start, pinch, double click or +) flies to the match panel
- `public/opening`: the story pictures on the road, the comic page behind it and the view it dives into
- `src/characters.ts`: the twelve characters, how large they are and where they float; the two sides differ on purpose
- `public/characters`: the same characters the two titans and the lord of the moon as moving 3D models (GLB, shrunk by `scripts/characters.mjs`) and as pictures (cut from the character sheets by `scripts/cast.py`)
- `public/models`: the 3D pieces and board (GLB), and the living bodies the pieces turn into when they move (`steed.glb` and `alive-*.glb`, made by `scripts/alive.mjs`)
- `src/story` and `public/story`: story mode, with its own scenes and models. It is loaded only when it is opened
- `public/textures`: carved relief for the stone, gold and rock (made by `scripts/textures.py`)
- `public/arena`: snapshots of the universe, the arena and the board
- `server`: online matches, limits and the match store

## Mobile app later

Wrap the built web app with Capacitor and set `VITE_SERVER_URL` (for example `wss://your-server/ws`) before `npm run build`, so the app knows where the server is. Invite links use the page's own address, so the app will also need its public web address for them.
