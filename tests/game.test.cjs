"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function loadGame() {
  const context = {};
  context.window = context;
  vm.createContext(context);
  const load = (name) => {
    const file = path.join(__dirname, "..", "js", name + ".js");
    vm.runInContext(fs.readFileSync(file, "utf8"), context, { filename: file });
  };
  for (const name of ["levels", "physics", "game"]) load(name);
  return { context, load, ...context.MiniGolf };
}

const { levels: [level], physics, createGame } = loadGame();
const { hole } = level;

function runShot(x, y, vx, vy) {
  const ball = Object.assign(createGame(level).ball, { x, y, vx, vy });
  let state = "moving";
  let hops = 0;
  let peak = 0;
  let impact;
  let landing;
  let rimResponse;
  let contacts = 0;
  let contactsBeforeWall = 0;
  let solidBounce = false;
  let elapsed = 0;
  for (let i = 0; i < 480 && state === "moving"; i++) {
    const airborne = ball.hopTime > 0;
    const locked = ball.rimLocked;
    const speed = Math.hypot(ball.vx, ball.vy);
    state = physics.advance(ball, level, (x, y, impact) => {
      solidBounce ||= impact;
    });
    elapsed++;
    assert(Math.hypot(ball.vx, ball.vy) <= speed + 1e-8, "cup must never add kinetic energy");
    if (!locked && ball.rimLocked) {
      contacts++;
      if (!solidBounce) contactsBeforeWall++;
      rimResponse ??= { ...ball };
    }
    peak = Math.max(peak, physics.height(ball));
    if (!airborne && ball.hopTime > 0) {
      hops++;
      impact = { ...ball };
    }
    if (airborne && ball.hopTime === 0) landing = { ...ball, state };
  }
  return { state, hops, peak, impact, landing, contacts, contactsBeforeWall, rimResponse, ball, elapsed };
}

test("slow shots drop without a hop; medium shots can drop or roll away", () => {
  const slow = runShot(hole.x - 30, hole.y, 160, 0);
  assert.equal(slow.state, "completed");
  assert.equal(slow.hops, 0);
  const centered = runShot(hole.x - 30, hole.y, 300, 0);
  assert.equal(centered.hops, 1);
  assert(centered.impact.vx < 0 && Math.abs(centered.impact.vx) < 120);
  assert(centered.peak > 7 && centered.peak <= hole.mediumHop.height);
  assert.equal(centered.landing.state, "completed");
  const glancing = runShot(hole.x - 30, hole.y + 11, 450, 0);
  assert.equal(glancing.hops, 1);
  assert.equal(glancing.landing.state, "moving");
  assert.equal(glancing.state, "ready");
});

test("fast shots hit the far rim from multiple directions and roll after one hop", () => {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.6, 0.8]]) {
    const shot = runShot(hole.x - 30 * dx, hole.y - 30 * dy, 900 * dx, 900 * dy);
    assert.equal(shot.hops, 1);
    assert(shot.peak > 12 && shot.peak <= hole.fastHop.height);
    assert((shot.impact.x - hole.x) * dx + (shot.impact.y - hole.y) * dy >= 16 - 1e-8);
    assert(Math.hypot(shot.impact.vx, shot.impact.vy) < 500);
    assert.equal(shot.landing.state, "moving");
  }
  for (const offset of [13, 17, -13]) {
    const miss = runShot(hole.x - 30, hole.y + offset, 900, 0);
    assert.equal(miss.hops, 0);
    assert.equal(miss.state, "ready");
  }
});

test("a hop gives identical position, velocity and height at 30, 60 and 120 Hz", () => {
  function simulate(hz) {
    const { context, load, physics } = loadGame();
    const create = context.MiniGolf.createGame;
    let game, frame;
    Object.assign(context, {
      document: { hidden: false, getElementById: () => ({}), addEventListener() {} },
      ResizeObserver: class { observe() {} },
      addEventListener() {},
      requestAnimationFrame(callback) { frame = callback; }
    });
    Object.assign(context.MiniGolf, {
      createGame(config) {
        game = create(config);
        Object.assign(game.ball, { x: hole.x - 30, y: hole.y });
        game.beginAim();
        game.aim = { x: 1, y: 0, power: 1 };
        game.shoot();
        return game;
      },
      createRenderer: () => ({ resize() {}, draw() {} }),
      attachInput: () => ({ cancel() {} }),
      createUI: () => ({ update() {} })
    });
    load("main");
    for (let i = 0; i <= hz / 6; i++) frame(i * 1000 / hz);
    return [game.ball.x, game.ball.vx, physics.height(game.ball)];
  }
  const baseline = simulate(30);
  assert(baseline[2] > 0);
  assert.deepEqual(simulate(60), baseline);
  assert.deepEqual(simulate(120), baseline);
});

function prediction(x, y, dx, dy, power) {
  const game = createGame(level);
  Object.assign(game.ball, { x, y });
  assert(game.beginAim());
  game.aim = { x: dx, y: dy, power };
  const initial = { ...game.ball };
  const points = physics.predict(game.ball, level, game.aim);
  assert.deepEqual({ ...game.ball }, initial);
  assert.equal(game.strokes, 0);
  assert.equal(game.state, "aiming");

  // Compare rendered path samples with the actual game at every fixed step.
  const positions = new Set(points.map((point) => point.x + "," + point.y));
  const trace = [];
  let previousCapture;
  game.shoot();
  const actual = { ...game.ball };
  for (let i = 0; i < 480 && game.state === "moving"; i++) {
    physics.advance(actual, level, (x, y, impact) => {
      trace.push({ x, y, impact });
      previousCapture = { x, y };
    });
    game.tick();
    assert.deepEqual({ ...game.ball }, actual);
  }
  if (game.state === "completed" && positions.has(previousCapture.x + "," + previousCapture.y)) {
    assert.equal(points.at(-1).x, previousCapture.x);
    assert.equal(points.at(-1).y, previousCapture.y);
  }
  // An interpolated length-limit endpoint is the only non-simulation sample.
  let index = 0;
  for (const point of points.slice(1, -1)) {
    while (index < trace.length && (trace[index].x !== point.x || trace[index].y !== point.y)) index++;
    assert(index < trace.length);
    index++;
  }
  return { points, trace, state: game.state };
}

function safePath(points) {
  for (let i = 1; i < points.length; i++) {
    for (let j = 0; j <= 4; j++) {
      const t = j / 4;
      const x = points[i-1].x * (1-t) + points[i].x * t;
      const y = points[i-1].y * (1-t) + points[i].y * t;
      assert(x >= 12 - 1e-8 && x <= 588 + 1e-8 && y >= 12 - 1e-8 && y <= 788 + 1e-8);
      for (const rect of level.obstacles) {
        assert(!(x > rect.x && x < rect.x + rect.width && y > rect.y && y < rect.y + rect.height));
      }
    }
  }
}

test("power and friction control path length and the preview applies hole outcomes", () => {
  const powers = [0.15, 0.35, 0.5, 1];
  const distances = powers.map((power) => prediction(100, 740, 0, -1, power).points.at(-1).distance);
  assert(distances.every((d, i) => i === 0 || d > distances[i-1]));
  assert.equal(distances.at(-1), 470);
  assert.equal(prediction(270, 120, 1, 0, 160 / 900).state, "completed");
  const medium = prediction(270, 120, 1, 0, 300 / 900);
  assert.equal(medium.state, "completed");
  assert(medium.points.at(-1).x < Math.max(...medium.points.map((point) => point.x)));
  const fast = prediction(270, 120, 1, 0, 1);
  assert.equal(fast.state, "ready");
  assert(fast.points.at(-1).distance < 470);
});

test("the path rebounds off four walls, obstacle faces and a rounded contact corner", () => {
  const cases = [
    [14, 220, -1, 0, "x", 12], [586, 220, 1, 0, "x", 588],
    [100, 14, 0, -1, "y", 12], [100, 786, 0, 1, "y", 788],
    [166, 390, 1, 0, "x", 168], [434, 390, -1, 0, "x", 432],
    [300, 336, 0, 1, "y", 338], [300, 444, 0, -1, "y", 442],
    [169, 339, Math.SQRT1_2, Math.SQRT1_2, "x", 180 - 12 * Math.SQRT1_2]
  ];
  for (const [x, y, dx, dy, axis, contact] of cases) {
    const { points } = prediction(x, y, dx, dy, 0.8);
    const index = points.findIndex((point) => Math.abs(point[axis] - contact) < 1e-8);
    assert(index > 0 && index < points.length - 1);
    assert((points[index+1][axis] - points[index][axis]) * (axis === "x" ? dx : dy) < 0);
    safePath(points);
  }
  const { points, trace } = prediction(14, 390, -1, 0, 1);
  const [first, second] = trace.filter((event) => event.impact);
  assert.equal(first.x, 12);
  assert.equal(second.x, 168);
  assert(points.at(-1).x < second.x);
  assert(points.at(-1).x >= second.x - 36 - 1e-8);
  safePath(points);
});

test("restart clears rim and hop state, along with strokes and aim", () => {
  const game = createGame(level);
  Object.assign(game.ball, { x: 270, y: 120 });
  game.beginAim();
  game.aim = { x: 1, y: 0, power: 1 };
  game.shoot();
  for (let i = 0; i < 30 && !game.ball.hopTime; i++) game.tick();
  assert(game.ball.hopTime > 0);
  game.restart();
  assert.deepEqual(game.ball, createGame(level).ball);
  assert.equal(game.strokes, 0);
  assert.equal(game.state, "ready");
  assert.equal(game.aim, null);
});

test("substantial overlap settles a stopped or slow ball, while shallow overlap stays put", () => {
  for (const [dx, dy] of [[1, 0], [0, -1], [0.6, 0.8]]) {
    const stopped = runShot(hole.x + 21.4 * dx, hole.y + 21.4 * dy, 0, 0);
    assert.equal(stopped.state, "completed");
    assert(stopped.elapsed > 1 && stopped.elapsed < 25);
    assert.equal(stopped.hops, 0);
  }
  for (const offset of [18, 19]) {
    const slow = runShot(hole.x - 30, hole.y + offset, 110, 0);
    assert.equal(slow.state, "completed");
    assert.equal(slow.hops, 0);
  }
  for (const offset of [23, 28, 35]) {
    const resting = runShot(hole.x, hole.y + offset, 0, 0);
    assert.equal(resting.state, "ready");
    assert.equal(resting.ball.y, hole.y + offset);
    const graze = runShot(hole.x - 30, hole.y + offset, 175, 0);
    assert.equal(graze.state, "ready");
    assert.equal(graze.ball.y, hole.y + offset);
    assert.equal(graze.contacts, 0);
  }
});

test("capture and support thresholds follow ball and opening geometry", () => {
  function settle(opening, r) {
    // At 22.4 units the ball fits the support band only for the larger cup.
    const ball = Object.assign(createGame(level).ball, { x: hole.x, y: hole.y + 22.4, r });
    const sized = { ...level, hole: { ...hole, radius: opening } };
    let state = "moving";
    for (let i = 0; i < 80 && state === "moving"; i++) state = physics.advance(ball, sized);
    return state;
  }
  assert.equal(settle(22, 12), "completed");
  assert.equal(settle(18, 12), "ready");
  assert.equal(settle(22, 20), "ready");
});

test("medium and fast side contacts preserve forward motion and deflect once", () => {
  for (const speed of [300, 450, 900]) {
    for (const [dx, dy] of [[1, 0], [0, -1], [0.6, 0.8]]) {
      const shot = runShot(hole.x - 30 * dx - 20 * dy, hole.y - 30 * dy + 20 * dx,
        speed * dx, speed * dy);
      assert.equal(shot.state, "ready");
      assert.equal(shot.contactsBeforeWall, 1);
      assert.equal(shot.hops, 0);
      assert(shot.elapsed < 350);
      const { vx, vy } = shot.rimResponse;
      assert(vx * dx + vy * dy > speed * 0.72);
      const lateral = vy * dx - vx * dy;
      assert(lateral > 0 && lateral < speed * 0.18);
    }
  }
  for (const offset of [32, 35]) {
    const miss = runShot(hole.x - 30, hole.y + offset, 900, 0);
    assert.equal(miss.contacts, 0);
    assert.equal(miss.ball.y, hole.y + offset);
  }
});

test("far-rim hop shape changes gradually as medium speed blends into fast", () => {
  let previous;
  for (let speed = 365; speed <= 480; speed += 5) {
    const shot = runShot(hole.x - 30, hole.y, speed, 0);
    assert.equal(shot.contacts, 1);
    assert.equal(shot.hops, 1);
    assert(shot.elapsed < 250);
    if (previous) {
      assert(Math.abs(shot.peak - previous.peak) < 1);
      assert(Math.abs(shot.impact.vx - previous.impact.vx) < 55);
    }
    previous = shot;
  }
});

test("preview follows the settling capture and medium and high side deflection", () => {
  const slow = prediction(270, 139, 1, 0, 110 / 900);
  assert.equal(slow.state, "completed");
  assert(slow.points.at(-1).y < 139);
  for (const speed of [300, 900]) {
    const side = prediction(270, 140, 1, 0, speed / 900);
    assert.equal(side.state, "ready");
    assert(side.points.at(-1).y > 140);
  }
});

const routes = require("./routes.cjs");
const { levels } = loadGame();

test("every level has valid endpoints, obstacles and ball clearance", () => {
  assert.deepEqual(Array.from(levels, (config) => config.number), [1, 2, 3, 4, 5]);
  assert.equal(new Set(levels.map((config) => config.name)).size, 5);
  for (const config of levels) {
    for (const rect of config.obstacles) {
      assert(rect.x >= 0 && rect.x + rect.width <= config.width);
      assert(rect.y >= 0 && rect.y + rect.height <= config.height);
      assert(rect.width > 0 && rect.height > 0);
    }
    for (const [point, radius] of [[config.start, config.ballRadius], [config.hole, config.hole.radius]]) {
      assert(point.x >= radius && point.y >= radius);
      assert(point.x + radius <= config.width && point.y + radius <= config.height);
      for (const rect of config.obstacles) {
        const dx = Math.max(rect.x - point.x, point.x - rect.x - rect.width, 0);
        const dy = Math.max(rect.y - point.y, point.y - rect.y - rect.height, 0);
        assert(Math.hypot(dx, dy) >= radius);
      }
    }
  }
  assert.equal(levels[2].obstacles[1].x - levels[2].obstacles[0].width - 2 * levels[2].ballRadius, 38);
});

test("normal shots complete all five in sequence, with consistent prediction and no duplicate scores", () => {
  const game = createGame(levels);
  const completed = [];
  assert(!game.nextLevel() && !game.playAgain());
  for (const [levelIndex, shots] of routes.entries()) {
    assert.equal(game.levelIndex, levelIndex);
    assert.deepEqual({ x: game.ball.x, y: game.ball.y }, { ...game.level.start });
    assert.equal(game.strokes, 0);

    if (levelIndex === 1) {
      assert(game.beginAim());
      game.shoot();
      assert.equal(game.strokes, 0);
      assert(game.beginAim());
      game.aim = { x: 1, y: 0, power: 0.1 };
      game.shoot();
      assert.equal(game.strokes, 1);
      assert(game.restart());
      assert.equal(game.strokes, 0);
      assert.deepEqual(Array.from(game.results), completed);
    }

    for (const [shotIndex, [angle, power]] of shots.entries()) {
      assert(game.beginAim());
      const radians = angle * Math.PI / 180;
      game.aim = { x: Math.cos(radians), y: Math.sin(radians), power: power / 100 };
      const path = physics.predict(game.ball, game.level, game.aim);
      const copy = { ...game.ball };
      physics.launch(copy, game.aim);
      game.shoot();
      assert(!game.nextLevel());
      let sample = 1;
      let topBank = false;
      for (let i = 0; i < 480 && game.state === "moving"; i++) {
        physics.advance(copy, game.level, (x, y, impact) => {
          if (impact && y === game.level.ballRadius) topBank = true;
          if (sample < path.length && path[sample].x === x && path[sample].y === y) sample++;
        });
        game.tick();
        assert.deepEqual({ ...game.ball }, copy);
      }
      // A distance-limited path may end between two actual physics samples.
      assert(sample >= path.length - 1);
      assert.equal(game.strokes, shotIndex + 1);
      const lastShot = shotIndex === shots.length - 1;
      assert.equal(game.state, lastShot ? "completed" : "ready");
      if (levelIndex === 3 && lastShot) assert(topBank);
    }

    completed.push(shots.length);
    for (let i = 0; i < 20; i++) game.tick();
    assert.deepEqual(Array.from(game.results), completed);
    assert.equal(game.totalStrokes, completed.reduce((sum, score) => sum + score, 0));
    assert(!game.restart());
    if (levelIndex < 4) {
      assert(game.nextLevel());
      assert(!game.nextLevel());
    }
  }

  assert(game.finished);
  assert(!game.nextLevel());
  assert(game.playAgain());
  assert.equal(game.levelIndex, 0);
  assert.equal(game.totalStrokes, 0);
  assert.equal(game.strokes, 0);
  assert.equal(game.results.length, 0);
  assert(!game.finished && !game.playAgain());
});
