"use strict";

(() => {
  function createRenderer(canvas) {
    const context = canvas.getContext("2d");
    let view;
    let lastAim;
    let prediction;

    function resize(level) {
      lastAim = null;
      const { width, height } = canvas.getBoundingClientRect();
      if (width <= 0 || height <= 0) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.max(1, Math.round(width * ratio));
      const pixelHeight = Math.max(1, Math.round(height * ratio));
      const gutter = 48;
      const scale = Math.max(0.01, Math.min(
        (width - 2 * gutter) / level.width,
        (height - 2 * gutter) / level.height
      ));
      if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
      if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
      view = {
        width, height, scale,
        left: (width - level.width * scale) / 2,
        top: (height - level.height * scale) / 2
      };
    }

    function circle(x, y, radius, color) {
      context.fillStyle = color;
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fill();
    }

    function drawAim(ball, aim, scale, level) {
      if (!lastAim || lastAim.x !== aim.x || lastAim.y !== aim.y || lastAim.power !== aim.power ||
          prediction[0].x !== ball.x || prediction[0].y !== ball.y) {
        prediction = MiniGolf.physics.predict(ball, level, aim);
        lastAim = aim;
      }
      const total = prediction[prediction.length - 1].distance;
      if (total === 0) return;
      const length = Math.min(28 + 105 * aim.power, total * 0.62);
      const endIndex = prediction.findIndex((point) => point.distance >= length);
      const before = prediction[endIndex - 1];
      const after = prediction[endIndex];
      const span = after.distance - before.distance;
      const dx = (after.x - before.x) / span;
      const dy = (after.y - before.y) / span;
      const x = before.x + dx * (length - before.distance);
      const y = before.y + dy * (length - before.distance);

      context.save();
      context.beginPath();
      context.rect(0, 0, level.width, level.height);
      for (const rect of level.obstacles) context.rect(rect.x, rect.y, rect.width, rect.height);
      context.clip("evenodd");
      context.lineCap = "round";
      context.lineJoin = "round";

      context.strokeStyle = "#ffe294";
      context.lineWidth = Math.max(4, 1.5 / scale);
      context.beginPath();
      context.moveTo(ball.x, ball.y);
      for (let i = 1; i < endIndex; i++) context.lineTo(prediction[i].x, prediction[i].y);
      context.lineTo(x, y);
      const head = Math.min(13, length * 0.45);
      context.lineTo(x - dx * head + dy * head * 0.62, y - dy * head - dx * head * 0.62);
      context.moveTo(x, y);
      context.lineTo(x - dx * head - dy * head * 0.62, y - dy * head + dx * head * 0.62);
      context.stroke();

      const interval = Math.max(14, 6 / scale);
      const radius = Math.max(2.4, 1.1 / scale);
      let nextDot = length + interval;
      for (let i = endIndex; i < prediction.length; i++) {
        const start = prediction[i - 1];
        const end = prediction[i];
        while (nextDot <= end.distance) {
          const fraction = (nextDot - start.distance) / (end.distance - start.distance);
          circle(start.x + (end.x - start.x) * fraction,
            start.y + (end.y - start.y) * fraction, radius, "#d1ebd6");
          nextDot += interval;
        }
      }
      context.restore();
    }

    function drawOrigin(origin, scale, left, top, armed) {
      const x = (origin.x - left) / scale;
      const y = (origin.y - top) / scale;
      context.save();
      context.globalAlpha = armed ? 0.65 : 0.95;
      context.strokeStyle = "#d1ebd6";
      context.lineWidth = 1.25 / scale;
      context.setLineDash([2 / scale, 2 / scale]);
      context.beginPath();
      context.arc(x, y, origin.radius / scale, 0, Math.PI * 2);
      context.stroke();
      circle(x, y, 1.25 / scale, "#d1ebd6");
      context.restore();
    }

    function draw(game) {
      if (!view) return;
      const { width, height, scale, left, top } = view;
      const { level } = game;
      context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      context.clearRect(0, 0, width, height);
      context.translate(left, top);
      context.scale(scale, scale);

      context.fillStyle = "#93cda0";
      context.fillRect(-8, -8, level.width + 16, level.height + 16);
      context.fillStyle = "#387750";
      context.fillRect(0, 0, level.width, level.height);
      for (const rect of level.obstacles) {
        context.fillStyle = "#202c28";
        context.fillRect(rect.x, rect.y, rect.width, rect.height);
        context.fillStyle = "#75877d";
        context.fillRect(rect.x + 5, rect.y + 5, rect.width - 10, rect.height - 10);
      }

      const { hole } = level;
      circle(hole.x, hole.y, hole.radius + 3, "#a9d8b3");
      circle(hole.x, hole.y, hole.radius, "#10241a");

      const { ball, aim, dragOrigin } = game;
      const armed = aim?.power > 0;
      if (dragOrigin) drawOrigin(dragOrigin, scale, left, top, armed);
      if (armed) drawAim(ball, aim, scale, level);
      else lastAim = null;

      if (game.state === "completed") {
        circle(ball.x, ball.y, ball.r * 0.65, "#b9d1c0");
      } else {
        const height = MiniGolf.physics.height(ball);
        const size = ball.r * (1 + height * 0.014);
        if (height > 0) {
          context.save();
          context.globalAlpha = 0.48 - height * 0.02;
          circle(ball.x + height * 0.32, ball.y + height * 0.24, ball.r + 1, "#10241a");
          context.restore();
        }
        circle(ball.x, ball.y - height * 0.8, size + 2, "#21352a");
        circle(ball.x, ball.y - height * 0.8, size, "#fffdf2");
      }
    }

    return { resize, draw, getView: () => view };
  }

  MiniGolf.createRenderer = createRenderer;
})();
