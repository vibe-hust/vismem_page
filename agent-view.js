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

const archiveFrames = {
  cafe: [91, 107, 123, 124], florist: [91, 107, 123, 124], market: [91, 107, 123, 124],
  trays: [227, 237, 243, 248], clay: [221, 232, 242, 243],
  robot: [107, 118, 124, 129], headband: [186, 196, 206, 211]
};

const timelineEntries = {
  cafe: ['The customer sits at the café table.', 'The cup and pastry are on the table.'],
  florist: ['The florist works at the counter.', 'The wrapped bouquet rests on the counter.'],
  trays: ['The work bay comes into view.', 'The ball and cube have changed trays.'],
  clay: ['The clay sits on a board.', 'The clay has been pressed flat.'],
  robot: ['The camera looks into the parking bay.', 'The orange robot is visible in the bay.'],
  headband: ['The coach comes into view.', 'The coach is wearing a light blue band.']
};

function initAgentView(card, takeSnapshot) {
  const dialog = one('#agent-view');
  const target = one('.agent-target', card), trigger = one('.agent-trigger', target);
  const dwell = 850;
  let quietTimer, openTimer, snapshot, dispose, lastX, lastY;

  trigger.style.setProperty('--agent-dwell', dwell + 'ms');
  trigger.hidden = false;
  function cancelHover() {
    clearTimeout(quietTimer);
    clearTimeout(openTimer);
    target.classList.remove('counting');
  }
  function track(event) {
    if (event.pointerType !== 'mouse' || event.buttons || document.hidden || dialog.open) return;
    if (event.clientX === lastX && event.clientY === lastY) return;
    lastX = event.clientX;
    lastY = event.clientY;
    cancelHover();
    // The badge is visible immediately. Only a resting pointer starts the fill.
    quietTimer = setTimeout(() => {
      target.classList.add('counting');
      openTimer = setTimeout(open, dwell);
    }, 150);
  }
  target.addEventListener('pointermove', track);
  target.addEventListener('pointerleave', () => { lastX = lastY = undefined; cancelHover(); });
  target.addEventListener('pointercancel', cancelHover);
  target.addEventListener('pointerdown', cancelHover);
  window.addEventListener('scroll', cancelHover, {capture: true, passive: true});
  window.addEventListener('blur', cancelHover);
  document.addEventListener('visibilitychange', cancelHover);
  trigger.addEventListener('click', open);

  function open() {
    cancelHover();
    if (document.hidden || document.querySelector('dialog[open]')) return;
    snapshot = takeSnapshot();
    dispose = openCaseStudio(dialog, snapshot);
  }
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    cancelHover();
    dispose();
    snapshot.resume();
  });
  return {get open() { return dialog.open; }, cancelHover};
}
