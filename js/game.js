"use strict";

(() => {
  function createGame(course) {
    const levels = Array.isArray(course) ? course : [course];
    const game = {
      levels, levelIndex: 0, ball: {}, state: "ready", strokes: 0, aim: null, results: [],
      get level() { return levels[game.levelIndex]; },
      get totalStrokes() { return game.results.reduce((total, strokes) => total + strokes, 0); },
      get finished() { return game.results.length === levels.length; }
    };

    function resetLevel() {
      const { level } = game;
      Object.assign(game.ball, level.start, {
        r: level.ballRadius, vx: 0, vy: 0,
        hopTime: 0, hopDuration: 0, hopHeight: 0, rimArmed: false, rimLocked: false, skipLandingCapture: false
      });
      game.state = "ready";
      game.strokes = 0;
      game.aim = null;
      game.dragOrigin = null;
    }

    game.restart = function () {
      if (game.state === "completed") return false;
      resetLevel();
      return true;
    };
    game.nextLevel = function () {
      if (game.state !== "completed" || game.finished) return false;
      game.levelIndex++;
      resetLevel();
      return true;
    };
    game.playAgain = function () {
      if (!game.finished) return false;
      game.results.length = 0;
      game.levelIndex = 0;
      resetLevel();
      return true;
    };
    game.beginAim = function () {
      if (game.state !== "ready") return false;
      game.state = "aiming";
      return true;
    };
    game.cancelAim = function () {
      if (game.state !== "aiming") return;
      game.aim = null;
      game.dragOrigin = null;
      game.state = "ready";
    };
    game.shoot = function () {
      if (game.state !== "aiming") return;
      const aim = game.aim;
      game.cancelAim();
      if (!aim || aim.power <= 0) return;
      MiniGolf.physics.launch(game.ball, aim);
      game.strokes++;
      game.state = "moving";
    };
    game.tick = function () {
      if (game.state !== "moving") return;
      game.state = MiniGolf.physics.advance(game.ball, game.level);
      if (game.state === "completed") game.results.push(game.strokes);
    };
    resetLevel();
    return game;
  }

  MiniGolf.createGame = createGame;
})();
