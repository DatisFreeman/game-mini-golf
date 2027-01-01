# Test checklist

## Executed

| Check | Environment | Result |
| --- | --- | --- |
| JavaScript syntax | Node.js 18 | Pass. All seven scripts parsed. |
| Rolling motion, friction, and stop | Node.js 18 | Pass. The ball moved, decelerated without reversing, and reached zero velocity. |
| Four walls, a course corner, and obstacle collisions | Node.js 18 | Pass. The ball rebounded from all four obstacle faces and a diagonal corner at high speed. |
| Hole capture | Node.js 18 | Pass. A slow ball within the capture radius dropped in. A fast crossing and a near miss did not complete the level. |
| Refresh-rate independence | Node.js 18 with simulated frame timestamps | Pass after a floating-point correction. Position and velocity matched at 30, 60, and 120 Hz after half a second. |
| Valid strokes, stationary-only shooting, completion, restart | Node.js 18 | Pass. Three game-state shots completed the level. An empty aim did not count, shooting was gated while moving and completed, and restart restored the tee. |
| Direct launch, mouse drag, aim power, tap rejection, and scoring | Chrome 159 desktop headless | Pass. The Canvas rendered and a three-stroke playthrough showed the correct result. |
| Outside release and restart | Chrome 159 desktop headless | Pass. An outside release counted after the input fix. Restart reset the game from ready, aiming, moving, and completed states. |
| Touch hit area, drag and release, cancellation, extra finger, and scroll suppression | Chrome 159 headless with touch emulation | Pass. An offset press selected the ball, cancel cleared aim with zero strokes, a second finger did not redirect or add a stroke, and the page stayed at its initial scroll position during the drag. |
| Boundary shots | Chrome 159 headless at 360 × 640 and 640 × 360 | Pass. Mouse shots reached full power and launched inward at four walls and two corners in both layouts. The browser harness placed the ball at the boundary for these checks. |
| Resize and pixel density | Chrome 159 headless | Pass. Rotation-sized viewport changes preserved motion and stroke count. Resizing during aim canceled it without a stroke. At emulated DPR 3, the backing width was capped at 2× CSS width. |
| Static serving | Chrome 159 headless | Pass. The game launched over loopback HTTP under `/game-mini-golf/` with relative paths and no uncaught JavaScript exceptions. |
| Direct launch, mouse playthrough, restart | Firefox 162 desktop headless via WebDriver | Pass. Three mouse strokes completed the level, and restart reset the counter. |

## Manual verification still to run

- [ ] Desktop Chrome, Firefox, Edge, and Safari. Open the game in a visible browser window. Try a tap, short pull, maximum pull, and release outside the Canvas. Confirm the ball travels along the arrow, rolls to a stop, and counts one stroke per valid release.
- [ ] Physical phones and tablets. Try supported mobile Chrome, Firefox, Edge, and Safari. Drag with one finger and briefly add a second finger during aim. Confirm the page stays put during play and a single release gives one stroke.
- [ ] In portrait and landscape, send the ball against a wall or corner, wait for it to stop, then drag away from the course using the margin. Confirm you can reach full power and shoot back in without leaving the screen.
- [ ] Resize the desktop window or rotate a device while stationary, aiming, and rolling. Check the course fits, the controls stay reachable, the score survives, and a pending aim cancels.
- [ ] Shoot directly into the obstacle, then try a glancing rebound. Try approaching the hole at high and low speeds. Confirm a fast crossing does not end play and a slow approach can complete the level.
- [ ] Restart while aiming, during motion, and after completion. Confirm the ball returns to the tee, the power and stroke count reset, and the completion message clears.
- [ ] Switch away from the browser tab while aiming and while the ball is moving. Confirm aim cancels and the ball resumes without jumping ahead.
- [ ] Check the full course and UI on a low-end device for usable input and smooth rendering.

GitHub Pages publication was outside this iteration. Subdirectory serving was exercised locally.

## Rim and aiming update

Run the retained automated suite with `node tests/game.test.cjs`.

| Check | Environment | Result |
| --- | --- | --- |
| Slow drop; medium centered capture and glancing escape | Node.js | Pass. The centered medium shot dropped on landing, while the faster glancing medium shot rolled away after its hop. |
| Fast rim impact, speed loss, rolling after landing, near misses, and repeat impact prevention | Node.js | Pass. Five directions produced one hop each on a direct fast shot. Three close misses produced zero hops. |
| Hop timing | Node.js with simulated frame timestamps | Pass. Hop height, position, and velocity agreed at 30, 60, and 120 Hz. |
| Prediction versus play | Node.js | Pass. Path samples matched live horizontal movement. The check covered several power levels, cup interactions, all four walls, every obstacle face, and a corner. It verified the travel cap, a short outgoing segment after the second rebound, and isolated game state. |
| Existing physics, completion, scoring, and restart | Node.js, Chrome 159 and Firefox 162 headless | Pass. Both browsers completed the original three-shot route. Automated restart during an active hop cleared the hop, aim, and strokes. |
| Existing touch, layout, and pointer handling | Chrome 159 headless | Pass. Emulated touch, touch cancellation, second finger, outside release, resize, and wall shots were rechecked. |
| Aiming guide rendering | Chrome 159 headless at 390 × 720 and 720 × 390 | Pass. Canvas pixel checks distinguished the gold arrow and pale dots, checked that higher power changed the guide, found no guide pixels inside the obstacle or outside the course, and confirmed both guides cleared on release. |
| Hop rendering | Chrome 159 headless | Pass. A fast shot drew an enlarged, raised ball with a separate translucent shadow, then continued rolling. |

Still manual for this update:

- [ ] Follow the three-stroke route in the README and vary the final shot between 40%, 55%, and 70%. Compare the drop, medium rim hop, and fast hop that clears the cup.
- [ ] Aim while close to a wall or the obstacle. Vary direction and power and check the gold arrow leads into the pale dots. Confirm guidance disappears when you release or cancel.
- [ ] Repeat on physical mobile devices in both orientations. Check hop visibility, dot legibility, and drag responsiveness on a low-end device. Repeat the browser checks in Edge and Safari.

## Cup support update

| Check | Environment | Result |
| --- | --- | --- |
| Slow direct and off-center putts, stationary overlap, shallow grazes and misses | Node.js | Pass. Reproduced the old partial-overlap stop and verified capture with the new model. Stationary cases were checked from three directions and with different ball and opening radii. |
| Medium angled contacts and rim-outs, high side contacts and direct hops | Node.js | Pass. Side contacts deflected once before any wall rebound and preserved forward motion. Direct shots retained the hop. The suite checked that velocity never increased during its cup scenarios. |
| Speed transitions and prediction | Node.js | Pass. A sweep through the medium-to-fast blend checked changes in height and radial speed. Prediction matched the settling path, capture, and side deflections. Hop height and position still matched at 30, 60 and 120 Hz. |
| Retained gameplay tests | Node.js, Chrome 159 and Firefox 162 headless | Pass. All 11 Node tests passed. Both browsers completed the original route and reset. Chrome repeated emulated touch, guide rendering, clipping, outside release, resize, and static subdirectory launch. |
| Cup interaction through mouse input | Chrome 159 headless | Pass. From controlled starting points, a slow partial overlap dropped, a shallow graze stayed out, a medium side shot rolled away after deflecting, and a fast deep shot hopped with a separate shadow. |

Still manual for this update:

- [ ] Follow the README edge-putt steps. Compare a ball ending substantially over the lower edge with a shallow graze and a ball stopping fully outside the opening.
- [ ] Replay the original setup with 55% and 70% shots. Aim a little off-center to compare the side deflection with the deeper hop.
- [ ] Repeat on physical touch devices, Edge and Safari. Assess response and hop visibility on low-end hardware.

## Five-course round

Run `node tests/game.test.cjs` for the retained physics suite and the course and progression tests. The route fixtures are in `tests/routes.cjs`. The [README](../README.md#verified-routes) gives the same shots with directions and power.

| Check | Environment | Result |
| --- | --- | --- |
| Five course configurations, tee and cup clearance, and the precision corridor | Node.js | Pass. All endpoints fit and clear the obstacles. The precision gap has 38 units of ball-center clearance. |
| Full round, prediction consistency, and cup regressions | Node.js | Pass. All 13 tests passed. The five routes finished in 3, 5, 3, 3, and 7 strokes. The test confirmed the top-wall bank and compared guide samples with live shots on every course. Existing tests covered the cup, hop timing, friction, and solid collisions. |
| Scoring and progression | Node.js and headless Chrome 159 | Pass. Verified one recorded score per level, guarded Next Level, unfinished restart preserving results, the five final scores and total, and Play Again returning to a fresh Level 1. |
| File launch and full campaign | Headless Chrome 159 and Firefox 162 | Pass. Chrome completed a mixed mouse and emulated-touch round, then completed all five using emulated touch only. Firefox completed all five using mouse actions with 21 total strokes and reset through Play Again. |
| Portrait, landscape, resize, and guide rendering | Headless Chrome 159 | Pass. Tested portrait and landscape with emulated touch and resized during a shot. The browser sampled the gold arrow and pale dots on each course and found no guide pixels inside solid rectangles. Touch cancellation cleared the unplayed shot. |
| Static serving | Headless Chrome 159 | Pass. The game launched from a loopback HTTP subdirectory with relative assets and no uncaught JavaScript errors. |
| Cup interaction through mouse input | Headless Chrome 159 | Pass. A slow overlapping putt dropped on Level 1, and a fast direct shot hopped and rolled away on Level 2. |
| Rapid touch restart | Headless Chrome 159 with touch emulation | Pass after a scoped touch fix. A tap just after releasing a shot reset the tee and strokes while the ball was still moving. The full touch-only round also confirmed the restart kept the previous level score. |

Manual verification still to run:

- [ ] Follow the five README routes without automated input. Compare the narrow corridor, bank setup, and final transfers on a desktop and a physical touch device.
- [ ] Try Restart before completion, then advance with Next Level, review the final totals, and select Play Again.
- [ ] Test Edge, Safari, real-device rotation and touch, and low-end hardware responsiveness.

The historical checks above record earlier versions. In the five-course round, Restart applies before completion and Play Again resets a completed round.

## Floating drag and cancellation update

| Check | Environment | Result |
| --- | --- | --- |
| Approved physics, hop timing, collision and trajectory prediction, scoring and progression | Node.js | Pass. All 13 existing game tests passed. |
| Floating origin and aiming near walls | Node.js input events | Pass. An off-ball drag worked with the ball at every wall and corner. Button presses and margin presses did not start a drag. |
| Precision, jitter, and responsive distance | Node.js input events | Pass. Checked independent polar adjustments at low, medium and high power, cumulative fine movements across the angle seam, viewport and DPR variation, and full power on small layouts. |
| Cancellation and release consistency | Node.js input events | Pass. Checked origin re-entry, resuming aim, release equivalence to the displayed aim, second-contact release order, right-button chords, Escape, cancellation, capture loss and external reset. |
| Browser input and interruptions | Headless Chrome 159 | Pass. Verified zero-power feedback, resuming from the ring, Escape, right click, real capture loss and viewport resize, simulated blur and visibility events, outside-canvas release, and emulated second-finger and interrupted touch cancellation. |
| Five courses with new controls | Headless Chrome 159 and Firefox 162 | Pass. Firefox completed the mouse round. Chrome's touch-only run passed with 21 strokes, including a touch restart and Play Again. Both orientations, file launch, and a local HTTP subdirectory were exercised in Chrome. |

Run `node tests/input.test.cjs` for the seven input tests. The retained Chrome harness is `tests/browser.cjs`.

Manual verification still to run:

- [ ] On a physical phone, choose a comfortable starting spot away from the ball. Check middle power selection, slow angular adjustments, and full power in portrait and landscape.
- [ ] Test returning to the ring, resuming the pull, and releasing in the ring at 0%. Try a second finger and release in either order. Confirm that no cancelled gesture adds a stroke.
- [ ] Check the guide remains at the ball on desktop and mobile, and repeat the five-course round on physical touch. Try Escape and right click on desktop, and rotate during an active gesture.
- [ ] Verify Edge, Safari, and responsiveness on low-end hardware. Browser emulation does not establish physical-device usability.

## Physical-phone touch origin follow-up

| Check | Environment | Result |
| --- | --- | --- |
| Reproduce the report before the asset change | Headless Chrome 159, browser-level touch emulation | The report did not reproduce. The existing game accepted off-ball drags from the center, corners, and edges in both orientations. |
| Targeted off-ball regression | Headless Chrome 159, browser-level touch emulation | Pass. Eleven starting points at 360 × 640 (DPR 3) and eleven at 640 × 360 (DPR 2). Includes the tee, a far-side drag, and balls placed at all four walls and corners. Each case checked Canvas hit, touch origin, power, direction, guides near the ball, one stroke on release, and no movement or score on cancellation. |
| Off-ball touch on a second engine | Headless Firefox 162, WebDriver touch actions | Pass. Five positions (center and four corners) each produced touch input with power, no stroke on cancellation, and one stroke on release. |
| Warm-cache delivery | Headless Chrome 159, local HTTP | Pass. The browser retained an obsolete response at the unversioned script URL. The current page loaded the versioned input script and started successfully without errors. |
| Existing regression suites | Node.js and headless Chrome 159 | Pass. All 20 Node.js checks passed. Chrome completed the mixed mouse and touch round and the touch-only round, including progression, restart, and replay. |

The reporting device remains unverified. Use the [phone loading and test steps](../README.md#load-the-current-build-on-a-phone). Record the phone, browser, URL and whether the origin ring appears if the symptom persists.
