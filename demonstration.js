'use strict';

let openCaseStudio;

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
    if (playbackArea) watchPlaybackArea(playbackArea, visible => {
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

  function marketTrace() {
    // Presentation time in seconds. The monitor follows one chronological take.
    const recordedAt = (124 - 40) / 24;
    const retrieveAt = (362 - 40) / 24, searchAt = (481 - 40) / 24;
    const hitAt = searchAt + 76 / 48, inspectAt = hitAt + 2.5;
    const cropAt = inspectAt + 1.35, bindAt = inspectAt + 3.9, boundAt = bindAt + 1.45;
    const generateAt = inspectAt + 6, revisitAt = generateAt + 4.5;
    const dissolveAt = revisitAt + 5, endAt = 1854 / 48;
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
    return {recordedAt, retrieveAt, searchAt, hitAt, inspectAt, cropAt, bindAt, boundAt,
      generateAt, revisitAt, dissolveAt, endAt, events,
      previews: [2, hitAt + .3, cropAt + 1.45, revisitAt + 1.8],
      entries: ['Vendor lowers the greens.', 'Vendor releases the greens.'],
      ranges: ['0–2.92 s', '2.92–5.125 s'], state: 'Greens in the scale pan.',
      found: '4 of 5 matches', clock(time) {
        if (time < searchAt) return (40 + Math.floor(time * 24)) / 24;
        if (time < generateAt) return 20;
        return Math.min(588, 481 + Math.floor((time - generateAt) * 24)) / 24;
      }
    };
  }

  const timeLabel = seconds => Number(seconds.toFixed(3)) + ' s';

  // Stage positions illustrate the recorded reference choice on the source film's clock.
  function caseTrace(key, scene) {
    const data = returnLookups[key], mini = scene.group === 'minimax';
    const generator = mini ? 'MiniMax H3' : 'Pika H3 Flex';
    const recordedAt = data.frame / 24, generateAt = (mini ? 481 : 362) / 24;
    const untilCut = fraction => recordedAt + (generateAt - recordedAt) * fraction;
    const retrieveAt = untilCut(.19), searchAt = untilCut(.32), hitAt = untilCut(.45);
    const inspectAt = untilCut(.58), cropAt = untilCut(.70), bindAt = untilCut(.84), boundAt = untilCut(.97);
    const endAt = mini ? 30 : 20, revisitAt = scene.clips.vismem.revisit / 24;
    const entries = timelineEntries[key], crop = data.boxes.length > 0;
    return {recordedAt, retrieveAt, searchAt, hitAt, inspectAt, cropAt, bindAt, boundAt,
      generateAt, revisitAt, endAt, entries, state: data.state, found: 'Selected reference',
      ranges: ['', timeLabel(recordedAt)], clock: time => time,
      previews: [recordedAt, hitAt, (cropAt + bindAt) / 2, revisitAt + .5 / 24],
      events: [
        {at: 0, actor: 'Observation', operation: 'Frame Set', target: 'frames', caption: entries[0]},
        {at: recordedAt, actor: 'Scene memory', operation: 'STATE.md', target: 'memory', caption: data.state},
        {at: retrieveAt, actor: 'Scene memory', operation: 'TIMELINE.md', target: 'timeline', caption: data.retrieve},
        {at: searchAt, actor: 'Lookup', operation: 'Frame Set', target: 'frames', caption: 'Find the earlier view for the return.'},
        {at: hitAt, actor: 'Frame Set', operation: 'Retrieved frame', target: 'frames', caption: 'Inspect the frame at ' + timeLabel(recordedAt) + '.'},
        {at: inspectAt, actor: 'Visual reference', operation: 'Inspect frame', target: 'inputs', caption: data.bind},
        {at: cropAt, actor: crop ? 'Tool call' : 'Visual reference', operation: crop ? 'crop_frame' : 'Select full frame', target: 'inputs', caption: data.bind},
        {at: bindAt, actor: 'Tool call', operation: 'commit_plan', target: 'inputs', caption: 'Bind the visual reference' + (data.boxes.length > 1 ? 's' : '') + ' alongside the latest frame.'},
        {at: generateAt, actor: 'Generator', operation: generator, target: 'inputs', caption: 'Use the bound inputs to generate the return.'},
        {at: revisitAt, actor: 'Output', operation: 'Revisit', target: 'state', caption: data.outcome}
      ]};
  }

  const inlineStudio = one('#studio');
  const template = inlineStudio.cloneNode(true);

  function mountStudio(studio, key, scene, inDialog = false, speed = 1) {
    const q = selector => one(selector, studio);
    const parts = Object.fromEntries(all('[id]', studio).map(el => [el.id, el]));
    if (inDialog) {
      studio.removeAttribute('id');
      studio.setAttribute('aria-label', scene.title + ' memory lookup');
      for (const el of Object.values(parts)) el.id = 'agent-' + el.id;
      for (const el of all('[aria-labelledby]', studio))
        el.setAttribute('aria-labelledby', 'agent-' + el.getAttribute('aria-labelledby'));
      const title = q('.studio-title');
      title.id = 'agent-scene';
      title.textContent = scene.title;
      const form = document.createElement('form');
      form.method = 'dialog';
      form.innerHTML = '<button class="agent-close" type="submit" aria-label="Close agent view" autofocus>×</button>';
      q('.film-controls').append(form);
    }
    const data = returnLookups[key], market = key === 'market';
    const trace = market ? marketTrace() : caseTrace(key, scene);
    const {recordedAt, retrieveAt, searchAt, hitAt, inspectAt, cropAt, bindAt, boundAt,
      generateAt, revisitAt, endAt, events} = trace;
    const starts = [0, retrieveAt, inspectAt, generateAt, endAt];
    const archive = archiveFrames[key], selected = archive.indexOf(data.frame);
    const desk = q('.reference-desk'), inspector = q('.frame-inspector'), pair = q('.input-pair');
    const chapters = all('.chapters button', studio), hits = all('[data-hit]', studio);
    const endpoint = parts['endpoint-slot'], video = parts['method-video'];
    const asset = suffix => 'assets/lookup/' + key + '-' + suffix + '.webp';
    if (inDialog) video.preload = 'auto';
    const whole = !data.boxes.length;
    if (!market) {
      const clip = scene.clips.vismem;
      video.src = 'assets/media/' + clip.asset + '.mp4';
      video.poster = framesDir + clip.asset + '-open.webp';
      video.setAttribute('aria-label', scene.title + ' with its memory lookup');
      for (const [i, tile] of hits.entries()) {
        const frame = archive[i], img = one('img', tile);
        img.src = asset(i === selected ? 'archive' : frame);
        img.alt = scene.title + ' at ' + timeLabel(frame / 24);
        one('figcaption', tile).textContent = timeLabel(frame / 24);
      }
      one('img', inspector).src = asset('archive');
      one('img', endpoint).src = asset('endpoint');
      one('img', endpoint).alt = 'Latest frame before the return in ' + scene.title;
      if (whole) chapters[2].firstChild.nodeValue = 'Select';
      one('small', chapters[3]).textContent = scene.group === 'minimax' ? 'MiniMax H3' : 'Pika H3 Flex';
    }

    const slotTemplate = parts['crop-slot'].parentElement;
    const refs = data.labels.map((label, i) => {
      const figure = i ? slotTemplate.cloneNode(true) : slotTemplate;
      const slot = one('.slot', figure);
      const outline = i ? q('.crop-window').cloneNode(false) : q('.crop-window');
      const flying = i ? q('.flying-crop').cloneNode(false) : q('.flying-crop');
      if (i) {
        slot.removeAttribute('id');
        pair.append(q('.input-plus').cloneNode(true), figure);
        inspector.append(outline);
        desk.append(flying);
      }
      slot.classList.add('reference-slot');
      if (!market) {
        const src = asset(whole ? 'archive' : 'ref' + (i + 1));
        const image = one('img', slot);
        flying.src = image.src = src;
        image.alt = label;
        one('figcaption', figure).textContent = whole ? 'Selected frame' : data.labels.length > 1 ? label : 'Selected crop';
      }
      const [left, top, right, bottom] = data.boxes[i] || [0, 0, 100, 100];
      return {slot, outline, flying, x: left / 100, y: top / 100, w: (right-left) / 100, h: (bottom-top) / 100};
    });
    pair.classList.toggle('two-references', refs.length === 2);
    inspector.classList.toggle('multiple', refs.length > 1);

    playbackSpeed(parts['method-speed'], [video], speed);
    let geometry, lastTime = 0, currentChapter = -1, currentEvent = -1, settledEntry;
    const selectionPulseSeconds = Math.min(inspectAt - hitAt, 2.35);
    // Follow the retrieval beat at 1×; give very short lookups time to register.
    const revisitCueMs = Math.max(1200, selectionPulseSeconds * 1000);
    studio.style.setProperty('--revisit-cue-duration', revisitCueMs + 'ms');
    const minimumRevisitMs = revisitCueMs + 1000;
    let replayAfter = 0, replayTimer;
    const progress = (time, from, to) => clamp((time - from) / (to - from));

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
      const img = one('img', inspector);
      const ratio = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 7 / 4;
      const photo = fitInside({x: 0, y: 0, w: box.width, h: box.height}, ratio);
      geometry = {tile: relative(one('img', hits[selected])), photo};
      inspector.style.width = photo.w + 'px';
      inspector.style.height = photo.h + 'px';
      for (const ref of refs) {
        ref.crop = {x: photo.x + photo.w * ref.x, y: photo.y + photo.h * ref.y,
          w: photo.w * ref.w, h: photo.h * ref.h};
        ref.dest = fitInside(relative(ref.slot, 1), ref.crop.w / ref.crop.h);
        ref.flying.style.width = ref.crop.w + 'px';
        ref.flying.style.height = ref.crop.h + 'px';
      }
      draw(lastTime);
    }
    function moveImage(element, base, from, to, fraction) {
      const lerp = (a, b) => a + (b - a) * fraction;
      element.style.transform = 'translate(' + lerp(from.x,to.x) + 'px,' + lerp(from.y,to.y) + 'px) scale(' +
        lerp(from.w,to.w) / base.w + ',' + lerp(from.h,to.h) / base.h + ')';
    }
    function showInspection(time) {
      const expand = ease(progress(time, inspectAt, Math.min(cropAt, inspectAt + 1.25)));
      const carry = ease(progress(time, bindAt, boundAt));
      const fadeEnd = Math.min(boundAt, bindAt + .8), fade = ease(progress(time, bindAt, fadeEnd));
      const reduced = motionPreference.matches;
      pair.style.opacity = 1 - expand + fade;
      parts['desk-title'].textContent = time >= inspectAt && time < bindAt ? 'Archived frame · ' + timeLabel(data.frame / 24) : 'Generator inputs';
      endpoint.classList.toggle('filled', time >= searchAt);
      inspector.hidden = !geometry || time < inspectAt || time >= fadeEnd;
      if (!inspector.hidden) {
        moveImage(inspector, geometry.photo, geometry.tile, geometry.photo, reduced ? 1 : expand);
        inspector.style.opacity = 1 - fade;
      }
      const lock = reduced ? 1 : ease(progress(time, cropAt, Math.min(bindAt, cropAt + 1.25)));
      for (const ref of refs) {
        ref.slot.classList.toggle('filled', time >= boundAt || (reduced && time >= bindAt));
        ref.outline.hidden = whole || time < cropAt;
        if (!inspector.hidden && !ref.outline.hidden) {
          Object.assign(ref.outline.style, {left: lock * ref.x * 100 + '%', top: lock * ref.y * 100 + '%',
            width: (1 - lock + lock * ref.w) * 100 + '%', height: (1 - lock + lock * ref.h) * 100 + '%',
            opacity: progress(time, cropAt, cropAt + .3)});
        }
        ref.flying.hidden = !geometry || reduced || time < bindAt || time >= boundAt;
        if (!ref.flying.hidden) moveImage(ref.flying, ref.crop, ref.crop, ref.dest, carry);
      }
    }
    const strip = q('.archive-strip');
    function draw(time) {
      lastTime = time;
      const chapter = time < retrieveAt ? 0 : time < inspectAt ? 1 : time < generateAt ? 2 : 3;
      if (chapter !== currentChapter) {
        currentChapter = chapter;
        pressed(chapters, chapters[chapter]);
        studio.dataset.chapter = chapter;
      }
      chapters.forEach((button,i) => button.style.setProperty('--progress', progress(time, starts[i], starts[i + 1])));
      const eventIndex = events.findLastIndex(event => time >= event.at);
      if (eventIndex !== currentEvent) {
        if (currentEvent !== -1) revealUpdate(parts['method-line']);
        currentEvent = eventIndex;
        const event = events[eventIndex];
        parts['method-actor'].textContent = event.actor;
        parts['method-op'].textContent = event.operation;
        parts['method-op'].classList.toggle('tool-name', event.actor === 'Tool call');
        parts['method-line'].textContent = event.caption;
        studio.dataset.target = event.target;
        const revisiting = event.at === revisitAt;
        studio.classList.toggle('at-revisit', revisiting);
        if (revisiting) replayAfter = performance.now() + minimumRevisitMs;
        parts.lookup.textContent = time >= searchAt ? trace.found : time >= recordedAt ? 'Stored frames' : 'Collecting frames';
      }
      const source = trace.clock(time), settled = time >= recordedAt;
      if (settled !== settledEntry) {
        settledEntry = settled;
        parts['note-time'].textContent = trace.ranges[Number(settled)];
        parts['note-entry'].textContent = trace.entries[Number(settled)];
        parts['state-entry'].textContent = settled ? trace.state : 'Awaiting first observation.';
        parts['state-seen'].textContent = settled ? 'Last seen ' + timeLabel(data.frame / 24) : '';
      }
      const clock = parts['source-clock'];
      clock.textContent = (time >= revisitAt ? 'Revisit · ' : '') + source.toFixed(2).padStart(5, '0') + ' s';
      clock.style.opacity = trace.dissolveAt ? 1 - ease(progress(time, trace.dissolveAt, endAt)) : 1;
      const scan = progress(time, searchAt, hitAt);
      const hit = time < searchAt ? -1 : time < hitAt ? hits.length - 1 - Math.min(hits.length - 1, Math.floor(scan * hits.length)) : selected;
      const lock = progress(time, hitAt, hitAt + selectionPulseSeconds);
      const pulse = motionPreference.matches ? 0 : Math.sin(3 * Math.PI * lock) ** 2;
      hits[selected].style.setProperty('--ring-size', (pulse * 4.5).toFixed(2) + 'px');
      hits[selected].style.setProperty('--ring-alpha', (pulse * .82).toFixed(3));
      hits.forEach((tile,i) => {
        tile.classList.toggle('stored', source >= archive[i] / 24);
        tile.classList.toggle('selected', i === hit);
      });
      strip.style.setProperty('--scan', scan);
      showInspection(time);
    }

    // Leave time to see the steady outline even when the revisit is the last frame.
    const film = connectFilm(video, parts['method-play'], 'method animation', draw, !inDialog, inDialog ? null : studio);
    if (inDialog) video.addEventListener('ended', () => {
      clearTimeout(replayTimer);
      replayTimer = setTimeout(() => {
        if (video.ended && studio.isConnected) film.replay();
      }, Math.max(0, replayAfter - performance.now()));
    });
    chapters.forEach((button,i) => button.addEventListener('click', () => {
      film.seek(video.paused ? trace.previews[i] : starts[i] + .04);
    }));
    const layout = new ResizeObserver(measure);
    layout.observe(q('.studio-body'));
    layout.observe(q('.memory-files'));
    one('img', inspector).addEventListener('load', measure);
    measure();
    if (inDialog) {
      if (!motionPreference.matches) video.play().catch(() => {});
      return () => {
        clearTimeout(replayTimer);
        layout.disconnect();
        video.pause();
        studio.remove();
        video.removeAttribute('src');
        video.load();
      };
    }
  }

  mountStudio(inlineStudio, 'market', cases.market);
  openCaseStudio = (dialog, {key, scene, speed}) => {
    const studio = template.cloneNode(true);
    dialog.append(studio);
    const dispose = mountStudio(studio, key, scene, true, speed);
    dialog.showModal();
    return dispose;
  };
})();
