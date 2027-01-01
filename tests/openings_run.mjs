// The trainers beside the Cross page, used as a person would (see page_run_drills.mjs and test_pages_run.py).
import { El, wait, web } from './page_stub.mjs';

export async function run(app, store) {
  const $ = s => document.querySelector(s), out = {}, event = { preventDefault() {}, target: {} };
  El.prototype.getContext = () => new Proxy({}, { get: () => () => {}, set: () => true });
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => '#000' });

  store.setItem('crossPage', 'eo'); await app.switchTab('cross'); await wait(500);
  out.plain = !$('#eotask').innerHTML.includes('nring');
  $('#eomark').onchange({ target: { checked: true } });
  out.marks = $('#eonet').innerHTML.includes('nring');
  $('#eon').value = '13'; $('#eocount').onsubmit(event);
  out.count = $('#eosay').innerHTML;
  $('#eoin').value = 'M'; await $('#eomoves').onsubmit(event); await wait(100);
  out.refused = $('#eodone').innerHTML;
  await $('#eoshow').onclick({ target: {} }); await wait(100);
  out.shortest = $('#eosols').innerHTML;
  $('#eoin').value = "R R'"; await $('#eomoves').onsubmit(event); await wait(100);
  out.moves = $('#eodone').innerHTML;

  store.setItem('crossPage', 'inspect'); store.setItem('planClock', '0'); store.setItem('planWay', 'given'); await app.switchTab('cross'); await wait(100);
  await $('#plnew').onclick(); await wait(200);
  $('#plcover').onclick();
  out.covered = $('#plnet').innerHTML;
  out.asked = $('#pltask').innerHTML.includes('corner ends');
  $('#plc').value = 'nowhere'; $('#ple').value = 'nowhere'; $('#plform').onsubmit(event);
  out.answer = $('#plres').innerHTML;

  store.setItem('planWay', 'own'); store.setItem('ownLevel', 'pair'); await app.switchTab('cross'); await wait(400);
  await $('#ownnew').onclick(); await wait(300);
  out.ownNoMoves = !$('#owntask').innerHTML.includes('Shortest'); $('#owncover').onclick(); out.ownCovered = $('#ownnet').innerHTML;
  $('#ownmoves').value = 'R'; for (const i of [0, 1, 2]) $(`[data-where="${i}"]`).value = ''; await $('#ownform').onsubmit(event); await wait(200); out.ownEarly = [$('#ownsay').textContent, $('#ownform').hidden, store.getItem('ownPlans')];
  for (const i of [0, 1, 2]) $(`[data-where="${i}"]`).value = 'nowhere';
  $('#ownmoves').value = 'M'; await $('#ownform').onsubmit(event); await wait(200); out.ownRefused = $('#ownsay').textContent;
  $('#ownmoves').value = "R R'"; await $('#ownform').onsubmit(event); await wait(200);
  out.own = $('#ownres').innerHTML; out.ownKept = store.getItem('ownPlans');
  store.setItem('crossPage', 'lesson'); await app.switchTab('cross'); await wait(300);
  out.lesson = $('#opbody').innerHTML;

  // the solver for the first steps: ways are found, one is added and taken back
  store.setItem('crossPage', 'first'); store.setItem('fsScramble', "R U F' L2 D B"); store.setItem('fsMoves', ''); await app.switchTab('cross'); await wait(1500);
  const solver = await import(web + 'first-steps.js');
  out.solver = { shell: $('#opbody').innerHTML.includes('Solver for the first steps'), cross: $('#fsout').innerHTML,
    added: solver.addLine('x2 // cross', "R U R'", 'green-red pair'), back: solver.stepBack("x2 // cross\nR U R' // pair\n\n") };
  $('#fsdone').value = solver.addLine('', $('#fsout').innerHTML.match(/<div class="alg">([^<]+)</)[1].replaceAll('&#39;', "'"), 'cross');
  await $('#fsform').onsubmit(event); await wait(1500);
  out.solver.pairs = $('#fsout').innerHTML;
  await $('#fsback').onclick(); await wait(500);
  out.solver.undone = $('#fsout').innerHTML.includes('cross is not done');
  $('#fsdone').value = '<b>'; await $('#fsform').onsubmit(event); await wait(300);
  out.solver.refused = $('#fsout').innerHTML;

  // the Pairs tool of the Cross page
  const { TOOLS } = await import(web + 'tools.js'), host = new El('tool');
  let shown; host.replaceChildren = b => { shown = b; };
  await TOOLS.deep.render(host, { scramble: "R U F' L2 D B", top: 'Y', extra: { face: 'U' } });
  const button = new El('b');
  shown.querySelector('[data-secs]').value = '10';
  await shown.querySelector('[data-two]').onclick({ target: button }); out.two = shown.querySelector('.found').innerHTML;
  await shown.querySelector('[data-one]').onclick({ target: button }); out.one = shown.querySelector('.found').innerHTML;
  store.setItem('crossPage', ''); await app.switchTab('cross'); await wait(200);
  out.cross = $('#view').innerHTML.includes('id="opmode"') && $('#view').innerHTML.includes('Optimal moves');
  return out;
}
