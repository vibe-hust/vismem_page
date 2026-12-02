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

// Each entry names a web encode and its two source-frame checkpoints at 24 fps.
const clip = (asset, before, revisit) => ({asset, before, revisit});
const cases = {
  cafe: {
    title: 'Street café', group: 'minimax',
    clips: {
      vismem: clip('cafe-vismem', 108, 600),
      story: clip('cafe-storymem', 108, 504),
      compact: clip('cafe-compare', 108, 576),
      motion: clip('cafe-motioncontext', 108, 576),
      last: clip('cafe-last-frame', 108, 600)
    }
  },
  florist: {
    title: 'Flower shop', group: 'minimax',
    clips: {
      vismem: clip('florist-vismem', 108, 576),
      story: clip('florist-storymem', 108, 648),
      compact: clip('florist-compare', 108, 576),
      motion: clip('florist-motioncontext', 108, 576),
      last: clip('florist-last-frame', 108, 648)
    }
  },
  market: {
    title: 'Market stall', group: 'minimax',
    clips: {
      vismem: clip('market-vismem', 108, 576),
      story: clip('market-storymem', 108, 504),
      compact: clip('market-compare', 108, 576),
      motion: clip('market-motioncontext', 108, 576),
      last: clip('market-last-frame', 108, 576)
    }
  },
  trays: {
    title: 'Tray swap', group: 'pika',
    clips: {
      vismem: clip('trays-vismem', 244, 479),
      story: clip('trays-compare', 241, 479),
      compact: clip('trays-compact', 232, 479),
      motion: clip('trays-motioncontext', 232, 479),
      last: clip('trays-last-frame', 252, 479)
    }
  },
  clay: {
    title: 'Clay disk', group: 'pika',
    clips: {
      vismem: clip('clay-vismem', 232, 479),
      story: clip('clay-compare', 228, 479),
      compact: clip('clay-compact', 240, 479),
      motion: clip('clay-motioncontext', 232, 456),
      last: clip('clay-last-frame', 228, 456)
    }
  },
  robot: {
    title: 'Parking robot', group: 'pika',
    clips: {
      vismem: clip('robot-vismem', 164, 456),
      story: clip('robot-compare', 138, 479),
      compact: clip('robot-compact', 150, 479),
      motion: clip('robot-motioncontext', 105, 479),
      last: clip('robot-last-frame', 120, 479)
    }
  },
  headband: {
    title: 'Teal headband', group: 'pika',
    clips: {
      vismem: clip('headband-vismem', 203, 479),
      story: clip('headband-storymem', 185, 453),
      compact: clip('headband-compare', 190, 479),
      motion: clip('headband-motioncontext', 179, 479),
      last: clip('headband-last-frame', 190, 479)
    }
  }
};

function revealUpdate(element) {
  if (motionPreference.matches || !window.VisMemMotion) return;
  VisMemMotion.animate(element, {opacity: [.7, 1], transform: ['translateY(4px)', 'translateY(0)']},
    {duration: .22, ease: [.2, .8, .2, 1]});
}

function playbackSpeed(group, videos, initialSpeed = 1) {
  const marker = document.createElement('span');
  marker.className = 'speed-marker';
  marker.setAttribute('aria-hidden', 'true');
  group.append(marker);
  let speed = initialSpeed;
  group.style.setProperty('--speed-index', speed - 1);
  function apply() {
    videos.forEach(video => {
      video.defaultPlaybackRate = speed;
      video.playbackRate = speed;
    });
  }
  for (const value of [1, 2, 3, 4]) {
    const label = document.createElement('label');
    const radio = document.createElement('input');
    const caption = document.createElement('span');
    radio.type = 'radio';
    radio.name = group.id;
    radio.value = String(value);
    radio.checked = value === speed;
    caption.textContent = value + '×';
    label.append(radio, caption);
    group.append(label);
    radio.addEventListener('change', () => {
      speed = value;
      group.style.setProperty('--speed-index', value - 1);
      apply();
    });
  }
  apply();
  videos.forEach(video => video.addEventListener('loadedmetadata', apply));
  group.parentElement.hidden = false;
  return apply;
}

function enableFrameLenses(pair) {
  const clear = () => pair.classList.remove('has-lens');
  for (const button of all('.frame-zoom', pair)) {
    function move(event) {
      if (event.pointerType !== 'mouse') return;
      const rect = button.getBoundingClientRect();
      const percent = n => Math.max(0, Math.min(100, n * 100)) + '%';
      pair.style.setProperty('--pointer-x', percent((event.clientX - rect.left) / rect.width));
      pair.style.setProperty('--pointer-y', percent((event.clientY - rect.top) / rect.height));
      pair.style.setProperty('--radius', Math.min(70, rect.height * .44) + 'px');
      pair.classList.add('has-lens');
    }
    button.addEventListener('pointerenter', move);
    button.addEventListener('pointermove', move);
    button.addEventListener('pointerleave', clear);
    button.addEventListener('pointercancel', clear);
    button.addEventListener('click', clear);
  }
}

function initComparison() {
  const grid = one('.method-grid');
  const tracks = all('.comparison-card', grid).map(card => ({
    method: card.dataset.method,
    card,
    name: one('h3', card).textContent.trim(),
    video: one('video', card),
    frames: all('.frame-pair', card),
    asset: card.dataset.asset || null,
    pendingTime: null
  }));
  const viewer = one('#frame-viewer');
  const enlarged = one('img', viewer);
  let resumeAfterViewing = false;
  const master = tracks.find(track => track.method === 'vismem');
  const play = one('#video-play'), slider = one('#video-scrub'), clock = one('#video-clock');
  const caseButtons = all('[data-case]'), groupButtons = all('[data-collection]');
  const rate = one('#pair-speed'), focus = one('#method-focus');
  const applySpeed = playbackSpeed(rate, tracks.map(track => track.video));
  const remembered = {minimax: 'cafe', pika: 'trays'};
  let current = 'cafe', duration = 30, visible = [];
  let inView = false, userPaused = false, playing = false, version = 0, animation;

  const agent = initAgentView(master.card, () => {
    const resume = playing;
    const snapshot = {key: current, scene: cases[current],
      speed: master.video.playbackRate, resume: () => { if (resume && inView && !document.hidden) start(); }};
    pause();
    return snapshot;
  });

  function reportTime(time) {
    const seconds = Math.min(duration, Math.max(0, time));
    clock.textContent = seconds.toFixed(1).padStart(4, '0') + ' / ' + duration + ' s';
    slider.value = Math.min(Number(slider.max), Math.round(seconds * 24));
    slider.setAttribute('aria-valuetext', seconds.toFixed(1) + ' seconds');
  }

  function seekTrack(track, time) {
    const video = track.video;
    if (video.readyState >= 1) {
      track.pendingTime = null;
      video.currentTime = time;
    } else {
      track.pendingTime = time;
      video.preload = 'auto';
      if (video.networkState === HTMLMediaElement.NETWORK_IDLE) video.load();
    }
  }

  function seekAll(time) {
    visible.forEach(track => seekTrack(track, time));
    reportTime(time);
  }

  function alignFollowers(time) {
    visible.forEach(track => { if (track !== master) seekTrack(track, time); });
    reportTime(time);
  }

  function pause() {
    version++;
    playing = false;
    cancelAnimationFrame(animation);
    visible.forEach(track => track.video.pause());
    icon(play, false);
    play.setAttribute('aria-label', 'Play comparison');
  }

  function sync() {
    if (!playing) return;
    const leader = master.video, time = leader.currentTime;
    reportTime(time);
    if (!leader.seeking && leader.readyState >= 3) {
      for (const {video} of visible) {
        if (video !== leader && !video.seeking && video.readyState >= 3 &&
            Math.abs(video.currentTime - time) > .16) video.currentTime = time;
      }
    }
    animation = requestAnimationFrame(sync);
  }

  async function start() {
    if (playing || viewer.open || agent.open) return;
    if (master.video.ended || master.video.currentTime >= duration) seekAll(0);
    playing = true;
    const attempt = ++version;
    icon(play, true);
    play.setAttribute('aria-label', 'Pause comparison');
    try {
      await Promise.all(visible.map(track => track.video.play()));
      if (attempt === version) sync();
    } catch {
      if (attempt === version) pause();
    }
  }

  function toggle() {
    userPaused = playing;
    if (playing) {
      pause();
      alignFollowers(master.pendingTime ?? master.video.currentTime);
    } else start();
  }

  function loadTrack(track, clip) {
    if (track.asset === clip.asset) return;
    const {video} = track;
    track.asset = clip.asset;
    track.pendingTime = null;
    video.poster = framesDir + clip.asset + '-open.webp';
    video.preload = inView ? 'metadata' : 'none';
    video.src = 'assets/media/' + clip.asset + '.mp4';
    video.setAttribute('aria-label', cases[current].title + ', ' + track.name);
    video.load();
    track.frames.forEach((figure, i) => {
      const phase = i === 0 ? 'before' : 'return';
      const seconds = (i === 0 ? clip.before : clip.revisit) / 24;
      const image = one('img', figure), stamp = one('time', figure);
      image.src = framesDir + clip.asset + '-' + phase + '.webp';
      image.parentElement.style.setProperty('--frame-image', 'url("' + image.src + '")');
      image.alt = cases[current].title + ', ' + track.name + ', ' + phase + ' frame.';
      stamp.dateTime = 'PT' + seconds.toFixed(3) + 'S';
      stamp.textContent = seconds.toFixed(2) + ' s';
    });
  }

  function renderView() {
    const clips = cases[current].clips;
    const selected = focus.value || 'all';
    visible = [];
    for (const track of tracks) {
      const clip = clips[track.method];
      const show = clip && (selected === 'all' || track === master || selected === track.method);
      one('.pair-column', track.card).classList.remove('has-lens');
      track.card.hidden = !show;
      if (show) {
        loadTrack(track, clip);
        visible.push(track);
      } else if (track.asset && track.asset !== clip?.asset) {
        // Release the previous scene's decoder. A hidden view of the current scene can be reused.
        track.asset = null;
        track.pendingTime = null;
        track.video.removeAttribute('src');
        track.video.removeAttribute('poster');
        track.video.load();
      }
    }
    grid.dataset.count = visible.length;
    applySpeed();
  }

  function configureFocus() {
    const available = cases[current].clips;
    const selected = focus.value;
    focus.replaceChildren(new Option('All methods', 'all'));
    for (const track of tracks) {
      if (track !== master && available[track.method]) focus.add(new Option(track.name, track.method));
    }
    focus.value = available[selected] ? selected : 'all';
  }

  function selectCase(key) {
    if (key === current) return;
    agent.cancelHover();
    pause();
    current = key;
    const data = cases[key];
    remembered[data.group] = key;
    duration = data.group === 'minimax' ? 30 : 20;
    slider.max = duration * 24 - 1;
    pressed(groupButtons, groupButtons.find(button => button.dataset.collection === data.group));
    pressed(caseButtons, caseButtons.find(button => button.dataset.case === key));
    caseButtons.forEach(button => { button.hidden = cases[button.dataset.case].group !== data.group; });
    configureFocus();
    renderView();
    revealUpdate(grid);
    reportTime(0);
    userPaused = false;
    if (inView && !motionPreference.matches) start();
  }

  tracks.forEach(track => {
    for (const figure of track.frames) {
      const image = one('img', figure);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'frame-zoom';
      button.style.setProperty('--frame-image', 'url("' + image.src + '")');
      button.setAttribute('aria-haspopup', 'dialog');
      image.replaceWith(button);
      button.append(image);
      button.addEventListener('click', () => {
        const phase = one('figcaption span', figure).textContent;
        const time = one('time', figure).textContent;
        one('#frame-viewer-title').textContent = [cases[current].title, track.name, phase, time].join(' · ');
        enlarged.src = image.src;
        enlarged.alt = image.alt;
        resumeAfterViewing = playing;
        pause();
        viewer.showModal();
      });
    }
    enableFrameLenses(one('.pair-column', track.card));
    track.video.controls = false;
    track.video.addEventListener('loadedmetadata', () => {
      if (track.pendingTime !== null) seekTrack(track, track.pendingTime);
    });
    track.video.addEventListener('click', toggle);
  });
  viewer.addEventListener('click', event => {
    if (event.target === viewer) viewer.close();
  });
  viewer.addEventListener('close', () => {
    if (resumeAfterViewing && inView) start();
  });
  master.video.addEventListener('ended', () => {
    userPaused = true;
    pause();
    alignFollowers(duration);
  });
  slider.addEventListener('input', () => {
    if (!playing) userPaused = true;
    seekAll(Number(slider.value) / 24);
  });
  play.addEventListener('click', toggle);
  focus.addEventListener('change', () => {
    const resume = playing;
    const time = master.pendingTime ?? master.video.currentTime;
    pause();
    renderView();
    alignFollowers(time);
    if (resume) start();
  });
  caseButtons.forEach(button => button.addEventListener('click', () => selectCase(button.dataset.case)));
  groupButtons.forEach(button => button.addEventListener('click', () => selectCase(remembered[button.dataset.collection])));
  one('#watch-return').addEventListener('click', () => {
    selectCase('cafe');
    seekAll(19);
    userPaused = false;
    if (inView && !motionPreference.matches) start();
  });

  configureFocus();
  renderView();
  one('#transport').hidden = false;
  one('.method-focus').hidden = false;
  watchPlaybackArea(grid, visibleOnScreen => {
    inView = visibleOnScreen;
    if (!inView) agent.cancelHover();
    if (!inView || motionPreference.matches) pause();
    else if (!userPaused) start();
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
  video.controlsList?.add('noplaybackrate');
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
