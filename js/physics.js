"use strict";

(() => {
  const step = 1 / 120;
  const maxSpeed = 900;
  const deceleration = 300;
  const stopSpeed = 5;
  const restitution = 0.8;
  const previewSettings = { maxLength: 470, exitLength: 36, maxSteps: 480 };

  function launch(ball, aim) {
    const speed = aim.power * maxSpeed;
    ball.vx = aim.x * speed;
    ball.vy = aim.y * speed;
  }

  function height(ball) {
    if (!ball.hopTime) return 0;
    const phase = ball.hopTime / ball.hopDuration;
    return 4 * ball.hopHeight * phase * (1 - phase);
  }

  function bounce(ball, nx, ny) {
    const inward = ball.vx * nx + ball.vy * ny;
    if (inward < 0) {
      ball.vx -= (1 + restitution) * inward * nx;
      ball.vy -= (1 + restitution) * inward * ny;
      return true;
    }
    return false;
  }

  function walls(ball, level) {
    const { r } = ball;
    let impact = false;
    if (ball.x < r) {
      ball.x = r;
      impact = bounce(ball, 1, 0);
    } else if (ball.x > level.width - r) {
      ball.x = level.width - r;
      impact = bounce(ball, -1, 0);
    }
    if (ball.y < r) {
      ball.y = r;
      impact = bounce(ball, 0, 1) || impact;
    } else if (ball.y > level.height - r) {
      ball.y = level.height - r;
      impact = bounce(ball, 0, -1) || impact;
    }
    return impact;
  }

  function obstacle(ball, rect) {
    const right = rect.x + rect.width;
    const bottom = rect.y + rect.height;
    const dx = ball.x - Math.max(rect.x, Math.min(right, ball.x));
    const dy = ball.y - Math.max(rect.y, Math.min(bottom, ball.y));
    const distance = Math.hypot(dx, dy);
    if (distance >= ball.r) return null;

    if (distance > 0) {
      const nx = dx / distance;
      const ny = dy / distance;
      ball.x += nx * (ball.r - distance);
      ball.y += ny * (ball.r - distance);
      return bounce(ball, nx, ny);
    } else {
      // Recover a center inside the rectangle by moving through the nearest face.
      const faces = [
        [ball.x - rect.x, -1, 0], [right - ball.x, 1, 0],
        [ball.y - rect.y, 0, -1], [bottom - ball.y, 0, 1]
      ];
      const [depth, nx, ny] = faces.reduce((best, face) => face[0] < best[0] ? face : best);
      ball.x += nx * (depth + ball.r);
      ball.y += ny * (depth + ball.r);
      return bounce(ball, nx, ny);
    }
  }

  // Return the swept interval inside a disk, using fractions of this movement.
  function cupInterval(x, y, dx, dy, radius) {
    const a = dx * dx + dy * dy;
    const offset = x * x + y * y - radius * radius;
    if (a === 0) return offset <= 0 ? [0, Infinity] : null;
    const b = x * dx + y * dy;
    const discriminant = b * b - a * offset;
    if (discriminant < 0) return null;
    const root = Math.sqrt(discriminant);
    const enter = (-b - root) / a;
    const exit = (-b + root) / a;
    return enter <= 1 && exit >= 0 ? [Math.max(0, enter), exit] : null;
  }

  const cupGeometry = new WeakMap();

  function overlapFraction(r, opening, distance) {
    if (distance >= r + opening) return 0;
    if (distance <= Math.abs(opening - r)) return Math.min(1, (opening / r) ** 2);
    const ballArc = Math.acos((distance ** 2 + r ** 2 - opening ** 2) / (2 * distance * r));
    const cupArc = Math.acos((distance ** 2 + opening ** 2 - r ** 2) / (2 * distance * opening));
    const segment = (angle) => angle - Math.sin(angle) * Math.cos(angle);
    return (r ** 2 * segment(ballArc) + opening ** 2 * segment(cupArc)) / (Math.PI * r ** 2);
  }

  // Convert overlap fractions to swept radii once for each ball and cup size.
  function cupRadii(hole, r) {
    const cached = cupGeometry.get(hole);
    if (cached?.r === r) return cached;
    const radii = { r };
    for (const [name, fraction] of Object.entries(hole.overlap)) {
      let inside = 0;
      let outside = hole.radius + r;
      for (let i = 0; i < 24; i++) {
        const middle = (inside + outside) / 2;
        if (overlapFraction(r, hole.radius, middle) >= fraction) inside = middle;
        else outside = middle;
      }
      radii[name] = inside;
    }
    cupGeometry.set(hole, radii);
    return radii;
  }

  function smooth(from, to, value) {
    const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
    return t * t * (3 - 2 * t);
  }

  function mix(a, b, weight) {
    return a + (b - a) * weight;
  }

  function hitFarRim(ball, hole, radius, nx, ny, radial, speed, strength, fast) {
    const medium = hole.mediumHop;
    const high = hole.fastHop;
    const radialScale = mix(1, mix(medium.radial, high.radial, fast), strength);
    const tangentScale = mix(1, mix(medium.tangential, high.tangential, fast), strength);
    ball.x = hole.x + nx * radius;
    ball.y = hole.y + ny * radius;
    ball.vx = (ball.vx - radial * nx) * tangentScale + radial * nx * radialScale;
    ball.vy = (ball.vy - radial * ny) * tangentScale + radial * ny * radialScale;
    ball.hopTime = mix(medium.duration, high.duration, fast) * strength;
    ball.hopDuration = ball.hopTime;
    ball.hopHeight = mix(medium.height, high.height, fast) * strength;
    ball.rimArmed = false;
    ball.rimLocked = true;
    ball.skipLandingCapture = speed >= hole.fastSpeed;
  }

  function grazeRim(ball, hole, nx, ny, depth, speed, strength, fast) {
    const weight = strength * depth;
    const radial = ball.vx * nx + ball.vy * ny;
    const loss = mix(hole.mediumSide.loss, hole.fastSide.loss, fast) * weight;
    const push = mix(hole.mediumSide.deflection, hole.fastSide.deflection, fast) * weight;
    const tangentX = ball.vx - radial * nx;
    const tangentY = ball.vy - radial * ny;
    const outgoing = radial + speed * push;
    const damping = (1 - loss) * Math.min(1, speed / Math.hypot(tangentX, tangentY, outgoing));
    ball.vx = (tangentX + outgoing * nx) * damping;
    ball.vy = (tangentY + outgoing * ny) * damping;
    ball.rimLocked = true;
  }

  function interactWithHole(ball, hole, startX, startY, dt) {
    const x = startX - hole.x;
    const y = startY - hole.y;
    const endX = ball.x - hole.x;
    const endY = ball.y - hole.y;
    const dx = endX - x;
    const dy = endY - y;
    const reach = hole.radius + ball.r;
    if (!ball.hopTime && !ball.rimLocked &&
        (Math.abs(x) > reach + Math.abs(dx) || Math.abs(y) > reach + Math.abs(dy))) {
      ball.rimArmed = false;
      return null;
    }

    const radii = cupRadii(hole, ball.r);
    const distance = Math.hypot(endX, endY);
    const speed = Math.hypot(ball.vx, ball.vy);
    const landing = ball.hopTime > 0;
    if (landing) {
      ball.hopTime = Math.max(0, ball.hopTime - dt);
      if (ball.hopTime > 0) return null;
    }
    if (distance > radii.contact && ball.rimLocked) {
      ball.rimLocked = false;
      ball.skipLandingCapture = false;
      if (landing) return null;
    }

    if (!ball.skipLandingCapture && speed <= hole.captureSpeed) {
      const capture = landing ? (distance <= radii.capture ? [1] : null)
        : cupInterval(x, y, dx, dy, radii.capture);
      if (capture) {
        ball.x = startX + dx * capture[0];
        ball.y = startY + dy * capture[0];
        return "completed";
      }
    }

    const strength = smooth(hole.captureSpeed, hole.fullRimSpeed, speed);
    if (!ball.rimLocked && distance <= radii.support && distance > 0 && strength < 1) {
      const overlap = smooth(radii.support, radii.capture, distance);
      const turn = 1 - Math.exp(-hole.slow.turnRate * overlap * (1 - strength) * dt);
      ball.vx = mix(ball.vx, -endX / distance * speed, turn);
      ball.vy = mix(ball.vy, -endY / distance * speed, turn);
    }

    // Resolve unsupported resting balls without adding horizontal kinetic energy.
    if (distance <= radii.support && Math.hypot(ball.vx, ball.vy) <= stopSpeed) {
      if (distance <= radii.capture) return "completed";
      const remaining = distance - radii.capture;
      const move = Math.min(remaining, hole.slow.settleSpeed * dt);
      ball.x -= endX / distance * move;
      ball.y -= endY / distance * move;
      ball.vx = 0;
      ball.vy = 0;
      return move >= remaining ? "completed" : "settling";
    }

    if (ball.rimLocked || landing || strength === 0) return null;
    const contact = cupInterval(x, y, dx, dy, radii.contact);
    if (!contact) {
      ball.rimArmed = false;
      return null;
    }
    const fast = smooth(hole.fastBlendSpeed, hole.fastSpeed, speed);
    if (cupInterval(x, y, dx, dy, radii.deep)) ball.rimArmed = true;
    if (ball.rimArmed) {
      const rim = cupInterval(x, y, dx, dy, radii.farRim);
      if (rim && rim[1] <= 1) {
        const nx = (x + dx * rim[1]) / radii.farRim;
        const ny = (y + dy * rim[1]) / radii.farRim;
        const radial = ball.vx * nx + ball.vy * ny;
        if (radial > 0) hitFarRim(ball, hole, radii.farRim, nx, ny, radial, speed, strength, fast);
      }
    } else {
      // The point of closest approach is on the side rim for shallow chords.
      const travelSquared = dx * dx + dy * dy;
      const closest = travelSquared > 0 ? -(x * dx + y * dy) / travelSquared : -1;
      if (closest >= 0 && closest <= 1) {
        const cx = x + dx * closest;
        const cy = y + dy * closest;
        const offset = Math.hypot(cx, cy);
        if (offset > radii.deep && offset < radii.contact) {
          const depth = smooth(radii.contact, radii.deep, offset);
          grazeRim(ball, hole, cx / offset, cy / offset, depth, speed, strength, fast);
        }
      }
    }
    if (distance > radii.contact) ball.rimArmed = false;
    return null;
  }

  function advance(ball, level, trace) {
    const speed = Math.hypot(ball.vx, ball.vy);
    const count = Math.max(1, Math.ceil(speed * step / (ball.r / 2)));
    const dt = step / count;
    let settling = false;
    for (let i = 0; i < count; i++) {
      const startX = ball.x;
      const startY = ball.y;
      const before = Math.hypot(ball.vx, ball.vy);
      const after = Math.max(0, before - deceleration * dt);
      const distanceFactor = before ? dt * (before + after) / (2 * before) : 0;
      ball.x += ball.vx * distanceFactor;
      ball.y += ball.vy * distanceFactor;
      ball.vx *= before ? after / before : 0;
      ball.vy *= before ? after / before : 0;

      let impact = walls(ball, level);
      for (let pass = 0; pass < 3; pass++) {
        let contact = false;
        for (const rect of level.obstacles) {
          const collision = obstacle(ball, rect);
          if (collision === null) continue;
          contact = true;
          impact = collision || impact;
        }
        if (!contact) break;
        impact = walls(ball, level) || impact;
      }
      const cup = interactWithHole(ball, level.hole, startX, startY, dt);
      if (trace) trace(ball.x, ball.y, impact);
      if (cup === "completed") {
        ball.x = level.hole.x;
        ball.y = level.hole.y;
        ball.vx = 0;
        ball.vy = 0;
        return "completed";
      }
      settling = cup === "settling";
    }
    if (!settling && !ball.hopTime && Math.hypot(ball.vx, ball.vy) <= stopSpeed) {
      ball.vx = 0;
      ball.vy = 0;
      ball.rimArmed = false;
      ball.rimLocked = false;
      ball.skipLandingCapture = false;
      return "ready";
    }
    return "moving";
  }

  function predict(ball, level, aim) {
    const copy = { ...ball };
    launch(copy, aim);
    const points = [{ x: copy.x, y: copy.y, distance: 0 }];
    let limit = previewSettings.maxLength;
    let impacts = 0;
    let done = false;

    function trace(x, y, impact) {
      if (done) return;
      const last = points[points.length - 1];
      const length = Math.hypot(x - last.x, y - last.y);
      if (impact && impacts === 2) {
        done = true;
        return;
      }
      if (last.distance + length >= limit) {
        const fraction = (limit - last.distance) / length;
        points.push({ x: last.x + (x - last.x) * fraction,
          y: last.y + (y - last.y) * fraction, distance: limit });
        done = true;
        return;
      }
      if (length > 0) points.push({ x, y, distance: last.distance + length });
      if (impact && ++impacts === 2) {
        limit = Math.min(limit, last.distance + length + previewSettings.exitLength);
      }
    }

    for (let i = 0; i < previewSettings.maxSteps && !done; i++) {
      if (advance(copy, level, trace) !== "moving") break;
    }
    return points;
  }

  MiniGolf.physics = { step, maxSpeed, launch, height, advance, predict };
})();
