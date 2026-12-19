import './style.css';
import * as THREE from 'three';
import { loadAssetBank } from './assets.js';
import { buildStage } from './stage.js';
import { RallyCar } from './car.js';
import { WeatherSystem } from './weather.js';
import { ParticleSystem } from './particles.js';
import { RallyAudio } from './audio.js';

// Clean 2D SVG pace-note icons (zero external image requests)
const PACENOTE_SVGS = {
  'right-90': `<svg viewBox="0 0 40 40" fill="none" stroke="#facc15" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 34V16a4 4 0 0 1 4-4h14"/><path d="M24 6l7 6-7 6"/></svg>`,
  'hairpin-l': `<svg viewBox="0 0 40 40" fill="none" stroke="#f87171" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M28 34V14a8 8 0 0 0-16 0v14"/><path d="M6 22l6 7 6-7"/></svg>`,
  'hairpin-r': `<svg viewBox="0 0 40 40" fill="none" stroke="#f87171" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 34V14a8 8 0 0 1 16 0v14"/><path d="M22 22l6 7 6-7"/></svg>`,
  'crest-jump': `<svg viewBox="0 0 40 40" fill="none" stroke="#facc15" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 28Q20 8 36 28"/><path d="M20 14V5M14 10l6-5 6 5"/></svg>`,
  's-bends': `<svg viewBox="0 0 40 40" fill="none" stroke="#facc15" stroke-width="4.8" stroke-linecap="round" stroke-linejoin="round"><path d="M24 34c0-8-12-8-12-14s12-6 12-14"/><path d="M18 11l6-6 6 6"/></svg>`,
  'mud-splash': `<svg viewBox="0 0 40 40" fill="none" stroke="#38bdf8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 26c4-4 8 4 12 0s8 4 12 0 4-2 4-2"/><path d="M13 18l-3-7M20 16V7M27 18l3-7"/></svg>`,
  'finish': `<svg viewBox="0 0 40 40" fill="none"><rect x="6" y="8" width="28" height="20" rx="2" fill="#0f172a" stroke="#f8fafc" stroke-width="2"/><path d="M6 8h7v7H6zM20 8h7v7h-7zM13 15h7v7h-7zM27 15h7v7h-7zM6 22h7v6H6zM20 22h7v6h-7z" fill="#f8fafc"/><path d="M6 8v26" stroke="#f8fafc" stroke-width="3" stroke-linecap="round"/></svg>`
};

function formatTime(sec) {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const rem = clamped % 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${tenths}`;
}

async function init() {
  const canvas = document.getElementById('game');
  const timerEl = document.getElementById('hud-timer');
  const speedValEl = document.getElementById('speed-value');
  const speedFillEl = document.getElementById('speed-fill');
  const pacenoteEl = document.getElementById('hud-pacenote');
  const pacenoteIconEl = document.getElementById('pacenote-icon');
  const pacenoteLabelEl = document.getElementById('pacenote-label');
  const finishOverlayEl = document.getElementById('finish-overlay');
  const finishTimeEl = document.getElementById('finish-time');
  const btnRestart = document.getElementById('btn-restart');
  const btnWeather = document.getElementById('btn-weather');

  // Renderer: crisp toy-diorama shadows & tone mapping
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const scene = new THREE.Scene();
  const baseFov = 58;
  const camera = new THREE.PerspectiveCamera(baseFov, window.innerWidth / window.innerHeight, 0.3, 480);

  const weather = new WeatherSystem(scene, camera);
  const particles = new ParticleSystem(scene, 200);
  const audio = new RallyAudio();

  // Load 21-entry Kenney manifest (gracefully falls back to flat-shaded low-poly primitives)
  const bank = await loadAssetBank();
  const stage = buildStage(scene, bank);
  const car = new RallyCar(scene, bank['rally-car'], stage);

  // Apply sunny preset including material links
  weather.apply('sunny', stage.roadMaterial, stage.puddleMaterial);

  // Stage state
  let stageTime = 0;
  let timerRunning = false;
  let finished = false;
  let elapsedTotal = 0;
  let paceTimer = 0;

  // Third-person camera spring state
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const desiredCamPos = new THREE.Vector3();
  const desiredLook = new THREE.Vector3();

  function snapCamera() {
    const fwd = new THREE.Vector3(Math.sin(car.yaw), 0, Math.cos(car.yaw));
    camPos.copy(car.pos).addScaledVector(fwd, -10.5);
    camPos.y += 4.9;
    camLook.copy(car.pos).addScaledVector(fwd, 9.0);
    camLook.y += 1.2;
    camera.position.copy(camPos);
    camera.lookAt(camLook);
  }
  snapCamera();

  function showPaceNote(note) {
    pacenoteIconEl.innerHTML = PACENOTE_SVGS[note.icon] || '';
    pacenoteLabelEl.textContent = note.label;
    pacenoteEl.className = `pacenote severity-${note.severity}`;
    paceTimer = 2.0; // Flash for 2 seconds
    audio.playChirp(note.severity);
  }

  function hidePaceNote() {
    pacenoteEl.classList.add('hidden');
    paceTimer = 0;
  }

  function restartStage() {
    stageTime = 0;
    timerRunning = false;
    finished = false;
    car.reset();
    stage.resetTriggers();
    particles.clear();
    hidePaceNote();
    finishOverlayEl.classList.add('hidden');
    timerEl.textContent = '00:00.0';
    speedValEl.textContent = '0';
    speedFillEl.style.width = '0%';
    snapCamera();
  }

  function toggleWeather() {
    const preset = weather.toggle(stage.roadMaterial, stage.puddleMaterial);
    btnWeather.textContent = `Weather: ${preset.label}`;
  }

  btnRestart.addEventListener('click', () => {
    audio.unlock();
    restartStage();
  });
  btnWeather.addEventListener('click', () => {
    audio.unlock();
    toggleWeather();
  });
  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
  window.addEventListener('keydown', () => audio.unlock(), { once: true });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Main animation loop
  let lastTime = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsedTotal += dt;

    const input = car.readInput(finished);

    if (input.weatherPressed) {
      toggleWeather();
    }
    if (input.restartPressed) {
      restartStage();
    }

    // Start stage timer on first throttle/drive input
    if (!finished && !timerRunning && (input.throttle > 0.05 || input.brake > 0.05)) {
      timerRunning = true;
    }

    // Drive physics (even after finish, gently coast to a stop)
    const driveInput = finished
      ? { throttle: 0, brake: 0.45, steer: 0 }
      : input;

    const roadInfo = car.update(dt, driveInput, weather.getPreset(), particles);

    // Stage timer update
    if (timerRunning && !finished) {
      stageTime += dt;
      timerEl.textContent = formatTime(stageTime);
    }

    // Pace-note trigger checks (80–100m ahead of corners/crests)
    if (!finished) {
      for (let i = 0; i < stage.paceNotes.length; i++) {
        const note = stage.paceNotes[i];
        if (!note.fired && roadInfo.s >= note.triggerS) {
          note.fired = true;
          showPaceNote(note);
        }
      }

      // Check checkered finish arch crossing
      if (roadInfo.s >= stage.finishS) {
        finished = true;
        timerRunning = false;
        finishTimeEl.textContent = formatTime(stageTime);
        finishOverlayEl.classList.remove('hidden');
        audio.playChirp('finish');
      }
    }

    // Pace-note 2-second auto-dismiss
    if (paceTimer > 0) {
      paceTimer -= dt;
      if (paceTimer <= 0) {
        hidePaceNote();
      }
    }

    // Speedometer HUD update
    const kmh = Math.round(Math.abs(car.speed) * 3.6);
    speedValEl.textContent = String(kmh);
    speedFillEl.style.width = `${Math.min(100, (kmh / 118) * 100)}%`;

    // Jumping spectators (within 35 m)
    stage.updateSpectators(elapsedTotal, car.pos);

    // Particles & Weather update
    particles.update(dt);

    // Third-person camera with subtle spring lag & slight FOV kick at top speed
    const fwd = new THREE.Vector3(Math.sin(car.yaw), 0, Math.cos(car.yaw));
    const speedRatio = Math.min(1, Math.abs(car.speed) / 31.5);

    desiredCamPos.copy(car.pos).addScaledVector(fwd, -9.8 - speedRatio * 1.4);
    desiredCamPos.y = Math.max(car.pos.y + 4.45 + speedRatio * 0.25, roadInfo.pos.y + 3.8);

    desiredLook.copy(car.pos).addScaledVector(fwd, 9.5 + speedRatio * 4.5);
    desiredLook.y = car.pos.y + 1.35;

    const posLag = 1 - Math.exp(-7.5 * dt);
    const lookLag = 1 - Math.exp(-10.5 * dt);
    camPos.lerp(desiredCamPos, posLag);
    camLook.lerp(desiredLook, lookLag);

    camera.position.copy(camPos);
    camera.lookAt(camLook);

    const targetFov = baseFov + speedRatio * 11.5;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, Math.min(1, dt * 6));
      camera.updateProjectionMatrix();
    }

    weather.update(dt, car.pos);
    renderer.render(scene, camera);
  }

  requestAnimationFrame(frame);
}

init();
