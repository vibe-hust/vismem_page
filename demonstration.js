'use strict';

(() => {
  const clamp = value => Math.min(1, Math.max(0, value));
  const ease = value => value * value * (3 - 2 * value);

  // The film is the clock for the chapter rail, archive and reference transfer.
  function connectFilm(video, button, label, draw, loop = false) {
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
    watchPlaybackArea(video, visible => {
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
    const edges = [0, 3, 6, 8.458];
    beats.forEach((beat, i) => {
      const active = time >= edges[i] && (i === 2 || time < edges[i + 1]);
      if (active) beat.setAttribute('aria-current', 'step');
      else beat.removeAttribute('aria-current');
      beat.style.setProperty('--progress', clamp((time - edges[i]) / (edges[i + 1] - edges[i])));
    });
    cut.style.opacity = clamp((time - 7.47) / .49);
  }
  connectFilm(teaser, one('#teaser-play'), 'café teaser', drawTeaser);

  const studio = one('#studio');
  const video = one('#method-video');
  const screen = one('.monitor-screen'), body = one('.studio-body');
  const windowBox = one('.crop-window'), floating = one('.flying-crop');
  const cropSlot = one('#crop-slot'), endpoint = one('#endpoint-slot');
  const chapterButtons = all('[data-chapter]'), hits = all('[data-hit]');
  const archive = one('.archive-strip'), lookup = one('#lookup');
  const op = one('#method-op'), line = one('#method-line'), clock = one('#source-clock');
  const starts = [0, 3.5, 7, 11, 15.5];
  // Recorded crop in the original 1344 × 768 market frame.
  const region = { x: 134 / 1344, y: 345 / 768, w: 606 / 1344, h: 408 / 768 };
  const archiveTimes = [91, 107, 123, 124].map(frame => frame / 24);
  const events = [
    [0, 'TIMELINE', 'The vendor weighs the greens. VisMem records the scale and its contents.', 'Recording'],
    [3.5, 'read_timeline', 'A new planning window opens. The timeline points back to the weighed greens.', 'Reading timeline'],
    [5.16, 'search_frames("scale")', 'The next shot needs the scale. VisMem searches the first 5.2 seconds.', 'Query · scale'],
    [7, 'inspect_frames', 'The frame at 5.125 s shows the pan, greens and scale together.', 'Frame found'],
    [8.25, 'crop_frame', 'The crop keeps the scale and greens and leaves out the vendor’s earlier pose.', 'Crop selected'],
    [11, 'commit_plan → MiniMax H3', 'The vendor sets the bag beside the scale, with the weighed greens still in the pan.', 'Reference bound']
  ];
  let geometry, currentEvent = -1, currentChapter = -1, lastTime = 0;

  function measure() {
    const canvas = body.getBoundingClientRect(), display = screen.getBoundingClientRect();
    const destination = cropSlot.getBoundingClientRect();
    const targetWidth = Math.min(destination.width - 2, (destination.height - 2) * 606 / 408);
    const targetHeight = targetWidth * 408 / 606;
    geometry = {
      x: display.left - canvas.left + display.width * region.x,
      y: display.top - canvas.top + display.height * region.y,
      width: display.width * region.w, height: display.height * region.h,
      endX: destination.left - canvas.left + (destination.width - targetWidth) / 2,
      endY: destination.top - canvas.top + (destination.height - targetHeight) / 2,
      endWidth: targetWidth, endHeight: targetHeight
    };
    drawStudio(lastTime);
  }

  function placeCrop(time) {
    const outlined = time >= 7 && time < 11;
    windowBox.hidden = !outlined;
    if (outlined) {
      const lock = ease(clamp((time - 7.16) / 1.15));
      windowBox.style.left = (lock * region.x * 100) + '%';
      windowBox.style.top = (lock * region.y * 100) + '%';
      windowBox.style.width = ((1 - lock + lock * region.w) * 100) + '%';
      windowBox.style.height = ((1 - lock + lock * region.h) * 100) + '%';
      windowBox.style.opacity = clamp((time - 7) / .22);
    }
    const flight = clamp((time - 9.12) / 1.37);
    floating.hidden = !geometry || !(flight > 0 && flight < 1);
    if (!floating.hidden) {
      const f = ease(flight), g = geometry;
      const x = g.x + (g.endX - g.x) * f;
      const y = g.y + (g.endY - g.y) * f - Math.sin(Math.PI * f) * 20;
      floating.style.width = g.width + 'px';
      floating.style.height = g.height + 'px';
      floating.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' +
        (1 + (g.endWidth / g.width - 1) * f) + ',' + (1 + (g.endHeight / g.height - 1) * f) + ')';
    }
    cropSlot.classList.toggle('filled', flight >= 1);
  }

  function sourceTime(time, chapter) {
    if (chapter === 0) return (40 + Math.min(83, Math.floor(time * 24))) / 24;
    if (chapter === 1) {
      const frame = Math.floor((time - 3.5) * 24);
      return (frame < 40 ? 362 + frame : 462 + Math.min(19, frame - 40)) / 24;
    }
    if (chapter === 2) return 123 / 24;
    return (481 + Math.min(107, Math.floor((time - 11) * 24))) / 24;
  }

  function drawStudio(time) {
    lastTime = time;
    const chapter = time < 3.5 ? 0 : time < 7 ? 1 : time < 11 ? 2 : 3;
    if (chapter !== currentChapter) {
      currentChapter = chapter;
      pressed(chapterButtons, chapterButtons[chapter]);
      studio.dataset.chapter = chapter;
    }
    chapterButtons.forEach((button, i) => {
      button.style.setProperty('--progress', clamp((time - starts[i]) / (starts[i + 1] - starts[i])));
    });
    const eventIndex = events.findLastIndex(event => time >= event[0]);
    if (eventIndex !== currentEvent) {
      currentEvent = eventIndex;
      const [, operation, caption, status] = events[eventIndex];
      op.textContent = operation;
      line.textContent = caption;
      lookup.textContent = status;
    }
    const source = sourceTime(time, chapter);
    clock.textContent = chapter === 2 ? 'Archive · 05.125 s' : source.toFixed(2).padStart(5, '0') + ' s';
    // The archive is displayed in chronological order. The search reads newest first.
    const scan = [3, 2, 1, 0, 2];
    const hit = time < 5.16 ? -1 : time < 7 ? scan[Math.min(4, Math.floor((time - 5.16) / .36))] : 2;
    hits.forEach((tile, i) => {
      tile.classList.toggle('stored', chapter > 0 || source >= archiveTimes[i]);
      tile.classList.toggle('selected', i === hit);
    });
    archive.style.setProperty('--scan', clamp((time - 5.16) / 1.68));
    endpoint.classList.toggle('filled', time >= 6);
    placeCrop(time);
  }

  const seekMethod = connectFilm(video, one('#method-play'), 'method animation', drawStudio, true);
  chapterButtons.forEach((button, i) => button.addEventListener('click', () => {
    // A paused reader sees the selected operation immediately.
    const preview = [1, 2.4, 1.55, .7];
    seekMethod(starts[i] + (video.paused ? preview[i] : .04));
  }));
  new ResizeObserver(measure).observe(body);
  measure();
})();
