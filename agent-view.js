'use strict';

// Source-frame indices at 24 fps. Boxes are the logged crop boundaries in percent.
// MiniMax return plan 04; Pika return plan 03. Empty boxes mean a full-frame reference.
const returnLookups = {
  cafe: {frame: 123, boxes: [[47.99, 50, 100, 100], [9.97, 1.95, 52.01, 95.05]],
    labels: ['Table setting', 'Seated customer'], state: 'The blue cup, saucer and pastry sit together on the marble table.',
    retrieve: 'Recall the café table as the customer leaves the cutlery station.',
    bind: 'Keep the table setting and the customer in separate crops.',
    outcome: 'The customer brings the napkin back to the table.'},
  florist: {frame: 123, boxes: [[14.96, 44.92, 75, 98.05]],
    labels: ['Wrapped bouquet'], state: 'A paper-wrapped bouquet rests on the wooden counter.',
    retrieve: 'Recall the bouquet while the florist is at the card rack.',
    bind: 'Keep the flowers, kraft paper and ribbon in one crop.',
    outcome: 'The florist returns with the card and envelope.'},
  market: {frame: 123, boxes: [[9.97, 44.92, 55.06, 98.05]],
    labels: ['Greens and scale'], state: 'The weighed greens rest in the round scale pan.',
    retrieve: 'Recall the scale while the vendor opens a paper bag.',
    bind: 'Crop the scale and its contents, leaving out the vendor.',
    outcome: 'The vendor sets the bag beside the loaded scale.'},
  trays: {frame: 243, boxes: [], labels: ['Tray arrangement'],
    state: 'The yellow ball is in the red tray and the white cube is in the green one.',
    retrieve: 'Recall the arrangement inside the bay before the shutter opens.',
    bind: 'Use the entire frame so all three trays stay in context.',
    outcome: 'The shutter opens onto the rearranged trays.'},
  clay: {frame: 242, boxes: [[23.96, 50, 75, 88.02]], labels: ['Clay disk'],
    state: 'The clay has been pressed into a flat disk on the square board.',
    retrieve: 'Recall the shape of the clay behind the shutter.',
    bind: 'Isolate the flattened disk and the board beneath it.',
    outcome: 'The shutter opens to reveal the flattened clay.'},
  robot: {frame: 124, boxes: [[36.98, 65.89, 61.01, 89.06]], labels: ['Robot chassis'],
    state: 'The round orange robot has three white lights across its front.',
    retrieve: 'Recall the robot’s appearance from an earlier view of the parking bay.',
    bind: 'Isolate the chassis and lights from the stall markings.',
    outcome: 'The orange robot comes back into view.'},
  headband: {frame: 206, boxes: [], labels: ['Coach and headband'],
    state: 'A light blue band sits across the coach’s dark curls.',
    retrieve: 'Recall the coach before he walks back into view.',
    bind: 'Use the full portrait frame for the headband, face and jacket.',
    outcome: 'The coach comes back into view wearing the band.'}
};

function initAgentView(card, takeSnapshot) {
  const dialog = one('#agent-view'), film = one('#agent-film', dialog);
  const target = one('.agent-target', card), trigger = one('.agent-trigger', target);
  const rail = all('.agent-rail button', dialog), step = one('.agent-step', dialog);
  const archive = one('.agent-archive', dialog), inputs = one('.agent-inputs', dialog);
  const thumbs = one('.agent-thumbs', inputs);
  let timer, over = false, snapshot, steps, stage = -1, ready, requestedTime;
  const dwell = 850;
  trigger.style.setProperty('--agent-dwell', dwell + 'ms');
  trigger.hidden = false;

  function cancelHover() {
    clearTimeout(timer);
    target.classList.remove('counting');
  }
  function enter(event) {
    if (event.pointerType !== 'mouse' || over || document.hidden || dialog.open) return;
    over = true;
    target.classList.add('counting');
    timer = setTimeout(open, dwell);
  }
  target.addEventListener('pointerenter', enter);
  target.addEventListener('pointerleave', () => { over = false; cancelHover(); });
  target.addEventListener('pointercancel', cancelHover);
  target.addEventListener('pointerdown', cancelHover);
  window.addEventListener('scroll', cancelHover, {passive: true});
  document.addEventListener('visibilitychange', cancelHover);
  trigger.addEventListener('click', open);

  function open() {
    cancelHover();
    if (document.hidden || document.querySelector('dialog[open]')) return;
    snapshot = takeSnapshot();
    const {key, scene, speed} = snapshot;
    const data = returnLookups[key], cropped = data.boxes.length > 0;
    const generator = scene.group === 'minimax' ? 'MiniMax H3' : 'Pika H3 Flex';
    const boundary = (scene.group === 'minimax' ? 481 : 362) / 24;
    // The recorded references are shown in viewing order around the return cut.
    // Stage positions are positions in the film, not planner wall-clock times.
    steps = [
      {at: 0, preview: scene.clips.vismem.before/24, op: 'STATE.md', text: data.state},
      {at: boundary - 4, op: 'Frame Set', text: data.retrieve},
      {at: boundary - 2, op: cropped ? 'crop_frame' : 'Full-frame reference', text: data.bind},
      {at: boundary, preview: scene.clips.vismem.revisit / 24, op: generator, text: data.outcome}
    ];
    rail[2].textContent = cropped ? 'Crop' : 'Select';
    one('#agent-scene').textContent = scene.title;
    const asset = suffix => 'assets/lookup/' + key + '-' + suffix + '.webp';
    one('img', archive).alt = data.state;
    const boxes = one('.agent-boxes', archive);
    boxes.replaceChildren();
    for (const [left, top, right, bottom] of data.boxes) {
      const box = document.createElement('i');
      Object.assign(box.style, {left: left+'%', top: top+'%', width: (right-left)+'%', height: (bottom-top)+'%'});
      boxes.append(box);
    }
    thumbs.replaceChildren();
    function addImage(src, label) {
      const figure = document.createElement('figure'), image = new Image(), caption = document.createElement('figcaption');
      image.src = src; image.alt = label; caption.textContent = label; figure.append(image, caption); thumbs.append(figure);
    }
    addImage(asset('endpoint'), 'Latest frame');
    data.labels.forEach((label, i) => addImage(asset(cropped ? 'ref'+(i+1) : 'archive'), label));
    one('p', inputs).textContent = 'Inputs to ' + generator;
    stage = -1;
    film.poster = one('video', target).poster;
    film.defaultPlaybackRate = speed;
    film.preload = 'auto';
    film.src = one('video', target).currentSrc || one('video', target).src;
    // Begin just before retrieval so even a hover at the end shows the whole lookup.
    requestedTime = boundary - 7;
    ready = () => {
      film.currentTime = requestedTime;
      film.playbackRate = speed;
      if (!motionPreference.matches) film.play().catch(() => {});
    };
    film.addEventListener('loadedmetadata', ready, {once:true});
    dialog.showModal();
    render(requestedTime);
  }

  function render(time) {
    if (!dialog.open) return;
    const k = steps.findLastIndex(s => time >= s.at);
    if (k === stage || k < 0) return;
    stage = k;
    dialog.dataset.stage = k;
    pressed(rail, rail[k]);
    one('strong', step).textContent = steps[k].op;
    one('p', step).textContent = steps[k].text;
    archive.hidden = k === 3;
    inputs.hidden = k !== 3;
    if (k < 3) {
      const {key, scene} = snapshot;
      const frame = k === 0 ? scene.clips.vismem.before : returnLookups[key].frame;
      const image = one('img', archive);
      image.src = k === 0 ? framesDir + scene.clips.vismem.asset + '-before.webp' : 'assets/lookup/' + key + '-archive.webp';
      one('time', archive).textContent = Number((frame/24).toFixed(3)) + ' s';
    }
    one('figcaption span', archive).textContent = ['Recorded frame', 'Retrieved frame', returnLookups[snapshot.key].boxes.length ? 'Crop on retrieved frame' : 'Selected full frame'][Math.min(k,2)];
    revealUpdate(step);
    revealUpdate(k === 3 ? thumbs : archive);
  }
  rail.forEach((button, i) => button.addEventListener('click', () => {
    requestedTime = steps[i].preview ?? steps[i].at + .03;
    if (film.readyState >= 1) film.currentTime = requestedTime;
    render(requestedTime);
  }));
  for (const event of ['timeupdate','seeked']) film.addEventListener(event, () => render(film.currentTime));
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    over = target.matches(':hover');
    cancelHover();
    film.removeEventListener('loadedmetadata', ready);
    film.pause();
    film.preload = 'none';
    film.removeAttribute('src'); film.load();
    snapshot.resume();
  });
  return {get open() { return dialog.open; }, cancelHover};
}
