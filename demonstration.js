'use strict';

(() => {
  const clamp = value => Math.min(1, Math.max(0, value));
  const ease = value => value * value * (3 - 2 * value);

  // The film is the clock for the chapter rail, archive and reference transfer.
  function connectFilm(video, button, label, draw, loop = false, playbackArea = video) {
    let request, pendingTime = null, userPaused = false;
    video.controls = false;
    video.loop = loop;
    button.hidden = false;

    function paint() { draw(pendingTime ?? video.currentTime); }
    function updateButton() {
      icon(button, !video.paused);
      const action = video.paused || video.ended ? 'Play' : 'Pause';
      button.setAttribute('aria-label', action + ' ' + label);
      button.title = button.getAttribute('aria-label');
    }
    function tick() {
      paint();
      if (!video.paused && !video.ended) request = requestAnimationFrame(tick);
    }
    function start() { video.play().catch(updateButton); }

    video.addEventListener('playing', () => { cancelAnimationFrame(request); tick(); });
    video.addEventListener('play', updateButton);
    video.addEventListener('pause', () => { cancelAnimationFrame(request); paint(); updateButton(); });
    video.addEventListener('ended', () => { paint(); updateButton(); });
    video.addEventListener('seeked', paint);
    video.addEventListener('loadedmetadata', () => {
      if (pendingTime !== null) {
        video.currentTime = pendingTime;
        pendingTime = null;
      }
      paint();
    });
    button.addEventListener('click', () => {
      userPaused = !video.paused;
      if (userPaused) video.pause();
      else {
        if (video.ended) video.currentTime = 0;
        start();
      }
    });
    watchPlaybackArea(playbackArea, visible => {
      if (!visible || motionPreference.matches) video.pause();
      else if (!userPaused && !video.ended) start();
    });
    paint();
    updateButton();
    function seek(time) {
      if (video.readyState >= 1) video.currentTime = time;
      else {
        pendingTime = time;
        video.preload = 'auto';
        video.load();
      }
      draw(time);
    }
    function replay() {
      userPaused = false;
      seek(0);
      start();
    }
    return {seek, replay};
  }

  const teaser = one('#teaser-video');
  const beats = all('.teaser-beats li');
  const cut = one('.teaser-cut');
  playbackSpeed(one('#teaser-speed'), [teaser]);
  function drawTeaser(time) {
    // Frame 108 holds for the table close-up. The return cuts before the reveal.
    const edges = [0, 694 / 48, 1102 / 48, 1298 / 48];
    beats.forEach((beat, i) => {
      const active = time >= edges[i] && (i === 2 || time < edges[i + 1]);
      if (active) beat.setAttribute('aria-current', 'step');
      else beat.removeAttribute('aria-current');
      beat.style.setProperty('--progress', clamp((time - edges[i]) / (edges[i + 1] - edges[i])));
    });
    cut.style.opacity = ease(clamp((time - 26.03) / .58));
  }
  const teaserFilm = connectFilm(teaser, one('#teaser-play'), 'café teaser', drawTeaser);
  const replay = one('#teaser-replay');
  replay.addEventListener('click', teaserFilm.replay);
  replay.hidden = false;

  const studio = one('#studio');
  const video = one('#method-video');
  playbackSpeed(one('#method-speed'), [video]);
  const desk = one('.reference-desk');
  const inspector = one('.frame-inspector'), outline = one('.crop-window'), floating = one('.flying-crop');
  const inputs = one('.input-pair'), deskTitle = one('#desk-title');
  const cropSlot = one('#crop-slot'), endpoint = one('#endpoint-slot');
  const chapterButtons = all('[data-chapter]'), hits = all('[data-hit]');
  const archive = one('.archive-strip'), lookup = one('#lookup');
  const noteTime = one('#note-time'), noteEntry = one('#note-entry');
  const stateEntry = one('#state-entry'), stateSeen = one('#state-seen'), actor = one('#method-actor');
  const op = one('#method-op'), line = one('#method-line'), clock = one('#source-clock');

  // Presentation time in seconds. The monitor follows one chronological take.
  const recordedAt = (124 - 40) / 24;
  const retrieveAt = (362 - 40) / 24, searchAt = (481 - 40) / 24;
  const hitAt = searchAt + 76 / 48, inspectAt = hitAt + 2.5;
  const cropAt = inspectAt + 1.35, bindAt = inspectAt + 3.9, boundAt = bindAt + 1.45;
  const generateAt = inspectAt + 6, revisitAt = generateAt + 4.5;
  const dissolveAt = revisitAt + 5, endAt = 1854 / 48;
  const starts = [0, retrieveAt, inspectAt, generateAt, endAt];
  const archiveTimes = [91, 107, 123, 124].map(frame => frame / 24);
  const region = {x: 134 / 1344, y: 345 / 768, w: 606 / 1344, h: 408 / 768};
  const events = [
    {at: 0, actor: 'Observation', operation: 'Frame Set', target: 'frames',
      caption: 'Sample the opening clip as the vendor weighs the greens.'},
    {at: recordedAt, actor: 'Tool call', operation: 'commit_plan', target: 'memory',
      caption: 'Save the weighing event and the greens’ location.'},
    {at: retrieveAt, actor: 'Tool call', operation: 'read_timeline', target: 'timeline',
      caption: 'After a context reset, the planner loads STATE.md and reads the weighing event.'},
    {at: searchAt, actor: 'Tool call', operation: 'search_frames("scale")', target: 'frames',
      caption: 'Search the Frame Set before 5.2 s.'},
    {at: hitAt, actor: 'Tool call', operation: 'search_frames("scale")', target: 'frames',
      caption: 'At 5.125 s the vendor’s hands have cleared the pan.'},
    {at: inspectAt, actor: 'Tool call', operation: 'inspect_frames', target: 'inputs',
      caption: 'Open the selected frame to check the pan.'},
    {at: cropAt, actor: 'Tool call', operation: 'crop_frame', target: 'inputs',
      caption: 'Keep the scale and greens. Exclude the earlier pose.'},
    {at: bindAt, actor: 'Tool call', operation: 'commit_plan', target: 'inputs',
      caption: 'Bind the latest frame and selected crop to the generator.'},
    {at: generateAt, actor: 'Generator', operation: 'MiniMax H3', target: 'inputs',
      caption: 'Continue from the latest frame, using the crop for the scale’s appearance.'},
    {at: revisitAt, actor: 'Output', operation: 'Revisit', target: 'state',
      caption: 'The bag returns. The weighed greens are still in the pan.'}
  ];
  let geometry, currentEvent = -1, currentChapter = -1, lastTime = 0, settledEntry = false;

  function progress(time, from, to) { return clamp((time - from) / (to - from)); }

  function fitInside(rect, ratio) {
    const w = Math.min(rect.w, rect.h * ratio), h = w / ratio;
    return {x: rect.x + (rect.w - w) / 2, y: rect.y + (rect.h - h) / 2, w, h};
  }

  function measure() {
    const box = desk.getBoundingClientRect();
    if (!box.width || !box.height) return;
    function relative(element, inset = 0) {
      const rect = element.getBoundingClientRect();
      return {x: rect.left - box.left + inset, y: rect.top - box.top + inset,
        w: rect.width - 2 * inset, h: rect.height - 2 * inset};
    }
    const photo = fitInside({x: 0, y: 0, w: box.width, h: box.height}, 7 / 4);
    const crop = {x: photo.x + photo.w * region.x, y: photo.y + photo.h * region.y,
      w: photo.w * region.w, h: photo.h * region.h};
    geometry = {tile: relative(one('img', hits[2])), photo, crop, slot: fitInside(relative(cropSlot, 1), 606 / 408)};
    inspector.style.width = photo.w + 'px';
    inspector.style.height = photo.h + 'px';
    floating.style.width = crop.w + 'px';
    floating.style.height = crop.h + 'px';
    drawStudio(lastTime);
  }

  function moveImage(element, base, from, to, fraction) {
    const lerp = (a, b) => a + (b - a) * fraction;
    const x = lerp(from.x, to.x), y = lerp(from.y, to.y);
    element.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' +
      lerp(from.w, to.w) / base.w + ',' + lerp(from.h, to.h) / base.h + ')';
  }

  function showInspection(time) {
    const open = ease(progress(time, inspectAt, inspectAt + 1.25));
    const carry = ease(progress(time, bindAt, boundAt));
    const fade = ease(progress(time, bindAt, bindAt + .8));
    const closing = ease(progress(time, dissolveAt, endAt));
    const reduced = motionPreference.matches;
    const inspecting = time >= inspectAt && time < bindAt + .8;
    inputs.style.opacity = ((1 - open + fade) * (1 - closing)).toFixed(3);
    deskTitle.textContent = time >= inspectAt && time < bindAt ? 'Archived frame · 5.125 s' : 'Generator inputs';
    endpoint.classList.toggle('filled', time >= searchAt);
    cropSlot.classList.toggle('filled', time >= boundAt || (reduced && time >= bindAt));
    inspector.hidden = !geometry || !inspecting;
    if (!inspector.hidden) {
      moveImage(inspector, geometry.photo, geometry.tile, geometry.photo, reduced ? 1 : open);
      inspector.style.opacity = 1 - fade;
      const lock = ease(progress(time, cropAt, cropAt + 1.25));
      outline.hidden = time < cropAt;
      outline.style.left = lock * region.x * 100 + '%';
      outline.style.top = lock * region.y * 100 + '%';
      outline.style.width = (1 - lock + lock * region.w) * 100 + '%';
      outline.style.height = (1 - lock + lock * region.h) * 100 + '%';
      outline.style.opacity = progress(time, cropAt, cropAt + .3);
    }
    floating.hidden = !geometry || reduced || !(time >= bindAt && time < boundAt);
    if (!floating.hidden) moveImage(floating, geometry.crop, geometry.crop, geometry.slot, carry);
  }

  function sourceTime(time) {
    if (time < searchAt) return (40 + Math.floor(time * 24)) / 24;
    if (time < generateAt) return 20;
    return Math.min(588, 481 + Math.floor((time - generateAt) * 24)) / 24;
  }

  function drawStudio(time) {
    lastTime = time;
    const chapter = time < retrieveAt ? 0 : time < inspectAt ? 1 : time < generateAt ? 2 : 3;
    if (chapter !== currentChapter) {
      currentChapter = chapter;
      pressed(chapterButtons, chapterButtons[chapter]);
      studio.dataset.chapter = chapter;
    }
    chapterButtons.forEach((button, i) =>
      button.style.setProperty('--progress', progress(time, starts[i], starts[i + 1])));
    const eventIndex = events.findLastIndex(event => time >= event.at);
    if (eventIndex !== currentEvent) {
      if (currentEvent !== -1) revealUpdate(line);
      currentEvent = eventIndex;
      const event = events[eventIndex];
      actor.textContent = event.actor;
      op.textContent = event.operation;
      op.classList.toggle('tool-name', event.actor === 'Tool call');
      line.textContent = event.caption;
      studio.dataset.target = event.target;
      lookup.textContent = time >= searchAt ? '4 of 5 matches' : time >= recordedAt ? 'Stored frames' : 'Collecting frames';
    }
    const source = sourceTime(time);
    const settled = time >= recordedAt;
    if (settled !== settledEntry) {
      settledEntry = settled;
      noteTime.textContent = settled ? '2.92–5.125 s' : '0–2.92 s';
      noteEntry.textContent = settled ? 'Vendor releases the greens.' : 'Vendor lowers the greens.';
      stateEntry.textContent = settled ? 'Greens in the scale pan.' : 'Awaiting first observation.';
      stateSeen.textContent = settled ? 'Last seen 5.125 s' : '';
    }
    clock.textContent = (time >= revisitAt ? 'Revisit · ' : '') + source.toFixed(2).padStart(5, '0') + ' s';
    clock.style.opacity = 1 - ease(progress(time, dissolveAt, endAt));

    // The real search returns the newest candidates first. Only the confirmed hit pulses.
    const scan = progress(time, searchAt, hitAt);
    const hit = time < searchAt ? -1 : time < hitAt ? 3 - Math.min(3, Math.floor(scan * 4)) : 2;
    const lock = progress(time, hitAt, hitAt + 2.35);
    const pulse = motionPreference.matches ? 0 : Math.sin(3 * Math.PI * lock) ** 2;
    hits[2].style.setProperty('--ring-size', (pulse * 4.5).toFixed(2) + 'px');
    hits[2].style.setProperty('--ring-alpha', (pulse * .82).toFixed(3));
    hits.forEach((tile, i) => {
      tile.classList.toggle('stored', source >= archiveTimes[i]);
      tile.classList.toggle('selected', i === hit);
    });
    archive.style.setProperty('--scan', scan);
    showInspection(time);
  }

  const methodFilm = connectFilm(video, one('#method-play'), 'method animation', drawStudio, true, studio);
  const chapterPreviews = [2, hitAt + .3, cropAt + 1.45, revisitAt + 1.8];
  chapterButtons.forEach((button, i) => button.addEventListener('click', () => {
    // Manual stepping also works when autoplay is disabled.
    methodFilm.seek(video.paused ? chapterPreviews[i] : starts[i] + .04);
  }));
  const layout = new ResizeObserver(measure);
  layout.observe(one('.studio-body'));
  layout.observe(one('.memory-files'));
  measure();
})();
