const one = (selector) => document.querySelector(selector);
const tracks = [...document.querySelectorAll(".track")];
const pieces = [
  {
    text: "Olas lentas y un pulso grave.",
    sun: "#ff5127",
    tones: [110, 164.81, 220.24, 329.63],
  },
  {
    text: "Notas suspendidas en el aire.",
    sun: "#849fda",
    tones: [146.83, 220, 293.4, 369.99],
  },
  {
    text: "Un acorde cálido que se desplaza.",
    sun: "#e5a314",
    tones: [130.81, 196, 246.94, 261.95],
  },
];
let current = 0;

// The music starts only from an explicit user gesture.
const play = one("#listen");
let audio,
  master,
  voices = [],
  playing = false;
function createAudio() {
  audio = new AudioContext();
  master = audio.createGain();
  master.gain.value = 0;
  master.connect(audio.destination);
  voices = pieces[0].tones.map((hz, i) => {
    const tone = audio.createOscillator(),
      level = audio.createGain();
    const lfo = audio.createOscillator(),
      amount = audio.createGain();
    tone.frequency.value = hz;
    level.gain.value = 0.16 / (1 + i * 0.5);
    lfo.frequency.value = 0.065 + i * 0.029;
    amount.gain.value = level.gain.value * 0.85;
    lfo.connect(amount).connect(level.gain);
    tone.connect(level).connect(master);
    tone.start();
    lfo.start();
    return tone;
  });
}
function tune() {
  voices.forEach((node, i) =>
    node.frequency.setTargetAtTime(
      pieces[current].tones[i],
      audio.currentTime,
      0.12,
    ),
  );
}
let sleep;
play.onclick = async () => {
  if (play.getAttribute("aria-busy") === "true") return;
  play.setAttribute("aria-busy", "true");
  clearTimeout(sleep);
  try {
    if (!audio) createAudio();
    if (!playing) {
      await audio.resume();
      tune();
    }
    playing = !playing;
    master.gain.setTargetAtTime(playing ? 0.45 : 0, audio.currentTime, 0.045);
    if (!playing) sleep = setTimeout(() => audio.suspend(), 300);
    play.classList.toggle("playing", playing);
    play.querySelector("span").textContent = playing ? "Pausar" : "Escuchar";
    one("#error").textContent = "";
  } catch {
    one("#error").textContent =
      "No se pudo iniciar el sonido en este navegador.";
  } finally {
    play.removeAttribute("aria-busy");
  }
};

const canvas = one("#waves"),
  ctx = canvas.getContext("2d");
function paper() {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 150;
  const pens = tile.getContext("2d");
  if (!pens) return;
  const pixels = pens.createImageData(150, 150);
  for (let i = 3; i < pixels.data.length; i += 4)
    pixels.data[i] = Math.random() * 255;
  pens.putImageData(pixels, 0, 0);
  one("main").style.setProperty("--grain", "url(" + tile.toDataURL() + ")");
}
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const compact = matchMedia("(max-width: 700px)");
const motion = one("#motion");
let width,
  height,
  elapsed = 0,
  last = 0,
  frame,
  phase = 0;
let stopped = reduce.matches,
  visible = true;
const { sin, cos, exp, PI } = Math;
const bump = (x, center, spread) => exp(-(((x - center) / spread) ** 2));
function draw() {
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  // Each contour interpolates between crests. A filled silhouette hides
  // the sun below the waterline without painting over earlier contours.
  const mobile = compact.matches;
  const steps = Math.ceil(width / (mobile ? 3 : 5));
  const layers = mobile ? 52 : 86;
  const t = elapsed * 0.00058;
  const shift = 0.035 * sin(t * 0.77) + 0.035 * sin(phase);
  const limits = [];
  for (let i = 0; i <= steps; i++) {
    const x = i / steps;
    const crest =
      0.84 -
      0.43 * bump(x, 0.82 + shift, 0.175) -
      0.115 * bump(x, 0.54 - shift, 0.09) +
      0.05 * sin(x * 14 + t * 0.75 + phase) -
      0.035 * cos(23 * x - t * 0.56);
    const second =
      0.88 -
      0.33 * bump(x, 0.63 - shift, 0.18) +
      0.073 * cos(x * 15 - t * 0.63 + phase) +
      0.032 * sin(28 * x + t * 0.3);
    const third =
      0.98 -
      0.19 * bump(x, 0.32 + shift, 0.14) -
      0.26 * bump(x, 0.94 - shift, 0.14) +
      0.05 * cos(18 * x + t * 0.7 + phase);
    limits.push([crest, second, third, 1.08 + 0.034 * sin(20 * x + t)]);
  }
  for (let layer = 0; layer <= layers; layer++) {
    const u = layer / layers,
      a = 1 - u;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const [p, q, r, s] = limits[i];
      const x = i / steps;
      let y =
        a * a * a * p + 3 * u * a * a * q + 3 * u * u * a * r + u * u * u * s;
      y += 0.038 * sin(PI * u) * sin(16 * x + 5 * u + t + phase);
      if (mobile) y = 0.39 + 0.61 * y;
      ctx.lineTo(x * width, y * height);
    }
    if (layer === 0) {
      ctx.lineTo(width, height);
      ctx.lineTo(0, height);
      ctx.fillStyle = "#f6f3e9";
      ctx.fill();
    }
    ctx.lineWidth =
      (mobile ? 0.78 : 0.94) * (0.9 + 0.32 * cos(15 * u + t * 0.2));
    ctx.strokeStyle = "#191914";
    ctx.stroke();
  }
}
function tick(now) {
  if (now - last >= 1000 / 30) {
    const dt = Math.min(60, now - last);
    elapsed += dt;
    last = now;
    phase += (current * 2.1 - phase) * (1 - exp(-dt / 170));
    draw();
  }
  frame = requestAnimationFrame(tick);
}
function syncMotion() {
  cancelAnimationFrame(frame);
  motion.classList.toggle("stopped", stopped);
  motion.title = stopped ? "Animar fondo" : "Pausar fondo";
  motion.setAttribute("aria-label", motion.title);
  if (stopped) phase = current * 2.1;
  draw();
  if (!stopped && visible && !document.hidden && ctx) {
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
}
function resize() {
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  const dpr = Math.min(2, Math.max(1.5, devicePixelRatio), 2400 / width);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  draw();
}
function choose(index) {
  if (index === current) return;
  current = index;
  tracks.forEach((button, i) => {
    if (i === index) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  });
  one("h1").textContent = tracks[index].lastChild.textContent.trim();
  one("#caption").textContent = pieces[index].text;
  one("#index").textContent = String(index + 1).padStart(2, "0");
  document.documentElement.style.setProperty("--sun", pieces[index].sun);
  one("#sun").style.translate =
    (index === 1 ? "-6%" : index === 2 ? "6%" : "0") + " 0";
  if (!reduce.matches && !stopped) {
    const el = one(".copy [aria-live]");
    el.getAnimations().forEach((animation) => animation.cancel());
    el.animate(
      [
        { opacity: 0.35, transform: "translateY(6px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 230, easing: "ease-out" },
    );
  }
  if (stopped) {
    phase = index * 2.1;
    draw();
  }
  tune();
}
tracks.forEach((button, i) => (button.onclick = () => choose(i)));
one("#prev").onclick = () =>
  choose((current + tracks.length - 1) % tracks.length);
one("#next").onclick = () => choose((current + 1) % tracks.length);
one("#about").onclick = () => one("dialog").showModal();
motion.onclick = () => {
  stopped = !stopped;
  syncMotion();
};
reduce.onchange = () => {
  stopped = reduce.matches;
  syncMotion();
};
document.addEventListener("visibilitychange", syncMotion);
new IntersectionObserver(([entry]) => {
  visible = entry.isIntersecting;
  syncMotion();
}).observe(canvas);
new ResizeObserver(resize).observe(canvas);
paper();
resize();
syncMotion();
