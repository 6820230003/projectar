// AR Color Mixer — จุดเริ่มต้นของแอป: เปิดกล้อง/Marker + ต่อ UI กับเกม
import * as THREE from 'three';
import { Game, COLORS, CHALLENGES, label } from './game.js';
import { loadRig } from './rig.js';

const MODEL_URL = './assets/model/blender_model.glb';
const TARGET_URL = './assets/marker/targets.mind';

const $ = (id) => document.getElementById(id);
const el = {
  container: $('ar-container'), start: $('start'), startMsg: $('start-msg'), end: $('end'),
  top: $('hud-top'), bottom: $('hud-bottom'), hint: $('scan-hint'), toast: $('toast'),
  swatch: $('target-swatch'), cno: $('challenge-no'), ctext: $('challenge-text'), dots: $('dots'),
  banner: $('banner'), slots: [$('slot-0'), $('slot-1')], colors: [...document.querySelectorAll('.color')],
  main: $('btn-main'), reset: $('btn-reset'),
};

const game = new Game();
let rig = null;
let isAR = false;
let tracking = false;

// ท่าของโมเดลบนการ์ด: 'upright' = ตั้งตรงตามหน้าการ์ด (การ์ดตั้งบนจอ/ผนัง), 'flat' = ลุกขึ้นจากการ์ดที่วางราบบนโต๊ะ
let orient = 'upright';
try { orient = localStorage.getItem('arcm-orient') === 'flat' ? 'flat' : 'upright'; } catch { /* ไม่เป็นไร */ }
const orientParam = new URLSearchParams(location.search).get('orient');
if (orientParam === 'flat' || orientParam === 'upright') orient = orientParam;

function applyOrient() {
  if (!rig || !isAR) return;
  if (orient === 'flat') {
    rig.root.rotation.set(Math.PI / 2, 0, 0);   // แกน Y ของโมเดล → แกน Z ของการ์ด (พุ่งออกจากโต๊ะ)
    rig.root.position.set(0, 0, 0);
  } else {
    rig.root.rotation.set(0, 0, 0);             // แกน Y ของโมเดล → แกน Y ของการ์ด (ขึ้นด้านบนของการ์ด)
    rig.root.position.set(0, -0.3, 0.1);
  }
  $('btn-orient').textContent = orient === 'flat' ? 'ท่าโมเดล: วางราบ' : 'ท่าโมเดล: ตั้งตรง';
}

// ---------------------------------------------------------------- UI
let toastTimer = 0;
function toast(msg, ms = 2200) {
  el.toast.textContent = msg;
  el.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.add('hidden'), ms);
}

function banner(kind, html) {
  if (!html) { el.banner.classList.add('hidden'); return; }
  el.banner.className = `banner ${kind}`;
  el.banner.innerHTML = html;
}

function render() {
  const ch = game.challenge;
  const tgt = COLORS[ch.target];
  el.swatch.style.background = tgt.css;
  el.cno.textContent = `โจทย์ที่ ${game.index + 1}/${game.total}`;
  el.ctext.textContent = `ผสมให้ได้ สี${tgt.name}`;
  el.dots.innerHTML = CHALLENGES.map((_, i) =>
    `<i class="${i < game.index || (i === game.index && game.phase === 'success') ? 'done' : i === game.index ? 'now' : ''}"></i>`).join('');

  // ช่องส่วนผสม
  el.slots.forEach((s, i) => {
    const id = game.picked[i];
    s.textContent = id ? COLORS[id].name : '?';
    s.classList.toggle('filled', !!id);
    s.style.background = id ? COLORS[id].css : '';
  });
  el.colors.forEach((b) => {
    b.classList.toggle('on', game.picked.includes(b.dataset.color));
    b.disabled = game.phase !== 'choose';
  });

  // ปุ่มหลัก + แบนเนอร์
  const m = el.main;
  m.className = 'btn primary';
  m.disabled = false;
  const r = game.result;
  switch (game.phase) {
    case 'choose':
      m.textContent = 'ปั่น!';
      m.classList.add('blend');
      m.disabled = !game.canBlend();
      banner(game.hint() ? 'info' : '', game.hint() ? `💡 คำใบ้: ใช้ ${game.hint()}` : '');
      break;
    case 'blending':
      m.textContent = 'กำลังปั่น…';
      m.classList.add('blend');
      m.disabled = true;
      banner('', '');
      break;
    case 'success':
      m.textContent = game.isLast ? 'ดูผลรวม ★' : 'โจทย์ถัดไป ▶';
      m.classList.add('next');
      banner('ok', `สำเร็จ! ได้สี${COLORS[r.id].name}<small>${label(r.parts)} = ${COLORS[r.id].name}</small>`);
      break;
    case 'fail':
      m.textContent = 'ลองใหม่';
      banner('bad', `ยังไม่ใช่! ได้สี${r.id ? COLORS[r.id].name : '?'} แต่โจทย์ต้องการสี${tgt.name}` +
        `<small>${game.hint() ? `💡 คำใบ้: ใช้ ${game.hint()}` : 'ลองเปลี่ยนแม่สีที่เลือกดูนะ'}</small>`);
      break;
  }
  el.reset.disabled = !(game.phase === 'choose' || game.phase === 'fail');
}

function syncRig() { rig && rig.setLayers(game.picked); }

function showEnd() {
  el.top.classList.add('hidden');
  el.bottom.classList.add('hidden');
  el.hint.classList.add('hidden');
  $('btn-orient').classList.add('hidden');
  const s = game.stars();
  $('stars').innerHTML = [1, 2, 3].map((i) => `<span class="${i <= s ? '' : 'off'}">★</span>`).join('');
  $('end-text').className = 'msg ok';
  $('end-text').textContent = game.mistakes === 0
    ? 'ถูกทุกข้อตั้งแต่ครั้งแรก เยี่ยมมาก!'
    : `ลองผิดไป ${game.mistakes} ครั้ง แต่ก็ทำสำเร็จทั้งหมด`;
  el.end.classList.remove('hidden');
}

// ---------------------------------------------------------------- events
el.colors.forEach((b) => b.addEventListener('click', () => {
  const res = game.toggle(b.dataset.color);
  if (!res.ok && res.reason === 'full') toast('ใส่ได้สูงสุด 2 สี กดสีที่เลือกอีกครั้งเพื่อเอาออก');
  syncRig();
  render();
}));

el.main.addEventListener('click', () => {
  switch (game.phase) {
    case 'choose': {
      const r = game.blend();
      if (!r) return;
      render();
      rig.startBlend(r.id, () => {
        const phase = game.finishBlend();
        if (phase === 'success') { rig.burst(); navigator.vibrate?.([60, 40, 60]); }
        else navigator.vibrate?.(140);
        render();
      });
      break;
    }
    case 'fail':
      game.retry(); syncRig(); render(); break;
    case 'success':
      game.next();
      if (game.phase === 'complete') { showEnd(); return; }
      syncRig(); render(); break;
  }
});

el.reset.addEventListener('click', () => { game.resetChallenge(); syncRig(); render(); toast('รีเซ็ตโถแล้ว'); });

$('btn-again').addEventListener('click', () => {
  game.startOver(); syncRig(); render();
  el.end.classList.add('hidden');
  el.top.classList.remove('hidden');
  el.bottom.classList.remove('hidden');
  if (isAR) $('btn-orient').classList.remove('hidden');
  if (isAR && !tracking) el.hint.classList.remove('hidden');
});

// ---------------------------------------------------------------- stages
function addLights(scene) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0x556677, 1.2));
  const d = new THREE.DirectionalLight(0xffffff, 1.6);
  d.position.set(1.5, 2.5, 2);
  scene.add(d);
}

async function startAR() {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('กล้องใช้ได้เฉพาะผ่าน HTTPS หรือ localhost — ดูวิธีขึ้น HTTPS ใน README.md');
  }
  const [{ MindARThree }, loadedRig] = await Promise.all([
    import('../lib/mindar/mindar-image-three.prod.js'),
    loadRig(MODEL_URL),
  ]);
  rig = loadedRig;
  isAR = true;

  const mind = new MindARThree({
    container: el.container,
    imageTargetSrc: TARGET_URL,
    uiLoading: 'no', uiScanning: 'no', uiError: 'no',
    maxTrack: 1, missTolerance: 8, warmupTolerance: 3,
  });
  const { renderer, scene, camera } = mind;
  addLights(scene);

  const anchor = mind.addAnchor(0);
  rig.root.scale.setScalar(0.6);
  anchor.group.add(rig.root);
  applyOrient();
  anchor.onTargetFound = () => { tracking = true; el.hint.classList.add('hidden'); };
  anchor.onTargetLost = () => { tracking = false; if (game.phase !== 'complete') el.hint.classList.remove('hidden'); };

  await mind.start();
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    rig.update(clock.getDelta());
    renderer.render(scene, camera);
  });
  el.hint.classList.remove('hidden');
}

async function startDemo() {
  rig = await loadRig(MODEL_URL);
  isAR = false;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x1c222c);
  el.container.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 20);
  camera.position.set(0, 0.62, 2.1);
  camera.lookAt(0, 0.45, 0);
  addLights(scene);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(0.8, 48),
    new THREE.MeshStandardMaterial({ color: 0x2c3442, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor, rig.root);

  const resize = () => {
    const w = el.container.clientWidth, h = el.container.clientHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.position.z = w / h < 0.8 ? 2.8 : 2.1;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  // ลากนิ้ว/เมาส์เพื่อหมุนดู
  let drag = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { drag = e.clientX; renderer.domElement.setPointerCapture(e.pointerId); });
  renderer.domElement.addEventListener('pointerup', () => { drag = null; });
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (drag === null) return;
    rig.root.rotation.y += (e.clientX - drag) * 0.01;
    drag = e.clientX;
  });

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    rig.update(clock.getDelta());
    renderer.render(scene, camera);
  });
}

$('btn-orient').addEventListener('click', () => {
  orient = orient === 'flat' ? 'upright' : 'flat';
  try { localStorage.setItem('arcm-orient', orient); } catch { /* ไม่เป็นไร */ }
  applyOrient();
  toast(orient === 'flat' ? 'ท่าวางราบ: เหมาะกับการ์ดที่วางบนโต๊ะ' : 'ท่าตั้งตรง: เหมาะกับการ์ดที่ตั้งบนจอ/ผนัง', 2800);
});

function enterGame() {
  el.start.classList.add('hidden');
  if (isAR) $('btn-orient').classList.remove('hidden');
  el.top.classList.remove('hidden');
  el.bottom.classList.remove('hidden');
  syncRig();
  render();
}

async function launch(mode) {
  el.startMsg.className = 'msg';
  el.startMsg.textContent = mode === 'ar' ? 'กำลังเปิดกล้องและโหลดโมเดล…' : 'กำลังโหลดโมเดล…';
  $('btn-start').disabled = $('btn-demo').disabled = true;
  try {
    await (mode === 'ar' ? startAR() : startDemo());
    enterGame();
  } catch (err) {
    console.error(err);
    el.startMsg.className = 'msg';
    el.startMsg.textContent = 'เปิดไม่สำเร็จ: ' + (err?.message || err) +
      (mode === 'ar' ? ' (ลองกด "โหมดทดสอบ" เพื่อเล่นโดยไม่ใช้กล้อง)' : '');
    $('btn-start').disabled = $('btn-demo').disabled = false;
  }
}

$('btn-start').addEventListener('click', () => launch('ar'));
$('btn-demo').addEventListener('click', () => launch('demo'));

// เปิดตรงเข้าโหมดทดสอบด้วย ?demo=1 (ใช้ตอนพัฒนา)
if (new URLSearchParams(location.search).has('demo')) launch('demo');

// ให้เทสต์ผ่านคอนโซลได้: window.__game
window.__game = game;
