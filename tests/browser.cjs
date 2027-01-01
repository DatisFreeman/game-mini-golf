const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { mkdtempSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const fs = require("node:fs/promises");
const { createServer } = require("node:http");
const { pathToFileURL } = require("node:url");
const { resolve } = require("node:path");
const routes = require("./routes.cjs");
const root = resolve(__dirname, "..");
const profile = mkdtempSync(join(tmpdir(), "minigolf-profile-"));
const chrome = spawn(process.env.CHROME_BIN || "google-chrome", ["--headless", "--disable-gpu",
  "--disable-background-networking", "--no-first-run",
  "--user-data-dir=" + profile, "--remote-debugging-pipe"], {
  stdio: ["ignore","ignore","ignore","pipe","pipe"]
});
chrome.once("error", (error) => {
  console.error(error.message);
  process.exit(1);
});
const pending = new Map(), exceptions = [];
let id = 0, sessionId, buffer = "";
chrome.stdio[4].on("data", data => {
  buffer += data;
  const messages = buffer.split("\0");
  buffer = messages.pop();
  for (const raw of messages) {
    const message = JSON.parse(raw);
    const callback = pending.get(message.id);
    if (callback) {
      pending.delete(message.id);
      if (message.error) callback.reject(Error(JSON.stringify(message.error)));
      else callback.resolve(message.result);
    }
    if (message.method === "Runtime.exceptionThrown") exceptions.push(message.params.exceptionDetails);
  }
});
function send(method, params = {}, browser = false) {
  return new Promise((resolve, reject) => {
    pending.set(++id, {resolve,reject});
    chrome.stdio[3].write(JSON.stringify({id,method,params,sessionId:browser?undefined:sessionId})+"\0");
  });
}
async function evaluate(expression) {
  const result = await send("Runtime.evaluate",{expression,returnByValue:true});
  if (result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails));
  return result.result.value;
}
const pause = ms => new Promise(resolve => setTimeout(resolve,ms));
async function until(expression) {
  for (let i=0; i<175; i++) {
    if (await evaluate(expression)) return;
    await pause(25);
  }
  throw Error("Timed out: " + expression + " " + JSON.stringify(await evaluate("({level:__game.levelIndex,state:__game.state,ball:__game.ball,strokes:__game.strokes,trace:window.inputTrace?.slice(-20)})")));
}
let staleInputRequests = 0;
const server = createServer(async (req,res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  const path = url.pathname.match(/^\/game-mini-golf\/(index\.html|styles\.css|js\/[a-z]+\.js)?$/)?.[1] ||
    (url.pathname === "/game-mini-golf/" ? "" : undefined);
  try {
    assert(path !== undefined && !path.includes(".."));
    const file = path || "index.html";
    if (file === "js/input.js" && !url.search) {
      staleInputRequests++;
      res.setHeader("Content-Type","text/javascript");
      res.setHeader("Cache-Control","max-age=3600");
      res.end('throw Error("Stale unversioned input loaded");');
      return;
    }
    res.setHeader("Content-Type", {"html":"text/html","css":"text/css","js":"text/javascript"}[file.split(".").pop()]);
    res.end(await fs.readFile(resolve(root,file)));
  } catch { res.statusCode=404; res.end(); }
});
async function metrics(width,height,deviceScaleFactor,mobile) {
  await send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor,mobile});
  await until(`innerWidth === ${width} && innerHeight === ${height} &&
    __view().width === document.querySelector("canvas").getBoundingClientRect().width`);
}
async function origin() {
  return evaluate(`(() => {
    const canvas = document.querySelector("canvas");
    const r = canvas.getBoundingClientRect();
    const v = __view();
    return { x:r.left+v.left+300*v.scale, y:r.top+v.top+260*v.scale,
      full:Math.max(50, Math.min(110, Math.min(v.width, v.height) * 0.24)) };
  })()`);
}
const mouse = (type,x,y) => send("Input.dispatchMouseEvent",{type,x,y,
  button:"left",buttons:type==="mouseReleased"?0:1,clickCount:type==="mouseMoved"?0:1});
const touch = (type,points=[]) => send("Input.dispatchTouchEvent",{type,touchPoints:points});
async function guide() {
  return evaluate(`(() => {
    const c=document.querySelector("canvas"),v=__view(),sx=c.width/v.width,sy=c.height/v.height;
    const a=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
    let arrow=0,dots=0,inside=0,nearestArrow=Infinity;
    for(let i=0;i<a.length;i+=4) {
      const r=a[i],g=a[i+1],b=a[i+2];
      const gold=r>225&&g>200&&b>120&&b<160, pale=r>170&&r<219&&g>210&&b>175&&b<231;
      if(gold) arrow++;
      if(pale) dots++;
      if(gold||pale) {
        const pos=i/4,x=(pos%c.width/sx-v.left)/v.scale,y=(Math.floor(pos/c.width)/sy-v.top)/v.scale;
        if(gold) nearestArrow=Math.min(nearestArrow,Math.hypot(x-__game.ball.x,y-__game.ball.y));
        if(__game.level.obstacles.some(q=>x>q.x+2&&y>q.y+2&&x<q.x+q.width-2&&y<q.y+q.height-2)) inside++;
      }
    }
    return {arrow,dots,inside,nearestArrow};
  })()`);
}
async function shoot(angle,power,useTouch,checkGuide=false) {
  const c=await origin(), a=angle*Math.PI/180, dead=useTouch?9:5;
  const distance=dead+power/100*(c.full-dead);
  const x=c.x-Math.cos(a)*distance,y=c.y-Math.sin(a)*distance;
  if (useTouch) {
    await touch("touchStart",[{x:c.x,y:c.y,id:1}]);
    await touch("touchMove",[{x,y,id:1}]);
  } else {
    await send("Input.dispatchMouseEvent",{type:"mouseMoved",x:c.x,y:c.y,buttons:0});
    await mouse("mousePressed",c.x,c.y);
    await mouse("mouseMoved",x,y);
  }
  await until("__game.state==='aiming' && document.querySelector('#power').value>0");
  if(checkGuide) {
    const {arrow,dots,inside}=await guide();
    assert(arrow>0&&dots>0&&inside===0, JSON.stringify({arrow,dots,inside}));
  }
  if(useTouch) await touch("touchEnd");
  else await mouse("mouseReleased",x,y);
  await until("__game.state!=='aiming'");
}
async function click(id, useTouch=false){
  const c=await evaluate(`(() => {const e=document.getElementById(${JSON.stringify(id)});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
  if(useTouch){
    const target = await evaluate(`document.elementFromPoint(${c.x},${c.y})?.id`);
    assert.equal(target, id);
    await touch("touchStart",[{x:c.x,y:c.y,id:1}]);
    await pause(70);
    await touch("touchEnd");
  } else {
    await send("Input.dispatchMouseEvent",{type:"mouseMoved",x:c.x,y:c.y,buttons:0});
    await mouse("mousePressed",c.x,c.y);
    await mouse("mouseReleased",c.x,c.y);
  }
}
async function checkCancellation() {
  await evaluate(`window.inputTrace = [];
    for (const type of ["pointerdown","pointermove","pointerup","pointercancel","gotpointercapture","lostpointercapture","blur","resize"]) {
      window.addEventListener(type,e=>inputTrace.push([type,e.pointerId,e.button,e.buttons,e.target.id]),true);
    }
    new ResizeObserver(entries=>inputTrace.push(["observer",entries[0].contentRect.height])).observe(document.querySelector("canvas"));
  `);
  async function begin() {
    const c=await origin();
    await send("Input.dispatchMouseEvent",{type:"mouseMoved",x:c.x,y:c.y,buttons:0});
    await mouse("mousePressed",c.x,c.y);
    await until("document.querySelector('#status').textContent==='Release here to cancel.'");
    await mouse("mouseMoved",c.x+50,c.y);
    await until("__game.aim?.power > 0 && document.querySelector('#power').value>0");
    return c;
  }
  async function clean() {
    await until("__game.state==='ready' && !__game.dragOrigin && !__game.aim && __game.strokes===0 && document.querySelector('#power').value===0");
  }

  let c=await begin();
  await mouse("mouseMoved",c.x+1,c.y);
  await until("document.querySelector('#status').textContent==='Release here to cancel.'");
  await mouse("mouseMoved",c.x+48,c.y+5);
  await until("__game.aim?.power>0");
  await mouse("mouseMoved",c.x,c.y);
  await mouse("mouseReleased",c.x,c.y);
  await clean();

  c=await begin();
  await send("Input.dispatchKeyEvent",{type:"keyDown",key:"Escape",code:"Escape",windowsVirtualKeyCode:27});
  await send("Input.dispatchKeyEvent",{type:"keyUp",key:"Escape",code:"Escape"});
  await mouse("mouseReleased",c.x+50,c.y);
  await clean();

  c=await begin();
  await send("Input.dispatchMouseEvent",{type:"mousePressed",x:c.x+50,y:c.y,button:"right",buttons:3,clickCount:1});
  await send("Input.dispatchMouseEvent",{type:"mouseReleased",x:c.x+50,y:c.y,button:"right",buttons:1,clickCount:1});
  await mouse("mouseReleased",c.x+50,c.y);
  await clean();
  assert(await evaluate(`(() => {
    const menu=()=>new MouseEvent("contextmenu",{bubbles:true,cancelable:true});
    return !document.querySelector("canvas").dispatchEvent(menu()) &&
      document.querySelector("#restart").dispatchEvent(menu());
  })()`));

  await evaluate(`window.addEventListener("pointerdown",e=>window.testPointerId=e.pointerId,true)`);
  c=await begin();
  await evaluate(`document.querySelector("canvas").releasePointerCapture(window.testPointerId)`);
  await mouse("mouseMoved",c.x+52,c.y);
  await mouse("mouseReleased",c.x+52,c.y);
  await clean();

  for (const interruption of [`window.dispatchEvent(new Event("blur"))`,
    `document.dispatchEvent(new Event("visibilitychange"))`]) {
    c=await begin();
    await evaluate(interruption);
    await mouse("mouseReleased",c.x+50,c.y);
    await clean();
  }
  c=await begin();
  await metrics(850,420,1,false);
  await mouse("mouseReleased",c.x+50,c.y);
  await clean();
  await metrics(960,800,1,false);
  c=await begin();
  await evaluate("document.querySelector('#restart').click()");
  await mouse("mouseReleased",c.x+50,c.y);
  await clean();

  // Capture allows a valid drag to continue into the page padding.
  c=await begin();
  const outside=await evaluate("document.querySelector('canvas').getBoundingClientRect().bottom+2");
  await mouse("mouseMoved",c.x,outside);
  await until("__game.aim?.power===1");
  const aim=await evaluate("__game.aim");
  const launch=await evaluate("MiniGolf.physics.maxSpeed");
  await mouse("mouseReleased",c.x,outside);
  await until("__game.state==='moving' && __game.strokes===1 && !__game.dragOrigin");
  const ball=await evaluate("__game.ball");
  assert(Math.abs(ball.vx*aim.y-ball.vy*aim.x)<1e-8);
  assert(Math.hypot(ball.vx,ball.vy)<=launch && Math.hypot(ball.vx,ball.vy)>launch-50);
  await evaluate("document.querySelector('#restart').click()");
  await clean();

  await send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:3});
  await metrics(390,750,3,true);
  c=await origin();
  const first={x:c.x,y:c.y,id:1};
  const moved={x:c.x+45,y:c.y,id:1};
  const second={x:c.x-15,y:c.y-20,id:2};
  await touch("touchStart",[first]);
  await touch("touchMove",[moved]);
  await until("__game.aim?.power>0");
  await touch("touchStart",[moved,second]);
  await clean();
  await touch("touchEnd");
  await clean();
  await touch("touchStart",[first]);
  await touch("touchMove",[{x:c.x+c.full+1,y:c.y,id:1}]);
  await until("__game.aim?.power===1");
  await touch("touchCancel");
  await clean();
  await send("Emulation.setTouchEmulationEnabled",{enabled:false});
  await metrics(960,800,1,false);
  console.log("PASS floating drag, origin cancellation, Escape, right click, capture loss, blur, visibility, resize, outside release, second touch and touch cancellation");
}

async function checkOffBallTouch() {
  const cases = [
    ["center from tee", 300, 400, 300, 650],
    ["center with ball in corner", 300, 400, 12, 12],
    ["far side from tee", 75, 265, 300, 650],
    ["top-left", 5, 5, 588, 788],
    ["top-right", 595, 5, 12, 788],
    ["bottom-left", 5, 795, 588, 12],
    ["bottom-right", 595, 795, 12, 12],
    ["top edge", 300, 5, 300, 788],
    ["right edge", 595, 400, 12, 400],
    ["bottom edge", 300, 795, 300, 12],
    ["left edge", 5, 400, 588, 400]
  ];
  await send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:2});
  await evaluate(`window.addEventListener("pointerdown", event => {
    window.lastTouch = {type:event.pointerType, primary:event.isPrimary, target:event.target.id};
  }, true)`);
  for (const [width, height, dpr] of [[360, 640, 3], [640, 360, 2]]) {
    await metrics(width,height,dpr,true);
    for (const [name, gx, gy, bx, by] of cases) {
      const touchPoint = await evaluate(`(() => {
        __game.restart();
        Object.assign(__game.ball, { x: ${bx}, y: ${by} });
        const canvas = document.querySelector("canvas");
        const bounds = canvas.getBoundingClientRect();
        const view = __view();
        return {
          x: bounds.left + view.left + ${gx} * view.scale,
          y: bounds.top + view.top + ${gy} * view.scale,
          left: bounds.left, top: bounds.top, scale: view.scale,
          touchAction: getComputedStyle(canvas).touchAction
        };
      })()`);
      const {x,y,left,top,scale} = touchPoint;
      assert(Math.hypot(gx-bx,gy-by) * scale > 22, name + " must start beyond the old touch hit radius");
      assert.equal(touchPoint.touchAction,"none");
      assert.equal(await evaluate(`document.elementFromPoint(${x},${y})?.id`),"course");
      const length = Math.hypot(gx-bx,gy-by);
      const dx = (gx-bx)/length, dy = (gy-by)/length;
      const start = {x,y,id:1,radiusX:5,radiusY:5};
      const pulled = {...start,x:x-45*dx,y:y-45*dy};
      async function aim() {
        await touch("touchStart",[start]);
        await until("__game.state==='aiming' && !!__game.dragOrigin");
        assert.deepEqual(await evaluate("window.lastTouch"),{type:"touch",primary:true,target:"course"});
        const origin = await evaluate("__game.dragOrigin");
        assert.equal(origin.radius,9);
        assert(Math.abs(origin.x-(x-left)) < 1 && Math.abs(origin.y-(y-top)) < 1,name+" origin");
        await touch("touchMove",[pulled]);
        await until("__game.aim?.power > 0 && document.querySelector('#power').value>0");
        const aim = await evaluate("__game.aim");
        assert(aim.power>0.4 && aim.power<0.7,name+" power");
        assert(aim.x*dx+aim.y*dy>0.998,name+" direction");
        const rendered = await guide();
        assert(rendered.arrow>0 && rendered.dots>0 && rendered.nearestArrow<25,
          name+" guides anchored to ball "+JSON.stringify(rendered));
      }
      await aim();
      await touch("touchMove",[start]);
      await until("__game.aim===null && document.querySelector('#power').value===0");
      await touch("touchEnd");
      await until("__game.state==='ready' && !__game.dragOrigin");
      assert.deepEqual(await evaluate("[__game.ball.x,__game.ball.y,__game.strokes]"),[bx,by,0],name+" cancellation");
      await aim();
      await touch("touchEnd");
      await until("__game.strokes===1 && !__game.dragOrigin && !__game.aim");
      await pause(40);
      assert.deepEqual(await evaluate("[__game.state,__game.strokes]"),["moving",1],name+" release");
    }
    console.log(`PASS ${cases.length} genuine touchscreen-emulated origins at ${width} × ${height} (DPR ${dpr}), each cancelled and released once`);
    await evaluate("__game.restart()");
  }
  await send("Emulation.setTouchEmulationEnabled",{enabled:false});
  await metrics(960,800,1,false);
}

async function main() {
  const {targetId} = await send("Target.createTarget",{url:"about:blank"},true);
  ({sessionId} = await send("Target.attachToTarget",{targetId,flatten:true},true));
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Page.addScriptToEvaluateOnNewDocument",{source:`
    Object.defineProperty(window,"MiniGolf",{set(namespace){
      Object.defineProperty(namespace,"createGame",{set(factory){
        Object.defineProperty(namespace,"createGame",{value:(...args)=>window.__game=factory(...args)});
      }, configurable:true});
      Object.defineProperty(namespace,"createRenderer",{set(factory){
        Object.defineProperty(namespace,"createRenderer",{value:(...args)=>{
          const renderer=factory(...args); window.__view=renderer.getView; return renderer;
        }});
      }, configurable:true});
      Object.defineProperty(window,"MiniGolf",{value:namespace});
    }, configurable:true});
  `});
  await send("Page.navigate",{url:pathToFileURL(resolve(root,"index.html")).href});
  await until("window.__game && __view() && document.querySelector('#level').textContent==='Level 1 / 5'");
  await metrics(960,800,1,false);
  console.log("PASS direct file launch");
  await checkOffBallTouch();
  await checkCancellation();
  if (process.argv.includes("--off-ball-only")) return verifyHttp();
  const results=[];
  const touches=process.argv.includes("--touch-all");
  let touchMode;
  for(const [index,shots] of routes.entries()){
    const useTouch=touches || index===2 || index===4;
    if (touchMode !== useTouch) {
      await send("Emulation.setTouchEmulationEnabled",{enabled:useTouch,maxTouchPoints:2});
      touchMode = useTouch;
    }
    const portrait=index!==4;
    if(useTouch) await metrics(portrait?430:860,portrait?820:430,2,true);
    else await metrics(960,800,1,false);
    await until(`document.querySelector('#level').textContent==='Level ${index+1} / 5'`);
    assert.equal(await evaluate("document.querySelector('#level-name').textContent"),["Basic Course","Zigzag","Precision Shot","Bank Shot","Final Challenge"][index]);
    await evaluate("document.querySelector('#next-level').click()");
    assert.equal(await evaluate("__game.levelIndex"),index);
    if(index===1){
      await shoot(0,25,useTouch);
      await until("__game.strokes===1");
      if (useTouch) await until("__game.state==='moving'");
      await click("restart",useTouch);
      await until("__game.state==='ready' && __game.strokes===0 && __game.totalStrokes===3 && __game.ball.x===300");
      console.log("PASS unfinished restart preserves Level 1 result");
    }
    if(index===2){
      const c=await origin();
      await touch("touchStart",[{x:c.x,y:c.y,id:1}]);
      await touch("touchMove",[{x:c.x-25,y:c.y,id:1}]);
      await until("__game.state==='aiming' && __game.aim?.power>0");
      await touch("touchCancel");
      await until("__game.state==='ready' && __game.strokes===0");
    }
    for(const [shot,[angle,power]] of shots.entries()){
      await shoot(angle,power,useTouch,shot===0);
      if(index===0&&shot===0){
        await metrics(useTouch?820:860,useTouch?430:440,2,useTouch);
        assert.equal(await evaluate("__game.strokes"),1);
        await metrics(useTouch?430:960,useTouch?820:800,useTouch?2:1,useTouch);
      }
      await until("__game.state!=='moving'");
      const expected=shot===shots.length-1?"completed":"ready";
      assert.equal(await evaluate("__game.state"),expected,
        JSON.stringify(await evaluate("({level:__game.levelIndex,strokes:__game.strokes,ball:__game.ball})")));
    }
    results.push(shots.length);
    assert.deepEqual(await evaluate("__game.results"),results);
    assert.equal(await evaluate("__game.totalStrokes"),results.reduce((a,b)=>a+b,0));
    console.log(`PASS Level ${index+1} via ${useTouch?"emulated touch":"mouse"} in ${shots.length} strokes, with arrow and dots checked`);
    if(index===4) break;
    await until("!document.querySelector('#next-level').hidden && document.querySelector('#status').textContent.includes('Level complete!')");
    await click("next-level",useTouch);
    await evaluate("document.querySelector('#next-level').click(); document.querySelector('#next-level').click()");
    await until(`__game.levelIndex===${index+1} && __game.strokes===0`);
    assert.equal(await evaluate("__game.ball.x===__game.level.start.x && !__game.aim && !__game.ball.hopTime"),true);
  }
  await until("!document.querySelector('.results').hidden");
  assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('#results-list dd'), el=>el.textContent)"),results.map(n=>n+" strokes"));
  assert.equal(await evaluate("document.querySelector('#final-total').textContent"),"21");
  await click("play-again",true);
  await until("document.querySelector('.results').hidden && __game.results.length===0 && __game.totalStrokes===0 && __game.levelIndex===0 && __game.strokes===0");
  console.log("PASS final results, total, duplicate-click protection, and Play Again");
  await verifyHttp();
}
async function verifyHttp() {
  await new Promise((resolve,reject)=>server.listen(0,"127.0.0.1",resolve).once("error",reject));
  const address = `http://127.0.0.1:${server.address().port}/game-mini-golf/`;
  await send("Page.navigate",{url:address});
  await until("window.__game && __game.strokes===0 && document.querySelector('#level').textContent==='Level 1 / 5'");
  async function checkOldCache() {
    const cached = await send("Runtime.evaluate", {
      expression: 'fetch("js/input.js").then(response => response.text())',
      awaitPromise:true, returnByValue:true
    });
    assert.match(cached.result.value, /Stale unversioned input/);
    assert.equal(staleInputRequests,1);
  }
  await checkOldCache();
  await send("Page.navigate",{url:address+"index.html?v=touch-origin-2"});
  await until("window.__game && __game.strokes===0 && document.querySelector('#level').textContent==='Level 1 / 5'");
  const inputs = await evaluate(`performance.getEntriesByType("resource")
    .map(entry => new URL(entry.name)).filter(url => url.pathname.endsWith("/js/input.js"))
    .map(url => url.search)`);
  assert.deepEqual(inputs,["?v=touch-origin-2"]);
  await checkOldCache(); // The second fetch should still be served from the browser cache.
  assert.equal(exceptions.length,0);
  console.log("PASS local HTTP subdirectory loads versioned input with the stale URL already cached");
}
const timeout = setTimeout(()=>{ console.error("Harness timed out"); chrome.kill(); process.exit(1); },110000);
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{
  clearTimeout(timeout);
  server.close();
  const closed = new Promise((resolve) => chrome.once("close", resolve));
  chrome.kill();
  return closed.then(() => fs.rm(profile, {recursive:true,force:true}));
});
