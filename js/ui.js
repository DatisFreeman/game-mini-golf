"use strict";

(() => {
  function createUI(game, performAction) {
    const get = (id) => document.getElementById(id);
    const main = document.querySelector("main");
    const controls = document.querySelector(".controls");
    const playfield = document.querySelector(".playfield");
    const results = document.querySelector(".results");
    const resultsList = get("results-list");
    const strokes = get("strokes");
    const total = get("total");
    const level = get("level");
    const name = get("level-name");
    const percent = get("percent");
    const power = get("power");
    const status = get("status");
    const restart = get("restart");
    const next = get("next-level");
    const again = get("play-again");
    let wasFinished = false;

    function bindActivation(button, activate) {
      button.addEventListener("click", activate);
      // The first tap after a Canvas drag can arrive without a browser click.
      let touchStart = null;
      button.addEventListener("touchstart", (event) => {
        touchStart = event.touches.length === 1 ? event.changedTouches[0] : null;
      }, { passive: true });
      button.addEventListener("touchcancel", () => { touchStart = null; });
      button.addEventListener("touchend", (event) => {
        const start = touchStart;
        touchStart = null;
        const end = event.changedTouches[0];
        if (!start || !end || start.identifier !== end.identifier ||
            Math.hypot(end.clientX - start.clientX, end.clientY - start.clientY) > 10 ||
            !button.contains(document.elementFromPoint(end.clientX, end.clientY))) return;
        event.preventDefault();
        activate();
      }, { passive: false });
    }

    bindActivation(restart, () => performAction("restart"));
    bindActivation(next, () => {
      if (performAction("nextLevel")) restart.focus();
    });
    bindActivation(again, () => {
      if (performAction("playAgain")) restart.focus();
    });

    function updateResults() {
      if (wasFinished === game.finished) return;
      wasFinished = game.finished;
      controls.hidden = wasFinished;
      playfield.hidden = wasFinished;
      results.hidden = !wasFinished;
      main.classList.toggle("finished", wasFinished);
      resultsList.replaceChildren();
      if (!wasFinished) return;
      for (const [index, count] of game.results.entries()) {
        const label = document.createElement("dt");
        label.textContent = game.levels[index].name;
        const value = document.createElement("dd");
        value.textContent = count + (count === 1 ? " stroke" : " strokes");
        resultsList.append(label, value);
      }
      get("final-total").textContent = game.totalStrokes;
      again.focus();
    }

    function update() {
      const completed = game.state === "completed";
      const count = String(game.strokes);
      const powerValue = game.aim?.power ?? 0;
      const amount = powerValue > 0 ? Math.max(1, Math.round(powerValue * 100)) : 0;
      let message = "";
      if (completed) message = "Level complete! " + count + (game.strokes === 1 ? " stroke." : " strokes.");
      else if (game.dragOrigin && !amount) message = "Release here to cancel.";
      const indicator = "Level " + game.level.number + " / " + game.levels.length;
      if (level.textContent !== indicator) level.textContent = indicator;
      if (name.textContent !== game.level.name) name.textContent = game.level.name;
      if (strokes.textContent !== count) strokes.textContent = count;
      if (total.textContent !== String(game.totalStrokes)) total.textContent = game.totalStrokes;
      if (power.value !== amount) {
        power.value = amount;
        percent.textContent = amount + "%";
      }
      if (status.textContent !== message) status.textContent = message;
      if (restart.hidden !== completed) {
        restart.hidden = completed;
        next.hidden = !completed;
        if (completed && !game.finished) next.focus();
      }
      updateResults();
    }

    return { update };
  }

  MiniGolf.createUI = createUI;
})();
