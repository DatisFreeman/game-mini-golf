# Known issues and limitations

A physical phone was reported to start a drag only when touching the ball, while desktop mouse input worked. The issue did not reproduce in browser emulation with the current source, and the original phone has not been retested. Retest using the [versioned phone URL](../README.md#load-the-current-build-on-a-phone).

- The Canvas requires a mouse or touch pointer for aiming. Keyboard-only gameplay and a screen-reader equivalent for the course are unavailable. The HTML progression and replay controls work with standard keyboard controls.
- Very short windows may need to scroll to bring the entire interface into view. Dragging on the Canvas itself suppresses page gestures.
- The cup estimates support from the overlap between two circles. A shallow overlap can still leave the ball resting partly over the visible opening when most of the ball is supported. Small screens can make the hop easier to notice from its shadow.
- Aiming guidance ends at the simulation limit. Very weak shots may have most or all of their preview under the ball. Wall and obstacle contact positions use the same substep overlap correction as live gameplay.
- If you start a gesture very close to the physical screen edge, choose a starting point farther inside the course for a longer pull. You can start independently of the ball.
- Progress is stored for the current page session. Reloading starts a fresh round. Finished levels record a single result and become locked. Restart applies to the active, unfinished level.
- The revised drag feel and cancellation feedback still need physical-device approval. Browser emulation exercises the events and layout. Safari, Edge, and low-end device performance remain unverified. See the [test checklist](TEST_CHECKLIST.md) for coverage.
