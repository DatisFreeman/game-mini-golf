"use strict";

(() => {
  const canvas = document.getElementById("course");
  const game = MiniGolf.createGame(MiniGolf.levels);
  const renderer = MiniGolf.createRenderer(canvas);
  const input = MiniGolf.attachInput(canvas, game, renderer.getView);
  const ui = MiniGolf.createUI(game, (action) => {
    input.cancel();
    if (!game[action]()) return false;
    previousTime = null;
    accumulator = 0;
    ui.update();
    resize();
    return true;
  });
  const { step } = MiniGolf.physics;
  let previousTime = null;
  let accumulator = 0;

  function resize() {
    input.cancel();
    if (game.finished) return;
    renderer.resize(game.level);
    renderer.draw(game);
  }

  function frame(time) {
    if (previousTime !== null && !document.hidden) {
      accumulator += Math.min((time - previousTime) / 1000, 0.1);
      // Allow for rounding when a frame ends on a fixed-step boundary.
      while (accumulator + 1e-9 >= step) {
        game.tick();
        accumulator -= step;
      }
    }
    previousTime = time;
    ui.update();
    if (!game.finished) renderer.draw(game);
    requestAnimationFrame(frame);
  }

  new ResizeObserver(resize).observe(canvas);
  window.addEventListener("resize", resize);
  window.addEventListener("blur", input.cancel);
  document.addEventListener("visibilitychange", () => {
    input.cancel();
    previousTime = null;
    accumulator = 0;
  });
  resize();
  requestAnimationFrame(frame);
})();
