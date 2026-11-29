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

function watchPlaybackArea(element, onChange) {
  let inView = false;
  function report() { onChange(inView && !document.hidden); }
  const observer = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting && entry.intersectionRatio >= .17;
    report();
  }, {threshold: [0, .17]});
  observer.observe(element);
  document.addEventListener('visibilitychange', report);
  motionPreference.addEventListener('change', report);
}

const summaryMethod = 'MotionContext + summary';
const keyframeMethod = 'StoryMem keyframes';
const cases = {
  cafe: { title: 'Street café', group: 'minimax', baseline: summaryMethod, frames: [[108, 576], [108, 576]] },
  bookshop: { title: 'Bookshop', group: 'minimax', baseline: summaryMethod, frames: [[48, 576], [48, 576]] },
  market: { title: 'Market stall', group: 'minimax', baseline: summaryMethod, frames: [[108, 576], [108, 576]] },
  trays: { title: 'Tray swap', group: 'pika', baseline: keyframeMethod, frames: [[241, 479], [244, 479]] },
  clay: { title: 'Clay disk', group: 'pika', baseline: keyframeMethod, frames: [[228, 479], [232, 479]] },
  robot: { title: 'Parking robot', group: 'pika', baseline: keyframeMethod, frames: [[138, 479], [164, 456]] },
  headband: { title: 'Teal headband', group: 'pika', baseline: 'Auto-Compact', frames: [[190, 479], [203, 479]] }
};

const viewer = one('#viewer');
function showPairs(key) {
  const data = cases[key];
  const grid = document.createElement('div');
  grid.className = 'pair-grid';
  ['compare', 'vismem'].forEach((variant, methodIndex) => {
    const column = document.createElement('section');
    const name = methodIndex === 0 ? data.baseline : 'VisMem';
    const title = document.createElement('h4');
    title.textContent = name;
    column.append(title);
    ['before', 'return'].forEach((phase, i) => {
      const fig = document.createElement('figure');
      fig.className = 'frame-pair';
      const img = document.createElement('img');
      img.src = framesDir + key + '-' + variant + '-' + phase + '.webp';
      img.alt = data.title + ', ' + name + ', ' + phase + ' frame.';
      const caption = document.createElement('figcaption');
      caption.textContent = (i ? 'Return' : 'Before') + ' · ' + (data.frames[methodIndex][i] / 24).toFixed(2) + ' s';
      fig.append(caption, img);
      column.append(fig);
    });
    grid.append(column);
  });
  one('#viewer-content').replaceChildren(grid);
  one('#viewer-title').textContent = data.title + ' · frame pairs';
  viewer.showModal();
}
one('#close-viewer').addEventListener('click', () => viewer.close());
viewer.addEventListener('click', event => {
  if (event.target !== viewer) return;
  const rect = viewer.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) viewer.close();
});

function playbackSpeed(select, videos) {
  function apply() {
    const speed = Number(select.value);
    videos.forEach(video => {
      video.defaultPlaybackRate = speed;
      video.playbackRate = speed;
    });
  }
  apply();
  videos.forEach(video => video.addEventListener('loadedmetadata', apply));
  select.addEventListener('change', apply);
  return apply;
}

function initComparison() {
  const videos = [one('#video-compare'), one('#video-vismem')];
  const [master, peer] = videos;
  const play = one('#video-play'), slider = one('#video-scrub'), clock = one('#video-clock');
  const buttons = all('[data-case]'), groups = all('[data-collection]');
  const applySpeed = playbackSpeed(one('#pair-speed'), videos);
  const remembered = {minimax: 'cafe', pika: 'trays'};
  const pendingSeeks = new Map();
  let current = 'cafe', duration = 30;
  let inView = false, userPaused = false, playing = false, version = 0, animation;
  videos.forEach(video => { video.controls = false; });
  one('#transport').hidden = false;

  function reportTime(time) {
    const seconds = Math.min(duration, Math.max(0, time));
    clock.textContent = seconds.toFixed(1).padStart(4, '0') + ' / ' + duration + ' s';
    slider.value = Math.min(Number(slider.max), Math.round(seconds * 24));
    slider.setAttribute('aria-valuetext', seconds.toFixed(1) + ' seconds');
  }

  function seekBoth(time) {
    videos.forEach(video => {
      if (video.readyState >= 1) video.currentTime = time;
      else {
        pendingSeeks.set(video, time);
        video.preload = 'auto';
        if (video.networkState === HTMLMediaElement.NETWORK_IDLE) video.load();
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
        Math.abs(master.currentTime - peer.currentTime) > .18) peer.currentTime = master.currentTime;
    animation = requestAnimationFrame(sync);
  }

  async function start() {
    if (playing) return;
    if (master.ended || master.currentTime >= duration - .05) seekBoth(0);
    playing = true;
    const attempt = ++version;
    icon(play, true);
    play.setAttribute('aria-label', 'Pause both videos');
    try {
      await Promise.all(videos.map(video => video.play()));
      if (attempt === version) sync();
    } catch {
      if (attempt === version) pause();
    }
  }

  function toggle() {
    userPaused = playing;
    if (playing) pause();
    else start();
  }

  function selectCase(key) {
    const data = cases[key];
    remembered[data.group] = key;
    pressed(groups, groups.find(button => button.dataset.collection === data.group));
    pressed(buttons, buttons.find(button => button.dataset.case === key));
    buttons.forEach(button => { button.hidden = cases[button.dataset.case].group !== data.group; });
    if (current === key) return;
    pause();
    current = key;
    duration = data.group === 'minimax' ? 30 : 20;
    slider.max = duration * 24 - 1;
    one('#baseline-name').textContent = data.baseline;
    videos.forEach((video, i) => {
      const variant = i === 0 ? 'compare' : 'vismem';
      pendingSeeks.delete(video);
      video.poster = framesDir + key + '-' + variant + '-open.webp';
      video.preload = 'metadata';
      video.src = 'assets/media/' + key + '-' + variant + '.mp4';
      video.setAttribute('aria-label', data.title + ', ' + (i === 0 ? data.baseline : 'VisMem'));
      video.load();
    });
    applySpeed();
    reportTime(0);
    userPaused = false;
    if (inView && !motionPreference.matches) start();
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
  master.addEventListener('ended', () => { userPaused = true; pause(); reportTime(duration); });
  slider.addEventListener('input', () => seekBoth(Number(slider.value) / 24));
  play.addEventListener('click', toggle);
  one('#inspect-pair').addEventListener('click', () => { userPaused = true; pause(); showPairs(current); });
  buttons.forEach(button => button.addEventListener('click', () => selectCase(button.dataset.case)));
  groups.forEach(button => button.addEventListener('click', () => selectCase(remembered[button.dataset.collection])));
  one('#watch-return').addEventListener('click', () => {
    selectCase('cafe');
    seekBoth(19);
    userPaused = false;
    if (!motionPreference.matches) start();
  });
  watchPlaybackArea(one('.video-grid'), visible => {
    inView = visible;
    if (!visible || motionPreference.matches) pause();
    else if (!userPaused && !viewer.open) start();
  });
}

const resultTables = {
  baselines: {
    title: 'Baseline comparison on 48 prompt sets', label: 'Method',
    rows: [
      ['Last-frame continuation',39,40,'0.71470','0.43804'], ['MotionContext',40,42,'0.76750','0.39473'],
      ['StoryMem keyframes',45,33,'0.87601','0.25443'], ['VisMem',47,2,'0.97167','0.09557']
    ]
  },
  ablations: {
    title: 'Memory ablations on 48 prompt sets', label: 'Memory policy',
    rows: [
      ['Auto-Compact',47,6,'0.95876','0.12366'], ['Without frame inspection',47,3,'0.96956','0.09513'],
      ['Uniform reference selection',47,19,'0.95416','0.16650'], ['VisMem',47,2,'0.97167','0.09557']
    ]
  },
  planners: {
    title: 'VisMem planning model comparison on 48 prompt sets', label: 'Vision-language model',
    rows: [
      ['Qwen3.8-Flash',44,6,'0.96737','0.08628'], ['DeepSeek V4.1 Flash',46,5,'0.96970','0.10829'],
      ['Gemini 3.8 Flash',47,2,'0.97167','0.09557']
    ]
  }
};

function initTables() {
  const choices = all('[data-table]');
  function render(button) {
    const data = resultTables[button.dataset.table];
    pressed(choices, button);
    one('#table-label').textContent = data.title;
    one('#row-label').textContent = data.label;
    const body = one('#scores tbody');
    body.replaceChildren();
    const best = [Math.max, Math.min, Math.max, Math.min].map((choose, column) =>
      choose(...data.rows.map(row => Number(row[column + 1]))));
    for (const row of data.rows) {
      const tr = body.insertRow();
      if (row[0] === 'VisMem' || row[0] === 'Gemini 3.8 Flash') tr.className = 'ours';
      const name = document.createElement('th');
      name.scope = 'row';
      name.textContent = row[0];
      tr.append(name);
      row.slice(1).forEach((value, column) => {
        const cell = tr.insertCell();
        const number = document.createElement(Number(value) === best[column] ? 'strong' : 'span');
        number.textContent = column === 0 ? value + '/48' : String(value);
        if (column !== 1) { cell.append(number); return; }
        const metric = document.createElement('span');
        metric.className = 'error-metric';
        const track = document.createElement('span');
        track.className = 'error-track';
        track.setAttribute('aria-hidden', 'true');
        const bar = document.createElement('span');
        bar.style.width = (Number(value) / 48 * 100) + '%';
        track.append(bar);
        metric.append(track, number);
        cell.append(metric);
      });
    }
  }
  choices.forEach(button => button.addEventListener('click', () => render(button)));
  render(choices[0]);
}

function initLongVideo() {
  const video = one('#long-video');
  playbackSpeed(one('#long-speed'), [video]);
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
