"use strict";

(() => {
  // Distances are CSS pixels. The angle limit is in radians.
  const settings = {
    pullFraction: 0.24, minPull: 50, maxPull: 110,
    mouse: { deadZone: 5, radialNoise: 0.3, arcNoise: 0.25, angleNoise: 0.012 },
    touch: { deadZone: 9, radialNoise: 0.8, arcNoise: 0.65, angleNoise: 0.035 },
    responseRange: 3
  };

  function fullPull(view) {
    return Math.max(settings.minPull, Math.min(settings.maxPull,
      Math.min(view.width, view.height) * settings.pullFraction));
  }

  // Small reversals fall within the noise floor. Large changes go straight to
  // the measured value, with no timer or movement-speed-dependent sensitivity.
  function adjustment(delta, noise) {
    const weight = Math.max(0, Math.min(1,
      (Math.abs(delta) / noise - 1) / (settings.responseRange - 1)));
    return delta * weight;
  }

  function measure(drag, point) {
    if (point.x === drag.lastX && point.y === drag.lastY) return drag.aim;
    drag.lastX = point.x;
    drag.lastY = point.y;
    const dx = point.x - drag.x;
    const dy = point.y - drag.y;
    const distance = Math.hypot(dx, dy);
    const profile = drag.profile;
    if (distance <= profile.deadZone) {
      drag.aim = null;
      return null;
    }

    const angle = Math.atan2(dy, dx);
    if (!drag.aim) {
      drag.distance = distance;
      drag.angle = angle;
    } else {
      drag.distance += adjustment(distance - drag.distance, profile.radialNoise);
      const turn = Math.atan2(Math.sin(angle - drag.angle), Math.cos(angle - drag.angle));
      const noise = Math.min(profile.angleNoise, profile.arcNoise / distance);
      drag.angle += adjustment(turn, noise);
    }

    const power = distance >= drag.fullPull ? 1 :
      Math.max(0, Math.min(1, (drag.distance - profile.deadZone) / (drag.fullPull - profile.deadZone)));
    drag.aim = { x: -Math.cos(drag.angle), y: -Math.sin(drag.angle), power };
    return drag.aim;
  }

  function attachInput(canvas, game, getView) {
    const touches = new Set();
    let drag = null;

    function point(event) {
      const bounds = canvas.getBoundingClientRect();
      return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    }

    function onCourse(p, view) {
      return view && p.x >= view.left && p.y >= view.top &&
        p.x <= view.left + game.level.width * view.scale &&
        p.y <= view.top + game.level.height * view.scale;
    }

    function release() {
      if (!drag) return;
      const { id } = drag;
      drag = null;
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    }

    function cancel() {
      release();
      game.cancelAim();
    }

    // Window capture also tracks fingers whose press or release is outside the
    // Canvas. A new primary touch can recover contacts lost on interruption.
    window.addEventListener("pointerdown", (event) => {
      if (event.pointerType !== "touch") return;
      if (event.isPrimary && drag?.pointerType !== "touch") touches.clear();
      touches.add(event.pointerId);
      if (touches.size > 1 && drag && event.target === canvas && onCourse(point(event), getView())) {
        cancel();
      }
    }, true);

    canvas.addEventListener("pointerdown", (event) => {
      if (drag || !event.isPrimary || event.button !== 0 || game.state !== "ready") return;
      if (event.pointerType === "touch" ? touches.size !== 1 : touches.size > 0) return;
      const view = getView();
      const p = point(event);
      if (!onCourse(p, view)) return;
      canvas.setPointerCapture(event.pointerId);
      game.beginAim();
      const profile = event.pointerType === "touch" ? settings.touch : settings.mouse;
      drag = { ...p, id: event.pointerId, pointerType: event.pointerType,
        profile, fullPull: fullPull(view), aim: null };
      game.dragOrigin = { ...p, radius: profile.deadZone };
    });

    window.addEventListener("pointermove", (event) => {
      if (drag?.id !== event.pointerId) return;
      if (drag.pointerType === "mouse" && (!(event.buttons & 1) || (event.buttons & 2))) {
        cancel();
        return;
      }
      game.aim = measure(drag, point(event));
    });

    window.addEventListener("pointerup", (event) => {
      if (event.pointerType === "touch") touches.delete(event.pointerId);
      if (drag?.id !== event.pointerId) return;
      if (event.button !== 0) {
        cancel();
        return;
      }
      game.aim = measure(drag, point(event));
      release();
      game.shoot();
    }, true);

    window.addEventListener("pointercancel", (event) => {
      if (event.pointerType === "touch") touches.delete(event.pointerId);
      if (drag?.id === event.pointerId) cancel();
    }, true);

    canvas.addEventListener("lostpointercapture", (event) => {
      if (drag?.id === event.pointerId) cancel();
    });
    window.addEventListener("keydown", (event) => {
      if (drag && event.key === "Escape") {
        event.preventDefault();
        cancel();
      }
    });
    window.addEventListener("mousedown", (event) => {
      if (drag && event.button === 2) cancel();
    }, true);
    canvas.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      if (drag) cancel();
    });

    return { cancel };
  }

  MiniGolf.attachInput = attachInput;
})();
