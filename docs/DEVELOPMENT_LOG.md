# Development log

## First playable prototype

- Started from an empty Git repository. The game uses deferred classic scripts and a shared namespace so `index.html` runs directly from disk. Canvas rendering and HTML controls have separate files because they update different parts of the page.
- Level geometry lives in one data object. Physics uses a 120 Hz fixed step and divides movement into smaller steps for fast shots. The initial friction, maximum speed, restitution, and capture thresholds supported a reproducible three-stroke route and were kept.
- A press near the ball uses the contact point as the drag origin. This avoids changing the aim or adding power before the player moves. The Canvas includes a 48 CSS-pixel margin around the course. If the drag points toward a nearby Canvas edge, full power takes a shorter pull, leaving room even for an off-center touch. A four-CSS-pixel minimum gesture filters tiny movements on small screens.
- The simulated refresh-rate regression initially found one fewer physics step at 120 Hz after half a second due to floating-point rounding in the accumulator. Adding a one-nanosecond comparison tolerance produced identical positions and velocities at 30, 60, and 120 Hz.
- A Chrome test released the pointer outside the Canvas and the gesture stayed in the aiming state. Tracking move and release on the window alongside pointer capture fixed the tested case.
- Chrome's first headless launch inside the workspace sandbox failed at startup, and Firefox reported a namespace restriction. Local browser verification used launches outside the workspace sandbox. An initial Firefox screenshot rendered the game before Firefox exited with a profile error. A subsequent WebDriver run used a fresh profile and completed the playthrough. The Node and browser test scripts were temporary and used built-in Node facilities and Chrome's debugging protocol. No testing framework or project dependency was installed.

The rolling model uses constant deceleration and a speed threshold for hole capture. The ball passes over the hole if it is moving too quickly. See [Known issues](KNOWN_ISSUES.md) for prototype limits and unverified environments.

## Rim interaction and aiming guides

The ball now checks its swept movement against the cup. A slow ball captures within the 16-unit radius. Faster shots must pass through the inner 12-unit circle to trigger a far-rim impact. This catches direct shots between physics samples and leaves shallow grazes alone. The visible hole radius is 22 units.

| Behavior at the cup | Speed in course units per second | Horizontal response | Hop |
| --- | --- | --- | --- |
| Drop | Up to 180 | Ball settles in the hole | None |
| Medium | Above 180 and below 430 | Reflect against the rim normal and keep 43% of speed at impact | Peak of 8 units over 0.16 s |
| Fast | 430 and above | Keep 62% of tangential speed and about 51% of outward speed | Peak of 13 units over 0.17 s |

The 180 threshold preserves the existing low-speed putting feel. The medium retention began at 32% with a 0.14 s hop. The tested central and glancing shots both dropped. Increasing retention and duration preserved centered captures while allowing a faster glancing shot to hop out and keep rolling. The fast response leaves enough forward speed to clear the rim. A lock blocks repeat impacts until the hop has landed and the ball has cleared the cup. Only a medium hop can trigger capture at landing.

The physics loop tracks the hop with elapsed simulation time. Rendering lifts and enlarges the ball and separates its shadow. The dotted path and gold arrow share the actual shot simulation on a ball copy. The guide caches the last aim, uses a 470-unit travel limit, and draws at most 36 units past the second solid rebound. If a third contact is closer, the guide ends before it. Canvas clipping keeps strokes and arrowhead wings off solid geometry. When the shot would roll only a short distance, the arrow uses up to 62% of that distance so the dots can still show the rest where space permits.

The first Canvas implementation used a zero-length dashed stroke for dots. Portrait pixel checks found too few distinct dots at that scale. Individually drawn circles with a minimum CSS radius made both guides measurable in portrait and landscape.

## Cup support and glancing shots

The previous cup model used a 16-unit center-distance gate. A reproducible slow horizontal putt from (270, 139) at 110 units/s stopped about 21.4 units from the hole center. Roughly 47% of the ball covered the opening, but no capture or settling rule applied. The revised model derives its contact distances from the overlap area of the 12-unit ball and 22-unit opening. It calculates those distances once per ball and cup size, then uses swept tests during movement.

| Setting | Value and purpose |
| --- | --- |
| Ball-area overlap | 10% contact, 42% support threshold for settling, 66% capture, 75.5% far-rim contact, 94% deep passage |
| Slow response | Capture at up to 180 units/s. The inward turn rate peaks at 14/s as overlap grows. A sufficiently overlapping ball at or below 5 units/s settles inward at up to 34 units/s with zero horizontal velocity. |
| Speed blending | The rim response ramps between 180 and 245 units/s, then blends medium into fast between 350 and 430 units/s. |
| Side response | Maximum outward deflection is 24% of incident speed for medium shots and 10% for fast shots, before damping. Maximum additional speed loss is 20% and 12%, respectively. Shallower contacts apply less. |
| Far-rim response | Medium retains 43% of tangential speed and reverses the radial component at 43%. Fast retains 62% tangentially and 51% radially, outward. Peak heights and durations remain 8 units over 0.16 s and 13 units over 0.17 s. |

The settling threshold was checked against both the reproduced overlap and stationary balls at 22.4 and 23 units from the opening center. The former settled and the latter stayed put. A separate slow test exposed an ordering bug during development. Steering could drop the speed below the stop threshold after the support check, so the stop logic could still end a putt at the rim. The support check now runs after steering. The side response acts once per cup visit and conserves or reduces kinetic energy. A wall rebound can send the ball back for another visit.

The renderer, guide limits, and input are unchanged. Prediction automatically uses the same cup response and settling movement as live shots.

## Five-course round

All courses use the same 600 × 800 coordinate space, ball radius, cup settings, renderer, and physics. The original course geometry was kept. Rectangles attached to the walls form the alternating barriers and the precision corridor. The precision corridor has 62 units between its faces, leaving 38 units of center travel after accounting for the ball diameter. The Bank Shot course has a practical top-wall route into the U and also permits several shorter, controlled setup shots.

I used the existing physics to test planned stops and search for usable bank angles. The bank route used in verification reached the cup at 16.5° right of up and 83% power. All nine tested combinations within one degree and two percentage points of that shot completed with a top-wall bank. Initial Final Challenge openings were 175–195 units wide. A route simulation showed enough room to tighten them to 130–175 units while retaining the angled transfers. The route adds a third side switch and seven verified shots. Stroke counts are example routes and do not determine difficulty. The intended progression also comes from the accuracy needed in Level 3 and the rebound setup in Level 4.

Progression is part of the existing game state. Each transition to completed appends one result. A completed level locks that score, and the next level can load only from that state. Restart resets only an unfinished level. Play Again clears scores and explicitly returns to the first tee. The renderer reads the active level geometry and clears its cached shot guide on resize or level change.

The route fixtures use decimal powers and angles. The interface rounds the power label to whole percentages, so the README adds aiming landmarks and advises checking the predicted path. New Node checks feed the same routes into normal game shots and compare each prediction with sampled live movement. The browser checks use actual pointer actions with no gameplay dependencies.

An emulated touch test sent Restart a touchstart and touchend immediately after a Canvas drag, but Chrome emitted no button click. A scoped touch handler now accepts short taps ending inside Restart and cancels the optional synthetic click for the same tap. Mouse and keyboard still use the native button click.

## Floating drag and cancellation

Physical-device feedback identified difficulty controlling angle and power at the same time, a hard-to-reach ball near the edge, and no dependable way to cancel. A stationary ball now accepts an initial press anywhere inside the course outline. The initial position defines a temporary origin. The normalized drag vector still launches the ball in the opposite direction, and the guide uses that same shot from the ball's actual location.

| Input setting | Value |
| --- | --- |
| Cancellation radius | 5 CSS pixels for mouse and pen, 9 for touch |
| Full-power pull | 24% of the shorter Canvas side, clamped to 50–110 CSS pixels. Power scales from the edge of the cancellation zone to that distance. |
| Radial noise floor | 0.30 CSS pixels for mouse and pen, 0.80 for touch |
| Angular noise floor | Arc tolerance of 0.25 CSS pixels for mouse and pen, 0.65 for touch. The angular threshold is capped at 0.012 and 0.035 radians, respectively. |
| Filter response | The response ramps from zero at one noise floor to the raw measurement at three. The radius and angle are filtered independently, with no speed-based sensitivity or delayed settling. |

The browser harness keeps the verified direction and power fixtures and translates them into CSS-pixel gestures from a point away from the ball. Identical release coordinates reuse the last filtered aim. Inside the ring the raw position clears the aim immediately, regardless of filter state. A second touch on the course clears the active drag, and active finger IDs block a new one until released. Escape, the mouse's right button, capture loss, interrupted pointers, focus and visibility changes, and resizing also clear a pending shot. The canvas consumes its context-menu event while surrounding page elements keep the normal browser menu.

An initial browser run exposed a layout interaction. The cancellation hint grew the status row by a fraction of a line, so the resize observer canceled the new drag. The HUD now reserves a full line for the hint. The controls keep the previous launch-speed mapping, physics, prediction limits, and geometry.

The browser harness initially reported capture loss because its simulated mouse move omitted the pressed button. Sending the correct drag button let the native capture check run. Native emulated touch taps also reached Play Again without a synthetic click in an initial full run. The existing guarded Restart tap handling now covers Next Level and Play Again.

## Physical-phone touch origin report

The user reported that floating drag worked with a desktop mouse but the phone still required touching the ball. The checked source has no ball hit test. Both inputs use the Canvas pointer listener and the same bounds-relative CSS coordinates. Touch adds contact tracking and a different existing filter profile. Pointer capture stays on the Canvas, and the capture-loss and interruption handlers cancel as before. The separate touch handlers in the UI activate buttons. Chrome confirmed that the tested points hit the Canvas itself and computed `touch-action` was `none`. The app has no service worker.

The original source passed targeted Chrome checks from the center, corners, and edges before any game changes. The previous browser suite already dragged away from the ball at a fixed course point. It used a fresh browser profile each time, so it did not cover a warm cache or the reported phone and browser. The reported behavior matches the earlier ball-hit-test build, but the phone's cached responses were unavailable, so the stale-file explanation remains unconfirmed.

The page now uses `?v=touch-origin-2` on all local assets so a fresh page load selects a separate cache key from the old asset URLs. The input implementation was left as tested. The Chrome harness now verifies a wider set of off-ball coordinates and checks that the current script loads even with an obsolete response cached at the unversioned URL.
