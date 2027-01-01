"use strict";

(() => {
  const cup = {
    radius: 22,
    overlap: { contact: 0.10, support: 0.42, capture: 0.66, farRim: 0.755, deep: 0.94 },
    captureSpeed: 180, fullRimSpeed: 245, fastBlendSpeed: 350, fastSpeed: 430,
    slow: { turnRate: 14, settleSpeed: 34 },
    mediumSide: { deflection: 0.24, loss: 0.20 },
    fastSide: { deflection: 0.10, loss: 0.12 },
    mediumHop: { radial: -0.43, tangential: 0.43, height: 8, duration: 0.16 },
    fastHop: { radial: 0.51, tangential: 0.62, height: 13, duration: 0.17 }
  };

  function course(number, name, start, hole, obstacles) {
    return { number, name, width: 600, height: 800, ballRadius: 12,
      start, hole: { ...cup, ...hole }, obstacles };
  }

  window.MiniGolf = {
    levels: [
      course(1, "Basic Course", { x: 300, y: 650 }, { x: 300, y: 120 }, [
        { x: 180, y: 350, width: 240, height: 80 }
      ]),
      course(2, "Zigzag", { x: 300, y: 690 }, { x: 300, y: 110 }, [
        { x: 0, y: 500, width: 410, height: 45 },
        { x: 190, y: 285, width: 410, height: 45 }
      ]),
      course(3, "Precision Shot", { x: 190, y: 670 }, { x: 410, y: 135 }, [
        { x: 0, y: 320, width: 269, height: 175 },
        { x: 331, y: 320, width: 269, height: 175 }
      ]),
      course(4, "Bank Shot", { x: 305, y: 680 }, { x: 300, y: 295 }, [
        { x: 190, y: 180, width: 35, height: 240 },
        { x: 375, y: 180, width: 35, height: 240 },
        { x: 190, y: 420, width: 220, height: 35 }
      ]),
      course(5, "Final Challenge", { x: 330, y: 700 }, { x: 345, y: 80 }, [
        { x: 0, y: 550, width: 425, height: 48 },
        { x: 150, y: 360, width: 450, height: 50 },
        { x: 0, y: 180, width: 470, height: 45 }
      ])
    ]
  };
})();
