# Mini Golf

Mini Golf is a single-player, top-down browser game with five courses. Play them in order and try to finish in as few strokes as possible.

## Play locally

Open `index.html` in a modern browser. The game uses HTML5 Canvas, CSS, and vanilla JavaScript. A browser is the only requirement to play.

To serve the files over HTTP, run `python3 -m http.server 8000` from the project directory if Python is available, then open `http://localhost:8000`.

### Load the current build on a phone

Serve this project folder on your computer with the optional HTTP command above. With the phone and computer on the same local network, open `http://<computer-LAN-IP>:8000/index.html?v=touch-origin-2` in a new private tab on the phone. Use the computer's LAN address in place of `localhost`. If you are opening copied files directly, replace the whole folder, including `index.html`, `styles.css`, and `js/`, then open the new copy. The current HTML uses versioned URLs for its local CSS and JavaScript.

On Level 1, leave the ball at the tee. Start a pull well away from it, in the center of the course. The ring should appear at your finger and the arrow and dots should start at the ball as power rises. Pull back to the ring and release at 0% to check that no stroke counts. Start again and release outside the ring to count exactly one stroke. Repeat just inside the four corners and edges, then move the ball near a wall or corner and aim from across the course. Try both orientations. If the problem persists on the versioned URL, note the phone model, OS, browser, and whether the ring appears before you move your finger.

## Controls

- With the ball stopped, press anywhere on the course. Drag opposite the direction you want the ball to roll, then release to shoot. You can start away from the ball to give yourself room near a wall.
- Pull farther for more power. Move around the starting ring to adjust the angle, or move toward and away from it to adjust power. The gold arrow and pale dots stay attached to the ball and preview rebounds.
- To cancel, return to the starting ring and release at **0%**. You can pull away again before releasing. On touchscreens, tap the course with a second finger and release both fingers. With a mouse, press **Escape** or right-click during the drag.
- Let the ball stop before taking the next shot. A slow approach drops in. Faster shots can hop off the far rim.
- Select **Restart** during an unfinished level to reset its ball and stroke count. Earlier scores stay recorded.
- After sinking the ball, select **Next Level**. The total counts strokes on completed courses. **Play Again** on the results screen clears the full round and returns to Level 1.

## Verified routes

Let the ball stop after each stroke. Directions describe the arrow, so pull in the opposite direction from any convenient spot on the course. Use the dots to line up the landing spot or check a bank. The decimal powers are approximate targets and the in-game meter rounds to a whole percent.

| Level | Challenge | Reproducible route |
| --- | --- | --- |
| 1 · Basic Course | Play around one central obstacle. | Left **39.9%**, up **62.7%**, right toward the cup **39.9%**. |
| 2 · Zigzag | Switch between the wide right and left openings. | Right **38.5%**, up **45.1%**, left **54.4%**, up **47.5%**, right **38.5%**. |
| 3 · Precision Shot | Center the ball in the narrow corridor. | Right **28.5%**, straight up through the gap **57.7%**, then toward the cup, about **38° up from right**, at **32.2%**. |
| 4 · Bank Shot | Enter the U-shaped green through its open top. | Left **37.5%**, up **54.4%**, then **16.5° right of straight up** at **83%**. The guide should bank from the top wall into the opening. |
| 5 · Final Challenge | Switch sides three times with angled transfers. | Right **37%**, up **39.4%**, **5.5° up from left** at **55.9%**, up **35%**, **2.2° up from right** at **55.5%**, up **34.8%**, then toward the cup, **8.7° up from left**, at **35.2%**. |

These routes total **21 strokes**. To compare cup reactions on Level 1, replay its first two shots and try the last one at about 55% for a medium hop or 70% for a fast hop.

To test a slow edge putt, shoot left at 40%, then up until the ball is roughly one ball diameter below the hole center. This takes about 61–62% from the left side. Shoot right at about 39–40% so the dotted track reaches the lower edge and ends near the opening. The ball should tip in with substantial overlap. Repeat with the track a little farther below the opening for a graze that stays out.

To test the new controls, start near the center of the course with the ball beside a wall. Pull back to about half power, trace a small arc, and check that power holds steady. Then move along the same line to adjust power. Return to the ring, pull away again, and release. Repeat in both orientations. Try the cancellation methods above and confirm the stroke count stays put.

## Project structure

| Path | Responsibility |
| --- | --- |
| `index.html`, `styles.css` | Page, controls, and responsive layout |
| `js/main.js`, `js/game.js` | Initialization, fixed-step loop, and game state |
| `js/levels.js`, `js/physics.js` | Course data, motion, collisions, and hole capture |
| `js/input.js` | Pointer gestures, aiming, and power |
| `js/renderer.js`, `js/ui.js` | Canvas drawing and HTML interface updates |
| `docs/` | Development log, test checklist, and known issues |
| `tests/` | Physics, prediction, progression, and repeatable shot routes |

Run `node tests/game.test.cjs` and `node tests/input.test.cjs` with Node.js 18 or later. To run the local Chrome checks, use `node tests/browser.cjs` with Chrome installed. Add `--touch-all` to complete the round with emulated touch only, or `--off-ball-only` for the targeted touch, cancellation, and cache checks. Set `CHROME_BIN` if your Chrome executable has another name or path.

## GitHub Pages

When ready to publish, push these files to the repository's `main` branch. In the GitHub repository's **Settings → Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`, and save. Use the site URL shown in Pages settings once deployment is ready. The game uses relative resource paths and needs no build step. [GitHub Pages publishing guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#publishing-from-a-branch)

## Status

All five levels are playable from start to completion, with per-level scores and a final results screen. The [test checklist](docs/TEST_CHECKLIST.md) records the environments exercised and the remaining browser and device checks. The game is currently local.
