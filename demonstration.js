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
      button.classList.toggle('replay', video.ended);
      const action = video.ended ? 'Replay' : video.paused ? 'Play' : 'Pause';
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
    return function seek(time) {
      if (video.readyState >= 1) video.currentTime = time;
      else {
        pendingTime = time;
        video.preload = 'auto';
        video.load();
      }
      draw(time);
    };
  }

  const teaser = one('#teaser-video');
  const beats = all('.teaser-beats li');
  const cut = one('.teaser-cut');
  function drawTeaser(time) {
    // The two-speed edit holds source frame 108 for a 4.5-second table close-up.
    const edges = [0, 455 / 48, 659 / 48, 787 / 48];
    beats.forEach((beat, i) => {
      const active = time >= edges[i] && (i === 2 || time < edges[i + 1]);
      if (active) beat.setAttribute('aria-current', 'step');
      else beat.removeAttribute('aria-current');
      beat.style.setProperty('--progress', clamp((time - edges[i]) / (edges[i + 1] - edges[i])));
    });
    cut.style.opacity = ease(clamp((time - 15.38) / .58));
  }
  connectFilm(teaser, one('#teaser-play'), 'café teaser', drawTeaser);

  const studio = one('#studio');
  const video = one('#method-video');
  const desk = one('.reference-desk');
  const inspector = one('.frame-inspector'), outline = one('.crop-window'), floating = one('.flying-crop');
  const inputs = one('.input-pair'), deskTitle = one('#desk-title');
  const cropSlot = one('#crop-slot'), endpoint = one('#endpoint-slot');
  const chapterButtons = all('[data-chapter]'), hits = all('[data-hit]');
  const archive = one('.archive-strip'), lookup = one('#lookup');
  const op = one('#method-op'), line = one('#method-line'), clock = one('#source-clock');

  // Presentation time in seconds. The monitor follows one chronological take.
  const retrieveAt = 406 / 48, searchAt = 644 / 48;
  const hitAt = 15, inspectAt = 17.5, bindAt = 21.4, boundAt = 22.85;
  const generateAt = 23.5, revisitAt = 28, dissolveAt = 33, endAt = 1616 / 48;
  const starts = [0, retrieveAt, inspectAt, generateAt, endAt];
  const archiveTimes = [91, 107, 123, 124].map(frame => frame / 24);
  const region = {x: 134 / 1344, y: 345 / 768, w: 606 / 1344, h: 408 / 768};
  const events = [
    [0, 'TIMELINE', 'The vendor weighs the greens. VisMem records the scale and its contents.', 'Recording'],
    [retrieveAt, 'read_timeline', 'A new planning window opens. The timeline points back to the weighed greens.', 'Reading timeline'],
    [searchAt, 'search_frames("scale")', 'The next shot needs the scale. VisMem searches the first 5.2 seconds.', 'Query · scale'],
    [hitAt, 'search_frames("scale")', 'The frame at 5.125 s shows the greens resting on the scale.', 'Match · 5.125 s'],
    [inspectAt, 'inspect_frames', 'VisMem opens the archived frame while the current shot waits at the bag rack.', 'Frame found'],
    [18.85, 'crop_frame', 'The crop keeps the pan, scale and greens and leaves out the vendor’s earlier pose.', 'Crop selected'],
    [bindAt, 'commit_plan', 'The last frame and the selected crop become the two visual inputs.', 'Binding crop'],
    [generateAt, 'MiniMax H3', 'The vendor carries the bag back to the scale.', 'Reference bound'],
    [revisitAt, 'Revisit', 'The weighed greens are still in the pan beside the bag.', 'Reference bound']
  ];
  let geometry, currentEvent = -1, currentChapter = -1, lastTime = 0;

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
    const open = ease(progress(time, inspectAt, 18.75));
    const carry = ease(progress(time, bindAt, boundAt));
    const fade = ease(progress(time, bindAt, 22.2));
    const closing = ease(progress(time, dissolveAt, endAt));
    const reduced = motionPreference.matches;
    const inspecting = time >= inspectAt && time < 22.2;
    inputs.style.opacity = ((1 - open + fade) * (1 - closing)).toFixed(3);
    deskTitle.textContent = time >= inspectAt && time < bindAt ? 'Archived frame · 5.125 s' : 'Generator inputs';
    endpoint.classList.toggle('filled', time >= searchAt);
    cropSlot.classList.toggle('filled', time >= boundAt || (reduced && time >= bindAt));
    inspector.hidden = !geometry || !inspecting;
    if (!inspector.hidden) {
      moveImage(inspector, geometry.photo, geometry.tile, geometry.photo, reduced ? 1 : open);
      inspector.style.opacity = 1 - fade;
      const lock = ease(progress(time, 18.85, 20.1));
      outline.hidden = time < 18.85;
      outline.style.left = lock * region.x * 100 + '%';
      outline.style.top = lock * region.y * 100 + '%';
      outline.style.width = (1 - lock + lock * region.w) * 100 + '%';
      outline.style.height = (1 - lock + lock * region.h) * 100 + '%';
      outline.style.opacity = progress(time, 18.85, 19.15);
    }
    floating.hidden = !geometry || reduced || !(time >= bindAt && time < boundAt);
    if (!floating.hidden) moveImage(floating, geometry.crop, geometry.crop, geometry.slot, carry);
  }

  function sourceTime(time) {
    if (time < 3.5) return (40 + Math.floor(time * 24)) / 24;
    if (time < retrieveAt) return (124 + Math.floor((time - 3.5) * 48)) / 24;
    if (time < searchAt) return (362 + Math.floor((time - retrieveAt) * 24)) / 24;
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
    const eventIndex = events.findLastIndex(event => time >= event[0]);
    if (eventIndex !== currentEvent) {
      currentEvent = eventIndex;
      const [, operation, caption, status] = events[eventIndex];
      op.textContent = operation;
      line.textContent = caption;
      lookup.textContent = status;
    }
    const source = sourceTime(time);
    clock.textContent = (time >= revisitAt ? 'Revisit · ' : '') + source.toFixed(2).padStart(5, '0') + ' s';
    clock.style.opacity = 1 - ease(progress(time, dissolveAt, endAt));

    // The real search returns the newest candidates first. Only the confirmed hit pulses.
    const scan = progress(time, searchAt, hitAt);
    const hit = time < searchAt ? -1 : time < hitAt ? 3 - Math.min(3, Math.floor(scan * 4)) : 2;
    const lock = progress(time, hitAt, 17.35);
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

  const seekMethod = connectFilm(video, one('#method-play'), 'method animation', drawStudio, true, studio);
  const chapterPreviews = [2, hitAt + .3, 20.3, revisitAt + 1.8];
  chapterButtons.forEach((button, i) => button.addEventListener('click', () => {
    // Manual stepping also works when autoplay is disabled.
    seekMethod(video.paused ? chapterPreviews[i] : starts[i] + .04);
  }));
  new ResizeObserver(measure).observe(one('.studio-body'));
  measure();
})();
