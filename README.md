# Anime chess

A 3D chess game for the browser: a scrolling landing page, a flash into a cream nebula, and a floating colosseum where the game is played. Play a friend online, the computer, or someone on the same screen.

## Run it

Needs Node.js 22.18 or newer.

    npm install
    npm run build
    npm start          # game and match server on http://localhost:8787

While developing, run `npm run server` and `npm run dev` in two terminals. `npm test` checks the rules, the computer opponent and the match server.

## Host it

One Node process serves everything. It must allow WebSockets and stay running, and `PORT` sets the port. Matches are kept in memory, so restarting the server ends the games in progress, and only one copy of it can run at a time.

## Where things are

- `src/game`: rules, computer opponent, messages shared with the server
- `src/scene`: nebula, arena, board, pieces, particles, camera
- `src/ui`: landing page, flash, score bar, panels
- `src/characters.ts`: the cast. Swap in real art here
- `public/models`: the 3D pieces and board (GLB)
- `server`: online matches

## Mobile app later

Wrap the built web app with Capacitor and set `VITE_SERVER_URL` (for example `wss://your-server/ws`) before `npm run build`, so the app knows where the server is. Invite links use the page's own address, so the app will also need its public web address for them.
