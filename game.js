const intro = document.getElementById("intro");
const startButton = document.getElementById("startButton");
const hud = document.getElementById("hud");
const player = document.getElementById("player");
const viewport = document.getElementById("viewport");
const soundToggle = document.getElementById("soundToggle");
const soundIcon = document.getElementById("soundIcon");
const switchGuide = document.getElementById("switchGuide");
const guideText = document.getElementById("guideText");
const interactionPrompt = document.getElementById("interactionPrompt");
const circuit = document.querySelector(".circuit");
const circuitStatus = document.getElementById("circuitStatus");
const currentSuccess = document.getElementById("currentSuccess");
const rotorOne = document.getElementById("rotorOne");
const rotorTwo = document.getElementById("rotorTwo");
const rotorOneDirection = document.getElementById("rotorOneDirection");
const rotorTwoDirection = document.getElementById("rotorTwoDirection");
const rotorThree = document.getElementById("rotorThree");
const rotorThreeDirection = document.getElementById("rotorThreeDirection");
const rotorConnections = document.getElementById("rotorConnections");
const rotorLinkStatus = document.getElementById("rotorLinkStatus");
const syncFeedback = document.getElementById("syncFeedback");
const syncText = document.getElementById("syncText");
const challengeMeter = document.getElementById("challengeMeter");
const chargeValue = document.getElementById("chargeValue");
const chargeBar = document.getElementById("chargeBar");
const challengeHint = document.getElementById("challengeHint");
const levelComplete = document.getElementById("levelComplete");
const continueButton = document.getElementById("continueButton");
const restartButton = document.getElementById("restartButton");
const checkpoint = document.getElementById("checkpoint");
const sporeDrift = document.getElementById("sporeDrift");
const contaminationMeter = document.getElementById("contaminationMeter");
const contaminationValue = document.getElementById("contaminationValue");
const contaminationBar = document.getElementById("contaminationBar");
const contaminationWarning = document.getElementById("contaminationWarning");
const floraSwitches = [...document.querySelectorAll(".flora-switch")];

let active = false;
let soundOn = false;
let audioContext;
let x = viewport.clientWidth * 0.1;
let y = 52;
let velocityY = 0;
let grounded = true;
let lastTime = 0;
const keys = new Set();
const pressedSwitches = new Set();
let guideShown = false;
let nearbySwitch = null;
let rotorOneClockwise = true;
let rotorTwoClockwise = false;
let rotorThreeClockwise = true;
let successfulAlignment = false;
let standingPlatform = null;
let movingPlatformOffsets = new Map();
const unstableTiles = new Map();
let continuousCharge = 0;
let levelFinished = false;
let respawning = false;
let interactionCombo = 0;
let checkpointReached = false;
let contamination = 0;
let lastSporeContact = 0;
let cleanZoneTime = 0;
let avoidanceStreak = 0;
const directCurrentLimit = 65;
let combinedMechanicComplete = false;
let restorationStarted = false;

function updateSporeCollisions(time) {
  if (!active || respawning) return;
  const playerRect = player.getBoundingClientRect();
  const playerCenter = playerRect.left + playerRect.width / 2;
  const safeZone = document.querySelector(".safe-zone").getBoundingClientRect();
  const inSafeZone = playerCenter >= safeZone.left && playerCenter <= safeZone.right;
  let contacted = false;
  document.querySelectorAll(".spore").forEach((spore) => {
    const rect = spore.getBoundingClientRect();
    if (playerRect.right > rect.left && playerRect.left < rect.right &&
        playerRect.bottom > rect.top && playerRect.top < rect.bottom) {
      contacted = true;
    }
  });
  if (contacted) {
    contamination = Math.min(100, contamination + 0.55);
    lastSporeContact = time;
    avoidanceStreak = 0;
  } else {
    contamination = Math.max(0, contamination - 0.18);
    cleanZoneTime += inSafeZone ? 33 : 16.67;
    if (cleanZoneTime > 3000) {
      avoidanceStreak += 1;
      cleanZoneTime = 0;
    }
  }
  const rounded = Math.round(contamination);
  contaminationValue.textContent = `${rounded}%`;
  contaminationBar.style.width = `${rounded}%`;
  contaminationMeter.classList.toggle("warning", rounded >= 35);
  contaminationMeter.classList.toggle("danger", rounded >= 70);
  if (rounded >= 70) {
    contaminationWarning.textContent = "Danger: severe spore contamination!";
  } else if (rounded >= 35) {
    contaminationWarning.textContent = "Warning: contamination increasing.";
  } else if (avoidanceStreak > 0) {
    contaminationWarning.textContent = `Safe route maintained · avoidance streak ${avoidanceStreak}.`;
  } else {
    contaminationWarning.textContent = "Spore exposure is clear.";
  }
}

function createSporeField() {
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < 26; i += 1) {
    const spore = document.createElement("span");
    const size = 4 + (i % 5);
    const duration = 12 + (i % 7) * 2;
    const startY = 12 + (i * 17) % 70;
    const endY = 8 + (i * 23) % 76;
    spore.className = "spore";
    spore.style.setProperty("--size", `${size}px`);
    spore.style.setProperty("--duration", `${duration}s`);
    spore.style.setProperty("--delay", `${-(i * 1.37)}s`);
    spore.style.setProperty("--start-y", `${startY}vh`);
    spore.style.setProperty("--end-y", `${endY}vh`);
    fragment.appendChild(spore);
  }
  sporeDrift.appendChild(fragment);
}

createSporeField();

const platformElements = [...document.querySelectorAll(".platform:not(.platform-ground)")];
const platformRects = () => platformElements
  .filter((platform) => !platform.classList.contains("collapsed"))
  .map((platform) => {
  const rect = platform.getBoundingClientRect();
  return {
    left: rect.left,
    right: rect.right,
    top: rect.top,
    bottom: rect.bottom,
    element: platform
  };
});

function updateUnstableTiles(time) {
  unstableTiles.forEach((tileState, tile) => {
    if (!tileState.triggered) return;
    const remaining = Math.max(0, tileState.collapseAt - time);
    const countdown = tile.querySelector(".tile-countdown");
    countdown.textContent = `${(remaining / 1000).toFixed(1)}s`;
    if (remaining <= 0) {
      tile.classList.remove("triggered");
      tile.classList.add("collapsed");
      tileState.collapsed = true;
      countdown.textContent = "";
      tile.style.visibility = "hidden";
    }
  });
}

function respawnPlayer() {
  if (respawning) return;
  respawning = true;
  player.classList.add("respawning");
  playTone(180, 0.22);
  setTimeout(() => {
    x = viewport.clientWidth * 0.1;
    y = 52;
    velocityY = 0;
    grounded = true;
    standingPlatform = null;
    player.style.left = `${x}px`;
    player.style.bottom = `${y}px`;
    player.classList.remove("respawning");
    respawning = false;
    resetCrumbledTiles();
  }, 450);
}

function triggerUnstableTile(tile) {
  if (!tile.classList.contains("unstable-platform") || unstableTiles.get(tile)?.triggered) return;
  unstableTiles.set(tile, { triggered: true, collapsed: false, collapseAt: performance.now() + 2000 });
  tile.classList.add("triggered");
  tile.querySelector(".tile-countdown").textContent = "2.0s";
  playTone(220, 0.12);
}

function resetCrumbledTiles() {
  document.querySelectorAll(".unstable-platform.collapsed").forEach((tile) => {
    tile.classList.remove("collapsed");
    tile.style.visibility = "";
    unstableTiles.delete(tile);
  });
}

function updateMovingPlatforms(time) {
  document.querySelectorAll(".moving-platform").forEach((platform) => {
    const previousOffset = movingPlatformOffsets.get(platform) || { x: 0, y: 0 };
    const axis = platform.dataset.axis;
    const distance = Number(platform.dataset.distance);
    const speed = Number(platform.dataset.speed);
    const travel = Math.sin(time * 0.001 * speed) * distance;
    const offset = axis === "x" ? { x: travel, y: 0 } : { x: 0, y: travel };
    platform.style.transform = `translate(${offset.x}px, ${offset.y}px)`;
    if (platform === standingPlatform) {
      x += offset.x - previousOffset.x;
      y -= offset.y - previousOffset.y;
    }
    movingPlatformOffsets.set(platform, offset);
  });
}

function playTone(frequency = 440, duration = 0.08) {
  if (!soundOn) return;
  audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = "sine";
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(0.045, audioContext.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start();
  oscillator.stop(audioContext.currentTime + duration);
}

function startGame() {
  if (active) return;
  active = true;
  intro.classList.add("hidden");
  hud.classList.add("visible");
  player.style.left = `${x}px`;
  player.style.bottom = `${y}px`;
  switchGuide.classList.add("visible");
  setTimeout(() => {
    if (!guideShown) switchGuide.classList.remove("visible");
  }, 9000);
  playTone(523, 0.12);
  requestAnimationFrame(update);
}

function interactWithSwitch(switchElement) {
  if (!active || !switchElement) return;
  const switchName = switchElement.dataset.switch;
  if (pressedSwitches.has(switchName)) {
    pressedSwitches.delete(switchName);
  } else {
    pressedSwitches.add(switchName);
  }
  const isPressed = pressedSwitches.has(switchName);
  switchElement.classList.toggle("pressed", isPressed);
  switchElement.setAttribute("aria-pressed", String(isPressed));
  guideShown = true;
  const switchLabel = switchName === "fern" ? "The fern" : switchName === "moss" ? "The moss" : "The bloom";
  guideText.textContent = isPressed
    ? `${switchLabel} commutator now closes its branch. Electricity can flow through the circuit until the switch is pressed again.`
    : `${switchLabel} branch is open. Pressing the flora separates the contacts and stops that part of the electrical flow.`;
  switchGuide.classList.add("visible");
  updateElectricalPaths();
  interactionCombo += 1;
  if (interactionCombo >= 2 && circuitFlowsForChallenge()) {
    syncText.textContent = "COMBINED ROUTE ALIGNED — JUMP WHEN THE ROTOR LINK IS LIVE";
  }
  playTone(isPressed ? 740 : 330, 0.13);
}

function circuitFlowsForChallenge() {
  return floraSwitches.every((item) => pressedSwitches.has(item.dataset.switch)) &&
    rotorOneClockwise !== rotorTwoClockwise &&
    rotorTwoClockwise !== rotorThreeClockwise &&
    contamination < directCurrentLimit;
}

function updateElectricalPaths() {
  const commutatorsAligned = floraSwitches.every((item) => pressedSwitches.has(item.dataset.switch));
  const rotorsConnected = rotorOneClockwise !== rotorTwoClockwise &&
    rotorTwoClockwise !== rotorThreeClockwise;
  const hazardsClear = contamination < directCurrentLimit;
  const circuitFlows = commutatorsAligned && rotorsConnected && hazardsClear;
  if (circuitFlows && !restorationStarted) restorationStarted = true;
  challengeMeter.classList.toggle("charged", circuitFlows);
  challengeHint.textContent = circuitFlows
    ? "Power restoration active — maintain direct current."
    : restorationStarted
      ? "Restoration interrupted — reactivate all commutators."
      : "Activate every commutator and maintain direct current.";
  rotorConnections.classList.toggle("linked", rotorsConnected);
  rotorLinkStatus.textContent = rotorsConnected ? "ROTOR LINK: CONNECTED" : "ROTOR LINK: ALIGNING";
  rotorOne.classList.toggle("sync-target", circuitFlows);
  rotorTwo.classList.toggle("sync-target", circuitFlows);
  syncFeedback.classList.toggle("synced", circuitFlows);
  syncText.textContent = circuitFlows
    ? "ROTOR PATHS SYNCHRONIZED"
    : contamination >= directCurrentLimit
      ? "DIRECT CURRENT INTERRUPTED — MOVE OUT OF SPORE DENSITY"
      : commutatorsAligned
      ? "COMMUTATORS READY — WAITING FOR ROTOR ALIGNMENT"
      : "ADJUST ALL COMMUTATORS TO COMPLETE THE PATH";
  circuit.classList.toggle("flowing", circuitFlows);
  circuitStatus.textContent = circuitFlows ? "FLOW: SYNCHRONIZED" : "FLOW: OFF";
  currentSuccess.classList.toggle("visible", circuitFlows);
  if (circuitFlows) {
    currentSuccess.setAttribute("aria-hidden", "false");
    currentSuccess.querySelector("strong").textContent = "Direct current stable — power restoration in progress!";
    if (!successfulAlignment) playTone(880, 0.22);
    successfulAlignment = true;
  } else {
    currentSuccess.setAttribute("aria-hidden", "true");
    successfulAlignment = false;
  }
}

function updateContinuousCurrent(delta) {
  const commutatorsAligned = floraSwitches.every((item) => pressedSwitches.has(item.dataset.switch));
  const rotorsConnected = rotorOneClockwise !== rotorTwoClockwise &&
    rotorTwoClockwise !== rotorThreeClockwise;
  const circuitFlows = commutatorsAligned && rotorsConnected && contamination < directCurrentLimit;
  combinedMechanicComplete = circuitFlows && checkpointReached;
  if (circuitFlows && !levelFinished) {
    continuousCharge = Math.min(100, continuousCharge + delta * 0.7);
  } else if (!circuitFlows) {
    continuousCharge = Math.max(0, continuousCharge - delta * 1.2);
  }
  const roundedCharge = Math.round(continuousCharge);
  chargeValue.textContent = `${roundedCharge}%`;
  chargeBar.style.width = `${roundedCharge}%`;
  if (roundedCharge >= 100 && combinedMechanicComplete && !levelFinished) {
    levelFinished = true;
    chargeValue.textContent = "RESTORED";
    chargeBar.style.width = "100%";
    levelComplete.classList.add("visible");
    levelComplete.setAttribute("aria-hidden", "false");
    playTone(1046, 0.35);
  }
}

function updateCheckpoint() {
  const playerRect = player.getBoundingClientRect();
  const checkpointRect = checkpoint.getBoundingClientRect();
  if (!checkpointReached &&
      playerRect.right > checkpointRect.left &&
      playerRect.left < checkpointRect.right &&
      playerRect.bottom > checkpointRect.top &&
      playerRect.top < checkpointRect.bottom) {
    checkpointReached = true;
    checkpoint.classList.add("active");
    challengeHint.textContent = "Checkpoint reached — sustain all mechanisms through the finale.";
    playTone(920, 0.18);
  }
}

function updateRotorDirection(element, directionLabel, clockwise) {
  element.classList.toggle("reversed", !clockwise);
  directionLabel.textContent = clockwise ? "CW" : "CCW";
  element.setAttribute("aria-label", `${clockwise ? "Clockwise" : "Counterclockwise"} rotating rotor`);
  updateElectricalPaths();
}

setInterval(() => {
  rotorOneClockwise = !rotorOneClockwise;
  updateRotorDirection(rotorOne, rotorOneDirection, rotorOneClockwise);
}, 3200);

setInterval(() => {
  rotorTwoClockwise = !rotorTwoClockwise;
  updateRotorDirection(rotorTwo, rotorTwoDirection, rotorTwoClockwise);
}, 4100);

setInterval(() => {
  rotorThreeClockwise = !rotorThreeClockwise;
  updateRotorDirection(rotorThree, rotorThreeDirection, rotorThreeClockwise);
}, 2700);

updateRotorDirection(rotorOne, rotorOneDirection, rotorOneClockwise);
updateRotorDirection(rotorTwo, rotorTwoDirection, rotorTwoClockwise);
updateRotorDirection(rotorThree, rotorThreeDirection, rotorThreeClockwise);

function updateSwitchInteraction() {
  const playerRect = player.getBoundingClientRect();
  nearbySwitch = null;
  floraSwitches.forEach((switchElement) => {
    const rect = switchElement.getBoundingClientRect();
    const closeHorizontally = playerRect.right > rect.left - 30 && playerRect.left < rect.right + 30;
    const closeVertically = playerRect.bottom > rect.top - 24 && playerRect.top < rect.bottom + 24;
    const near = closeHorizontally && closeVertically;
    switchElement.classList.toggle("nearby", near);
    if (near) nearbySwitch = switchElement;
  });
  interactionPrompt.classList.toggle("visible", Boolean(nearbySwitch));
}

function update(time) {
  if (!active) return;
  const delta = Math.min((time - lastTime) / 16.67 || 1, 2);
  lastTime = time;
  updateMovingPlatforms(time);
  updateUnstableTiles(time);
  updateSporeCollisions(time);
  updateContinuousCurrent(delta);
  updateCheckpoint();
  const speed = 4.2 * delta;
  const oldX = x;
  const movingLeft = keys.has("ArrowLeft") || keys.has("KeyA");
  const movingRight = keys.has("ArrowRight") || keys.has("KeyD");
  if (movingLeft) x -= speed;
  if (movingRight) x += speed;
  x = Math.max(0, Math.min(viewport.clientWidth - player.offsetWidth, x));
  if (movingLeft && !movingRight) player.classList.add("facing-left");
  if (movingRight && !movingLeft) player.classList.remove("facing-left");
  player.classList.toggle("walking", Math.abs(oldX - x) > 0.05);
  player.style.left = `${x}px`;

  velocityY -= 0.42 * delta;
  y += velocityY * delta;
  const playerLeft = player.getBoundingClientRect().left;
  const playerRight = player.getBoundingClientRect().right;
  const viewportBottom = viewport.getBoundingClientRect().bottom;
  grounded = false;

  const groundHeight = 52;
  if (y <= groundHeight) {
    y = groundHeight;
    velocityY = 0;
    grounded = true;
  }

  if (y < -110 && !respawning) respawnPlayer();

  const platforms = platformRects();
  for (const platform of platforms) {
    const overlapsX = playerRight > platform.left && playerLeft < platform.right;
    const previousBottom = viewportBottom - (y - velocityY * delta);
    const currentBottom = viewportBottom - y;
    if (overlapsX && velocityY <= 0 && previousBottom <= platform.top + 8 && currentBottom >= platform.top) {
      y = viewportBottom - platform.top;
      velocityY = 0;
      grounded = true;
      standingPlatform = platform.element;
      if (platform.element.classList.contains("unstable-platform")) triggerUnstableTile(platform.element);
      break;
    }
  }
  if (!grounded) standingPlatform = null;
  player.style.bottom = `${y}px`;
  updateSwitchInteraction();
  requestAnimationFrame(update);
}

function jump() {
  if (!active || !grounded) return;
  velocityY = 10.5;
  grounded = false;
  standingPlatform = null;
  playTone(660, 0.09);
}

startButton.addEventListener("click", startGame);
document.addEventListener("keydown", (event) => {
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "Space", "KeyA", "KeyD", "KeyW"].includes(event.code)) event.preventDefault();
  if (event.code === "Enter") startGame();
  if (event.code === "Space" || event.code === "ArrowUp" || event.code === "KeyW") jump();
  if (event.code === "KeyE" && !event.repeat) interactWithSwitch(nearbySwitch);
  keys.add(event.code);
});
document.addEventListener("keyup", (event) => keys.delete(event.code));
window.addEventListener("blur", () => keys.clear());

floraSwitches.forEach((switchElement) => {
  switchElement.addEventListener("click", () => interactWithSwitch(switchElement));
});

continueButton.addEventListener("click", () => {
  levelComplete.classList.remove("visible");
  levelComplete.setAttribute("aria-hidden", "true");
});

restartButton.addEventListener("click", () => {
  window.location.reload();
});

soundToggle.addEventListener("click", () => {
  soundOn = !soundOn;
  soundIcon.textContent = soundOn ? "♪" : "×";
  soundToggle.setAttribute("aria-label", soundOn ? "Mute sound" : "Enable sound");
  playTone(440);
});
