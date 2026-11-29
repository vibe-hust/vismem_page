'use strict';

const one = (selector, root = document) => root.querySelector(selector);
const all = (selector, root = document) => [...root.querySelectorAll(selector)];
const framesDir = 'assets/frames/';
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
const inform = (message) => { one('#notice').textContent = message; };

function pressed(buttons, current) {
  buttons.forEach(button => button.setAttribute('aria-pressed', String(button === current)));
}

function icon(button, playing) {
  const mark = button.querySelector('.play-icon, .pause-icon');
  if (mark) mark.className = playing ? 'pause-icon' : 'play-icon';
}

const traceSteps = [
  {
    frame: 'market-reset', stamp: '15.08 s · window reset', op: 'read_timeline',
    alt: 'The market vendor holds a paper bag as a new planning window begins.',
    copy: 'The planner opens a fresh context and reads a saved event. The greens were resting in the scale pan.'
  },
  {
    frame: 'market-search', stamp: '20.04 s · search issued', op: 'search_frames("scale", before=5.2 s)',
    alt: 'The market at the time the planner searches for the scale in the first 5.2 seconds of the video.',
    copy: 'The next shot places the opened bag beside the scale. Searching the first 5.2 seconds turns up a view of the weighed greens.'
  },
  {
    frame: 'market-archive', stamp: '05.125 s · archived frame 123', op: 'inspect_frames(s0000-f000123)',
    alt: 'Archived market frame with an outlined area around the scale, pan and leafy greens.',
    copy: 'The planner inspects frame 123. It can reuse the scale and greens, while the vendor’s position belongs to the earlier shot.'
  },
  {
    frame: 'market-crop', stamp: 'Reference · crop of frame 123', op: 'crop_frame → commit_plan',
    alt: 'The recorded crop isolates leafy greens in the weighing pan on the digital scale.',
    copy: 'The selected crop retains the counter scale, pan and greens. The prompt uses it for appearance and excludes the vendor’s earlier pose.'
  },
  {
    frame: 'market-return', stamp: '24.00 s · generated frame', op: 'generate_next_segment',
    alt: 'The generated market frame shows the bag beside the scale with greens still in its pan.',
    copy: 'The latest clip supplies the vendor’s pose. The generated shot places the paper bag beside the scale and keeps the greens in the pan.'
  }
];

function initTrace() {
  const steps = all('[data-step]');
  const play = one('#trace-play');
  const stage = one('#trace-media');
  const photo = one('#trace-image');
  const box = one('#trace-box');
  let step = 0;
  let timer;
  let playing = false;
  let seen = false;

  function layOutCrop() {
    const width = stage.clientWidth, height = stage.clientHeight;
    const scale = Math.min(width / 1344, height / 768);
    box.style.left = ((width - 1344 * scale) / 2 + 134 * scale) + 'px';
    box.style.top = ((height - 768 * scale) / 2 + 345 * scale) + 'px';
    box.style.width = (606 * scale) + 'px';
    box.style.height = (408 * scale) + 'px';
  }

  function display(index) {
    step = index;
    const data = traceSteps[index];
    pressed(steps, steps[index]);
    steps.forEach((button, i) => button.classList.toggle('active', i === index));
    photo.src = framesDir + data.frame + '.webp';
    photo.alt = data.alt;
    one('#trace-stamp').textContent = data.stamp;
    one('#trace-op').textContent = data.op;
    one('#trace-copy').textContent = data.copy;
    stage.classList.toggle('inspect', index === 2);
    if (index === 2) layOutCrop();
  }

  function stop() {
    clearTimeout(timer);
    playing = false;
    icon(play, false);
    play.lastElementChild.textContent = step === steps.length - 1 ? 'Replay trace' : 'Play trace';
  }

  function tick() {
    timer = setTimeout(() => {
      display(step + 1);
      if (step === steps.length - 1) stop();
      else tick();
    }, 4500);
  }

  function start() {
    if (step === steps.length - 1) display(0);
    playing = true;
    icon(play, true);
    play.lastElementChild.textContent = 'Pause trace';
    tick();
  }

  steps.forEach((button, i) => button.addEventListener('click', () => {
    seen = true;
    display(i);
    stop();
    inform('Trace step ' + (i + 1) + '. ' + traceSteps[i].copy);
  }));
  play.addEventListener('click', () => { seen = true; if (playing) stop(); else start(); });
  if ('ResizeObserver' in window) new ResizeObserver(layOutCrop).observe(stage);
  else window.addEventListener('resize', layOutCrop);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio >= .5 && !seen && !motionPreference.matches && !document.hidden) {
        seen = true;
        start();
      } else if (!entry.isIntersecting && playing) stop();
    }, {threshold: [0, .5]}).observe(one('.trace'));
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  motionPreference.addEventListener?.('change', () => { if (motionPreference.matches) stop(); });
}

const cases = {
  trays: {
    id: 'LT29', title: 'Tray swap', baseline: 'StoryMem keyframes', ours: 'VisMem',
    frames: [[241, 479], [244, 479]],
    copy: 'StoryMem puts the ball back in its opening blue tray after moving it to the red one. VisMem reopens the shutter with the ball still in the red tray.'
  },
  clay: {
    id: 'LT42', title: 'Clay disk', baseline: 'StoryMem keyframes', ours: 'VisMem',
    frames: [[228, 479], [232, 479]],
    copy: 'The clay has been flattened into a disk before the shutter closes. The disk is missing on the StoryMem return and remains visible on the VisMem return.'
  },
  robot: {
    id: 'LT08', title: 'Parking robot', baseline: 'StoryMem keyframes', ours: 'VisMem',
    frames: [[138, 479], [164, 456]],
    copy: 'Both methods recover the robot when it comes back into view. This is a case where the keyframe policy already preserves the subject.'
  },
  headband: {
    id: 'LT06', title: 'Teal headband', baseline: 'Auto-Compact', ours: 'VisMem',
    frames: [[190, 479], [203, 479]],
    copy: 'The teal headband turns white on the Auto-Compact return. VisMem preserves its teal color when the person comes back into view.'
  }
};

const viewer = one('#viewer');
const content = one('#viewer-content');
const filmCells = all('.film-cell');
let heroIndex = 0;
let viewerMode;

function showDialog(title, mode) {
  viewerMode = mode;
  one('#viewer-title').textContent = title;
  one('#viewer-nav').hidden = mode !== 'strip';
  if (!viewer.open) viewer.showModal();
}

function heroFrame(index) {
  heroIndex = (index + filmCells.length) % filmCells.length;
  const cell = filmCells[heroIndex];
  const img = one('img', cell).cloneNode();
  const caption = document.createElement('p');
  caption.textContent = img.alt;
  content.replaceChildren(img, caption);
  one('#viewer-count').textContent = (heroIndex + 1) + ' / ' + filmCells.length;
  showDialog('Tray swap · ' + one('b', cell).textContent + ' · ' + one('time', cell).textContent, 'strip');
}

function showPairs(key) {
  const data = cases[key];
  const grid = document.createElement('div');
  grid.className = 'pair-grid';
  ['compare', 'vismem'].forEach((variant, methodIndex) => {
    const column = document.createElement('section');
    const name = methodIndex === 0 ? data.baseline : data.ours;
    const title = document.createElement('h4');
    title.textContent = name;
    column.append(title);
    ['before', 'return'].forEach((phase, i) => {
      const frameNumber = data.frames[methodIndex][i];
      const fig = document.createElement('figure');
      fig.className = 'frame-pair';
      const img = document.createElement('img');
      img.src = framesDir + key + '-' + variant + '-' + phase + '.webp';
      img.alt = data.title + ', ' + name + ', annotated ' + phase + ' frame.';
      const caption = document.createElement('figcaption');
      caption.textContent = (i ? 'Return' : 'Before') + ' · ' + (frameNumber / 24).toFixed(2) + ' s · frame ' + frameNumber;
      fig.append(caption, img);
      column.append(fig);
    });
    grid.append(column);
  });
  content.replaceChildren(grid);
  showDialog(data.title + ' · annotated frames', 'pair');
}

filmCells.forEach((cell, i) => cell.addEventListener('click', () => heroFrame(i)));
one('#close-viewer').addEventListener('click', () => viewer.close());
one('#prev-frame').addEventListener('click', () => heroFrame(heroIndex - 1));
one('#next-frame').addEventListener('click', () => heroFrame(heroIndex + 1));
viewer.addEventListener('click', event => {
  const rect = viewer.getBoundingClientRect();
  if (event.target === viewer && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) viewer.close();
});
viewer.addEventListener('keydown', event => {
  if (viewerMode !== 'strip') return;
  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    event.preventDefault();
    heroFrame(heroIndex + (event.key === 'ArrowRight' ? 1 : -1));
  }
});

function initComparison() {
  const videos = [one('#video-compare'), one('#video-vismem')];
  const [master, peer] = videos;
  const play = one('#video-play'), slider = one('#video-scrub'), clock = one('#video-clock');
  const buttons = all('[data-case]');
  let current = 'trays', playing = false, version = 0, animation;
  const pendingSeeks = new WeakMap();
  videos.forEach(video => { video.controls = false; });
  one('#transport').hidden = false;

  function reportTime(t) {
    const seconds = Math.min(20, Math.max(0, t));
    clock.textContent = seconds.toFixed(1).padStart(4, '0') + ' / 20 s';
    slider.value = Math.min(Number(slider.max), Math.round(seconds * 24));
    slider.setAttribute('aria-valuetext', seconds.toFixed(1) + ' seconds');
  }

  function seekBoth(time) {
    videos.forEach(video => {
      if (video.readyState >= 1) video.currentTime = time;
      else {
        pendingSeeks.set(video, time);
        video.preload = 'auto';
        if (video.networkState !== 2) video.load();
      }
    });
    reportTime(time);
  }

  function pause() {
    version++;
    playing = false;
    cancelAnimationFrame(animation);
    videos.forEach(video => video.pause());
    icon(play, false);
    play.setAttribute('aria-label', 'Play both videos');
  }

  function sync() {
    if (!playing) return;
    reportTime(master.currentTime);
    if (!master.seeking && !peer.seeking && master.readyState >= 3 && peer.readyState >= 3 &&
        Math.abs(master.currentTime - peer.currentTime) > .14) peer.currentTime = master.currentTime;
    animation = requestAnimationFrame(sync);
  }

  async function toggle() {
    if (playing) { pause(); return; }
    if (master.ended || master.currentTime >= 19.94) seekBoth(0);
    playing = true;
    const attempt = ++version;
    icon(play, true);
    play.setAttribute('aria-label', 'Pause both videos');
    try {
      await Promise.all(videos.map(video => video.play()));
      if (attempt === version) sync();
    } catch (error) {
      if (attempt !== version) return;
      pause();
      inform('Playback paused. Use Play both videos to try again.');
    }
  }

  videos.forEach(video => {
    video.addEventListener('loadedmetadata', () => {
      if (pendingSeeks.has(video)) {
        video.currentTime = pendingSeeks.get(video);
        pendingSeeks.delete(video);
      }
    });
    video.addEventListener('click', toggle);
  });
  master.addEventListener('ended', () => { pause(); reportTime(20); });
  slider.addEventListener('input', () => seekBoth(Number(slider.value) / 24));
  play.addEventListener('click', toggle);
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) pause(); });
  one('#inspect-pair').addEventListener('click', () => { pause(); showPairs(current); });
  buttons.forEach(button => button.addEventListener('click', () => {
    if (button.dataset.case === current) return;
    pause();
    current = button.dataset.case;
    const data = cases[current];
    pressed(buttons, button);
    one('#baseline-name').textContent = data.baseline;
    one('#vismem-name').textContent = data.ours;
    one('#case-id').textContent = data.id;
    one('#case-copy').textContent = data.copy;
    videos.forEach((video, i) => {
      const variant = i === 0 ? 'compare' : 'vismem';
      pendingSeeks.delete(video);
      video.poster = framesDir + current + '-' + variant + '-open.webp';
      video.preload = 'none';
      video.src = 'assets/media/' + current + '-' + variant + '.mp4';
      video.setAttribute('aria-label', data.title + ', ' + (i === 0 ? data.baseline : data.ours));
      video.load();
    });
    reportTime(0);
  }));
}

const resultTables = {
  baselines: {
    title: 'Baseline comparison on 48 prompt sets', label: 'Method',
    rows: [
      ['Last-frame continuation',39,40,'0.71470','0.43804'], ['MotionContext',40,42,'0.76750','0.39473'],
      ['StoryMem keyframes',45,33,'0.87601','0.25443'], ['VisMem',47,2,'0.97167','0.09557']
    ],
    copy: 'VisMem made 2 annotated state errors, compared with 33 for the StoryMem-inspired keyframe policy on the same generator.'
  },
  ablations: {
    title: 'Memory ablations on 48 prompt sets', label: 'Memory policy',
    rows: [
      ['Auto-Compact',47,6,'0.95876','0.12366'], ['Without frame inspection',47,3,'0.96956','0.09513'],
      ['Uniform reference selection',47,19,'0.95416','0.16650'], ['VisMem',47,2,'0.97167','0.09557']
    ],
    copy: 'Uniform selection filled the same number and types of reference slots as VisMem. It made 19 state errors, compared with 2 for the planner’s selections.'
  },
  planners: {
    title: 'VisMem planner comparison on 48 prompt sets', label: 'Planner',
    rows: [
      ['Qwen3.8-Flash',44,6,'0.96737','0.08628'], ['DeepSeek V4.1 Flash',46,5,'0.96970','0.10829'],
      ['Gemini 3.8 Flash',47,2,'0.97167','0.09557']
    ],
    copy: 'Gemini had the most valid revisits and the fewest annotated state errors. Qwen had the lowest median LPIPS.'
  }
};

function initTables() {
  const choices = all('[data-table]');
  function render(button) {
    const data = resultTables[button.dataset.table];
    pressed(choices, button);
    one('#table-label').textContent = data.title;
    one('#row-label').textContent = data.label;
    one('#result-reading').textContent = data.copy;
    const body = one('#scores tbody');
    body.replaceChildren();
    for (const [i, row] of data.rows.entries()) {
      const tr = body.insertRow();
      if (i === data.rows.length - 1) tr.className = 'ours';
      const name = document.createElement('th');
      name.scope = 'row'; name.textContent = row[0]; tr.append(name);
      tr.insertCell().textContent = row[1] + '/48';
      const cell = tr.insertCell();
      const metric = document.createElement('span'); metric.className = 'error-metric';
      const track = document.createElement('span'); track.className = 'error-track'; track.setAttribute('aria-hidden','true');
      const bar = document.createElement('span'); bar.style.width = (row[2] / 48 * 100) + '%'; track.append(bar);
      metric.append(track, String(row[2])); cell.append(metric);
      tr.insertCell().textContent = row[3];
      tr.insertCell().textContent = row[4];
    }
  }
  choices.forEach(button => button.addEventListener('click', () => render(button)));
  render(choices[0]);
}

function initLongVideo() {
  const video = one('#long-video');
  let requestedTime = null;
  video.addEventListener('loadedmetadata', () => {
    if (requestedTime !== null) { video.currentTime = requestedTime; requestedTime = null; }
  });
  all('[data-long-time]').forEach(button => button.addEventListener('click', () => {
    const time = Number(button.dataset.longTime);
    video.pause();
    if (video.readyState >= 1) video.currentTime = time;
    else {
      requestedTime = time;
      video.preload = 'auto';
      if (video.networkState !== 2) video.load();
    }
    inform('Showing the box at ' + time + ' seconds.');
  }));
}

function initCitation() {
  const copy = one('#copy-cite'), source = one('#citation-text');
  let reset;
  copy.addEventListener('click', async () => {
    clearTimeout(reset);
    let copied = false;
    try { await navigator.clipboard.writeText(source.textContent); copied = true; }
    catch {
      const range = document.createRange();
      range.selectNodeContents(source);
      const selection = window.getSelection();
      selection.removeAllRanges(); selection.addRange(range);
      copied = document.execCommand('copy');
      if (copied) selection.removeAllRanges();
    }
    copy.textContent = copied ? 'Copied ✓' : 'Text selected';
    inform(copied ? 'BibTeX citation copied.' : 'Citation selected. Use your copy shortcut.');
    reset = setTimeout(() => { copy.textContent = 'Copy ⧉'; }, 2200);
  });
}

initTrace();
initComparison();
initTables();
initLongVideo();
initCitation();
if ('IntersectionObserver' in window) {
  const links = all('.topbar nav a');
  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    const link = links.find(a => a.hash === '#' + entry.target.id);
    if (entry.isIntersecting) {
      links.forEach(a => a.removeAttribute('aria-current'));
      link?.setAttribute('aria-current', 'location');
    } else link?.removeAttribute('aria-current');
  }), {rootMargin: '-12% 0px -50% 0px'});
  links.forEach(link => observer.observe(one(link.hash)));
}
