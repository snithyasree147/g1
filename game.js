const intro = document.getElementById("intro");
const startButton = document.getElementById("startButton");
const hud = document.getElementById("hud");
const player = document.getElementById("player");
const viewport = document.getElementById("viewport");
const soundToggle = document.getElementById("soundToggle");
const soundIcon = document.getElementById("soundIcon");

let active = false;
let soundOn = false;
let audioContext;
let x = viewport.clientWidth * 0.1;
let y = 52;
let velocityY = 0;
let grounded = true;
let lastTime = 0;
const keys = new Set();

const platformElements = [...document.querySelectorAll(".platform:not(.platform-ground)")];
const platformRects = () => platformElements.map((platform) => {
  const rect = platform.getBoundingClientRect();
  return {
    left: rect.left,
    right: rect.right,
    top: rect.top,
    bottom: rect.bottom
  };
});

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
  playTone(523, 0.12);
  requestAnimationFrame(update);
}

function update(time) {
  if (!active) return;
  const delta = Math.min((time - lastTime) / 16.67 || 1, 2);
  lastTime = time;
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

  const platforms = platformRects();
  for (const platform of platforms) {
    const overlapsX = playerRight > platform.left && playerLeft < platform.right;
    const previousBottom = viewportBottom - (y - velocityY * delta);
    const currentBottom = viewportBottom - y;
    if (overlapsX && velocityY <= 0 && previousBottom <= platform.top + 8 && currentBottom >= platform.top) {
      y = viewportBottom - platform.top;
      velocityY = 0;
      grounded = true;
      break;
    }
  }
  player.style.bottom = `${y}px`;
  requestAnimationFrame(update);
}

function jump() {
  if (!active || !grounded) return;
  velocityY = 10.5;
  grounded = false;
  playTone(660, 0.09);
}

startButton.addEventListener("click", startGame);
document.addEventListener("keydown", (event) => {
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "Space", "KeyA", "KeyD", "KeyW"].includes(event.code)) event.preventDefault();
  if (event.code === "Enter") startGame();
  if (event.code === "Space" || event.code === "ArrowUp" || event.code === "KeyW") jump();
  keys.add(event.code);
});
document.addEventListener("keyup", (event) => keys.delete(event.code));
window.addEventListener("blur", () => keys.clear());

soundToggle.addEventListener("click", () => {
  soundOn = !soundOn;
  soundIcon.textContent = soundOn ? "♪" : "×";
  soundToggle.setAttribute("aria-label", soundOn ? "Mute sound" : "Enable sound");
  playTone(440);
});
