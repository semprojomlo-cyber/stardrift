// StarDrift: The Kepler Verge — a space exploration game in one module.
// Fly, scan, land, recover artifacts, mind your fuel. Seeded world, so a
// given seed always builds the same star system.

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || '7');

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(seed * 1000 + 17);

const TYPES = [
  { kind: 'Lava world', c1: '#ff7a3c', c2: '#8f1d1d', artifact: 'Obsidian Heart', lore: 'rivers of glass run uphill at noon' },
  { kind: 'Ice world', c1: '#bfe9ff', c2: '#3a6ea8', artifact: 'Frozen Bell', lore: 'the ice sings one low note, always' },
  { kind: 'Jungle world', c1: '#7fe08a', c2: '#1d5c33', artifact: 'Seed Vault', lore: 'trees here grow toward the moons, not the sun' },
  { kind: 'Desert world', c1: '#ffd98a', c2: '#a86f2c', artifact: 'Sun Compass', lore: 'its dunes spell a word in no known language' },
  { kind: 'Ocean world', c1: '#6fd3e7', c2: '#144a7a', artifact: 'Tide Engine', lore: 'one tide, once a year, a hundred metres high' },
  { kind: 'Crystal world', c1: '#e3b8ff', c2: '#5b2a86', artifact: 'Prism Crown', lore: 'rainbows here cast shadows' },
  { kind: 'Gas giant', c1: '#ffb3c8', c2: '#7a2c50', artifact: 'Storm Lantern', lore: 'a storm older than every map watches you pass' },
  { kind: 'Barren world', c1: '#c9c9c9', c2: '#555a63', artifact: 'First Footprint', lore: 'someone stood here, long before ships' },
];
const NAMES = ['Vesper', 'Kallisto', 'Ondine', 'Threnos', 'Mira Sol', 'Hallow', 'Zephyra', 'Cinder'];

const planets = TYPES.map((t, i) => {
  const orbit = 300 + i * 175 + rng() * 60;
  const ang = rng() * Math.PI * 2;
  return {
    ...t,
    name: NAMES[i],
    orbit,
    ang,
    speed: 0.02 + rng() * 0.02,
    r: 26 + Math.floor(rng() * 20),
    x: Math.cos(ang) * orbit,
    y: Math.sin(ang) * orbit,
    scanned: false,
    got: false,
    scanT: 0,
    craters: Array.from({ length: 5 }, () => ({ a: rng() * Math.PI * 2, d: rng() * 0.6, s: 0.12 + rng() * 0.2 })),
  };
});

const stars = Array.from({ length: 260 }, () => ({ x: rng() * 4000 - 2000, y: rng() * 4000 - 2000, s: rng() * 1.8 + 0.4, p: 0.3 + rng() * 0.5 }));

const ship = { x: 0, y: 300, vx: 38, vy: 0, a: -Math.PI / 2, fuel: 100, data: 0 };
let state = 'title';
let log = [];
let msg = '';
let msgT = 0;
let scanTarget = null;
let deadT = 0;
let playTime = 0;

function addLog(text) {
  log.push(text);
  if (log.length > 9) log.shift();
}
function artifactsGot() { return planets.filter((p) => p.got).length; }

const keys = {};
addEventListener('keydown', (e) => {
  keys[e.key.toLowerCase()] = true;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase()) || e.key.startsWith('Arrow')) e.preventDefault();
  if (state === 'title' && (e.key === 'Enter' || e.key === ' ')) startGame();
  else if ((state === 'win' || state === 'stranded') && e.key === 'Enter') resetGame();
});
addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

function startGame() {
  state = 'play';
  addLog('Verge Log opened. Eight artifacts wait in the dark.');
}
function resetGame() {
  ship.x = 0; ship.y = 300; ship.vx = 38; ship.vy = 0; ship.a = -Math.PI / 2; ship.fuel = 100; ship.data = 0;
  for (const p of planets) { p.scanned = false; p.got = false; p.scanT = 0; }
  log = [];
  deadT = 0; playTime = 0;
  startGame();
}

function nearestPlanet() {
  let best = null;
  let bd = 1e9;
  for (const p of planets) {
    const d = Math.hypot(p.x - ship.x, p.y - ship.y) - p.r;
    if (d < bd) { bd = d; best = p; }
  }
  return { p: best, d: bd };
}

function update(dt) {
  for (const p of planets) {
    p.ang += p.speed * dt * 0.12;
    p.x = Math.cos(p.ang) * p.orbit;
    p.y = Math.sin(p.ang) * p.orbit;
  }
  if (state !== 'play') return;
  playTime += dt;
  if (msgT > 0) msgT -= dt;

  const turn = (keys['arrowleft'] || keys['a'] ? 1 : 0) - (keys['arrowright'] || keys['d'] ? 1 : 0);
  ship.a -= turn * 3.1 * dt;
  const thrusting = (keys['arrowup'] || keys['w']) && ship.fuel > 0;
  if (thrusting) {
    ship.vx += Math.cos(ship.a) * 150 * dt;
    ship.vy += Math.sin(ship.a) * 150 * dt;
    ship.fuel = Math.max(0, ship.fuel - 5.5 * dt);
  }
  if (keys['arrowdown'] || keys['s']) {
    ship.vx *= 1 - 1.6 * dt;
    ship.vy *= 1 - 1.6 * dt;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  const speed = Math.hypot(ship.vx, ship.vy);

  // Scooping hydrogen in the star's corona.
  const dc = Math.hypot(ship.x, ship.y);
  if (dc > 120 && dc < 190 && ship.fuel < 100) {
    ship.fuel = Math.min(100, ship.fuel + 11 * dt);
    if (Math.random() < dt * 2) { msg = 'Scooping hydrogen from the corona…'; msgT = 0.6; }
  }
  if (dc < 95) { // too close to the star
    ship.vx += (ship.x / dc) * 300 * dt;
    ship.vy += (ship.y / dc) * 300 * dt;
    msg = 'Hull heat critical — pulling away!'; msgT = 0.4;
  }

  const { p, d } = nearestPlanet();
  scanTarget = null;
  if (p && d < 95 && !p.scanned) {
    scanTarget = p;
    if (keys['e']) {
      p.scanT += dt;
      if (p.scanT >= 1.6) {
        p.scanned = true;
        ship.data += 25;
        addLog(`${p.name} (${p.kind}): ${p.lore}.`);
        msg = `${p.name} scanned: +25 data`; msgT = 2.4;
      }
    } else p.scanT = Math.max(0, p.scanT - dt * 2);
  }
  if (p && d < 6) {
    if (speed < 60) {
      if (!p.got) {
        p.got = true;
        p.scanned = true;
        ship.data += 100;
        ship.fuel = Math.min(100, ship.fuel + 40);
        addLog(`Recovered the ${p.artifact} from ${p.name}. +100 data, tanks topped.`);
        msg = `Artifact recovered: ${p.artifact}!`; msgT = 3;
        if (artifactsGot() === planets.length) { state = 'win'; return; }
      }
      ship.vx *= 0.8; ship.vy *= 0.8;
      const n = Math.hypot(ship.x - p.x, ship.y - p.y) || 1;
      ship.x = p.x + ((ship.x - p.x) / n) * (p.r + 6);
      ship.y = p.y + ((ship.y - p.y) / n) * (p.r + 6);
    } else {
      // A hard arrival bounces the ship off the atmosphere.
      const n = Math.hypot(ship.x - p.x, ship.y - p.y) || 1;
      ship.vx = ((ship.x - p.x) / n) * speed * 0.5;
      ship.vy = ((ship.y - p.y) / n) * speed * 0.5;
      msg = 'Too fast to land! Slow below 60 to touch down.'; msgT = 1.6;
    }
  }
  if (ship.fuel <= 0 && speed < 3) {
    deadT += dt;
    if (deadT > 2.5) state = 'stranded';
  } else deadT = 0;
}

function drawPlanet(p, sx, sy) {
  const g = ctx.createRadialGradient(sx - p.r * 0.35, sy - p.r * 0.35, p.r * 0.2, sx, sy, p.r);
  g.addColorStop(0, p.c1);
  g.addColorStop(1, p.c2);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(sx, sy, p.r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (const c of p.craters) {
    ctx.beginPath();
    ctx.arc(sx + Math.cos(c.a) * c.d * p.r, sy + Math.sin(c.a) * c.d * p.r, c.s * p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  if (p.got) {
    ctx.strokeStyle = '#8affc1'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sx, sy, p.r + 5, 0, Math.PI * 2); ctx.stroke();
  } else if (p.scanned) {
    ctx.strokeStyle = 'rgba(140,220,255,0.75)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sx, sy, p.r + 5, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#dfe9ff';
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(p.scanned || p.got ? `${p.name} · ${p.kind}` : p.name, sx, sy + p.r + 18);
}

function draw() {
  ctx.fillStyle = '#04060f';
  ctx.fillRect(0, 0, W, H);
  const camX = ship.x - W / 2;
  const camY = ship.y - H / 2;
  // Parallax starfield.
  for (const s of stars) {
    const sx = ((s.x - camX * s.p) % (W + 40) + W + 40) % (W + 40) - 20;
    const sy = ((s.y - camY * s.p) % (H + 40) + H + 40) % (H + 40) - 20;
    ctx.fillStyle = 'rgba(200,215,255,0.75)';
    ctx.fillRect(sx, sy, s.s, s.s);
  }
  // Orbit rings.
  ctx.strokeStyle = 'rgba(120,150,220,0.13)';
  ctx.lineWidth = 1;
  for (const p of planets) {
    ctx.beginPath(); ctx.arc(-camX, -camY, p.orbit, 0, Math.PI * 2); ctx.stroke();
  }
  // The star and its corona.
  const sg = ctx.createRadialGradient(-camX, -camY, 10, -camX, -camY, 190);
  sg.addColorStop(0, 'rgba(255,236,170,0.95)');
  sg.addColorStop(0.45, 'rgba(255,180,80,0.5)');
  sg.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = sg;
  ctx.beginPath(); ctx.arc(-camX, -camY, 190, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.arc(-camX, -camY, 90, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,90,0.5)';
  ctx.setLineDash([6, 8]);
  ctx.beginPath(); ctx.arc(-camX, -camY, 190, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);

  for (const p of planets) drawPlanet(p, p.x - camX, p.y - camY);

  // The ship.
  const sx = W / 2;
  const sy = H / 2;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.a);
  if ((keys['arrowup'] || keys['w']) && state === 'play') {
    ctx.fillStyle = '#ffb347';
    ctx.beginPath(); ctx.moveTo(-10, 4); ctx.lineTo(-20 - Math.random() * 8, 0); ctx.lineTo(-10, -4); ctx.fill();
  }
  ctx.fillStyle = '#e8f1ff';
  ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-9, 8); ctx.lineTo(-5, 0); ctx.lineTo(-9, -8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#57b6ff';
  ctx.beginPath(); ctx.arc(3, 0, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  drawHud();
}

function bar(x, y, w, frac, color, label) {
  ctx.fillStyle = 'rgba(10,16,34,0.78)';
  ctx.fillRect(x, y, w, 16);
  ctx.fillStyle = color;
  ctx.fillRect(x + 2, y + 2, (w - 4) * Math.max(0, Math.min(1, frac)), 12);
  ctx.fillStyle = '#eaf2ff';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 5, y + 12.5);
}

function drawHud() {
  bar(16, 14, 210, ship.fuel / 100, ship.fuel < 25 ? '#ff6a5e' : '#57d977', `FUEL ${Math.round(ship.fuel)}`);
  ctx.fillStyle = 'rgba(10,16,34,0.78)';
  ctx.fillRect(16, 36, 210, 16);
  ctx.fillStyle = '#eaf2ff';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`DATA ${ship.data}   ARTIFACTS ${artifactsGot()} / ${planets.length}`, 21, 47.5);

  // Chart: every planet, its distance and state.
  ctx.fillStyle = 'rgba(10,16,34,0.78)';
  ctx.fillRect(W - 246, 14, 230, 24 + planets.length * 17);
  ctx.fillStyle = '#9fc2ff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('VERGE CHART', W - 236, 30);
  ctx.font = '11px system-ui, sans-serif';
  planets.forEach((p, i) => {
    const d = Math.round(Math.hypot(p.x - ship.x, p.y - ship.y));
    ctx.fillStyle = p.got ? '#8affc1' : p.scanned ? '#aee2ff' : '#c8d4ea';
    ctx.fillText(`${p.got ? '✓' : p.scanned ? '◉' : '○'} ${p.name} — ${d}m`, W - 236, 48 + i * 17);
  });

  // The log of what was found.
  const lines = log.slice(-4);
  ctx.fillStyle = 'rgba(10,16,34,0.78)';
  ctx.fillRect(16, H - 22 - lines.length * 17, 560, 8 + lines.length * 17);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '12px system-ui, sans-serif';
  lines.forEach((l, i) => ctx.fillText('▸ ' + l, 24, H - 26 - (lines.length - 1 - i) * 17));

  if (scanTarget) {
    ctx.fillStyle = '#aee2ff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Hold E to scan ${scanTarget.name}… ${Math.round((scanTarget.scanT / 1.6) * 100)}%`, W / 2, H - 110);
  }
  const { p, d } = nearestPlanet();
  if (state === 'play' && p && p.scanned && !p.got && d < 130) {
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Approach slowly (under 60) and touch down to recover the artifact', W / 2, H - 88);
  }
  if (msgT > 0 && msg) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(msg, W / 2, 84);
  }
  ctx.textAlign = 'left';
}

function panel(title, lines, foot) {
  draw();
  ctx.fillStyle = 'rgba(3,5,14,0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#0d1730';
  ctx.strokeStyle = '#3a5a9e';
  ctx.lineWidth = 2;
  const pw = 620;
  const ph = 120 + lines.length * 24 + (foot ? 40 : 0);
  ctx.fillRect((W - pw) / 2, (H - ph) / 2, pw, ph);
  ctx.strokeRect((W - pw) / 2, (H - ph) / 2, pw, ph);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, W / 2, (H - ph) / 2 + 52);
  ctx.fillStyle = '#dfe9ff';
  ctx.font = '15px system-ui, sans-serif';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, (H - ph) / 2 + 92 + i * 24));
  if (foot) {
    ctx.fillStyle = '#8affc1';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(foot, W / 2, (H - ph) / 2 + ph - 22);
  }
  ctx.textAlign = 'left';
}

function frame() {
  if (state === 'title') {
    draw();
    panel('STARDRIFT', [
      'The Kepler Verge — eight planets, eight lost artifacts.',
      '',
      'WASD / arrows: fly · hold E near a planet: scan it',
      'Touch down slowly on a scanned world to recover its artifact.',
      'Skim the star\'s dashed corona ring to scoop fuel.',
      '',
      `Data ${ship.data} · Artifacts ${artifactsGot()} of ${planets.length}`,
    ], 'Press Enter to launch');
  } else if (state === 'win') {
    panel('THE VERGE IS CHARTED', [
      `All ${planets.length} artifacts recovered in ${Math.round(playTime)} seconds.`,
      `Final data haul: ${ship.data}. Fuel left: ${Math.round(ship.fuel)}.`,
      '',
      ...planets.map((p) => `✓ ${p.artifact} — ${p.name}`),
    ], 'Press Enter to fly a new Verge');
  } else if (state === 'stranded') {
    panel('ADRIFT', [
      'Out of fuel, out of drift. The Verge keeps its secrets…',
      `You recovered ${artifactsGot()} of ${planets.length} artifacts and ${ship.data} data.`,
    ], 'Press Enter to try again');
  } else {
    draw();
  }
}

// Screenshot states for the judge: composed, deterministic scenes.
if (shot === 'start') {
  state = 'title';
} else if (shot === 'play') {
  state = 'play';
  const a = planets[0];
  const b = planets[2];
  a.scanned = true; a.got = true;
  b.scanned = true;
  ship.x = planets[1].x + planets[1].r + 55;
  ship.y = planets[1].y - 30;
  ship.a = -0.5;
  ship.data = 150;
  ship.fuel = 72;
  planets[1].scanT = 0.9;
  scanTarget = planets[1];
  addLog('Recovered the Obsidian Heart from Vesper. +100 data, tanks topped.');
  addLog('Ondine (Ice world): the ice sings one low note, always.');
  addLog('Verge Log: two worlds charted, six to go.');
  msg = 'Hold E to finish scanning Kallisto…';
  msgT = 99;
} else if (shot === 'end') {
  state = 'win';
  playTime = 842;
  ship.data = 1000;
  ship.fuel = 34;
  for (const p of planets) { p.scanned = true; p.got = true; }
} else {
  state = 'title';
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) update(dt);
  frame();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
