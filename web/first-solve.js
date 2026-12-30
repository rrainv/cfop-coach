// The guide "Your first solve": one mixed cube, solved from start to finish on the screen, one piece at a time.
// The moves are those app/beginner.py finds for SCRAMBLE; tests/test_first_solve.py holds both against the simulator.
import { mountPlayer } from './cube3d.js';
import { mountTurner, SAY } from './turner.js';
import { only } from './step-paint.js';
import { reply } from './first-case.js';
import { switchTab } from './app.js';
import { startGuide } from './atlas-guide.js';

export const SCRAMBLE = "B' D2 L' U2 F' L2 U2 R U R B R' U2 B L R2 F2 L2 D' F";
// [part, how Atlas turns the whole cube first, your moves, title, what he says, what he says when it is done]
export const SOLVE = [
  ['cross', 'z2 y\'', "F'", 'White and orange', 'White is on top now. The white and orange edge is in the middle layer, on the right of the front. Its orange side already matches. One turn brings it up.', 'White is on top and orange meets orange. That edge is home.'],
  ['cross', "y'", 'F2', 'White and blue', 'I turned the cube so that blue is in front. The white and blue edge is at the bottom, right below its place. Turn the front twice.', 'Three of the four edges are in. White and green was right from the start.'],
  ['cross', "y'", 'D2 F2', 'White and red', 'Red is in front. The white and red edge is at the bottom too, but on the other side. Bring it below red first, then turn the front twice.', 'The white cross is finished, and every edge matches its side.'],
  ['corners', 'z2 y', "U R U R' U'", 'The first corner', 'White is at the bottom from now on. The white, green and orange corner is on top. The first move brings it above its place. The other four put it in.', "The corner is in, with white underneath. Remember R U R' U'. You need these four moves again and again."],
  ['corners', 'y2', "U' R U R' U' R U R' U' R U R' U'", 'The same four moves, three times', "Bring the next corner above its place. Then do R U R' U' three times. It goes in and out and turns a little each time, until white is underneath.", 'It looked worse on the way and came right at the end. That is normal for these four moves.'],
  ['corners', "y'", "U R U R' U'", 'The last white corner', 'One turn of the top, then the four moves once.', 'The fourth corner was right from the start. The whole white layer is finished.'],
  ['middle', 'y', "U R U' R' U' F' U F", 'An edge for the middle', 'The blue and red edge is on top, and its blue side matches the front. It has to go to the right. So the top turns away from there first, and the edge comes in from behind.', 'The other three edges were in place already. Two layers are finished.'],
  ['top-cross', '', "F R U R' U' F'", 'A yellow cross', "Only the top is left. Its edges show a yellow line, and you hold it from left to right. You know the middle of these moves: it is R U R' U' with one turn of the front around it.", 'The line has become a cross. The corners do not matter yet.'],
  ['top', "y'", "R U2 R' U' R U' R'", 'The whole top yellow', 'One corner is yellow on top. I turned the cube so that it is at the back right. These seven moves are called the Anti-Sune.', 'Again one corner is yellow. So the same moves come once more.'],
  ['top', 'y2', "R U2 R' U' R U' R'", 'The Anti-Sune again', 'The yellow corner is at the back right again. The same seven moves.', 'The whole top is yellow. Only the sides of the last layer are left.'],
  ['last-corners', 'y2', "R2 B2 R F R' B2 R F' R", 'The last corners', 'Two red corners are side by side on the right. They are called headlights. These nine moves put all four corners in their places. The first two layers come apart on the way and go back together.', 'All corners are home. Look at the back: that side is finished.'],
  ['last-edges', '', "R U' R U R U R U' R' U' R2", 'The last three edges', 'Three edges still have to change places. The finished side stays at the back. These are the longest moves of the whole solve, so take your time.', 'Every side has one colour. You have solved it.'],
];
/** What the cube looks like before step n, turned as Atlas holds it. */
export const before = n => [SCRAMBLE, ...SOLVE.slice(0, n).flatMap(s => [s[1], s[2]]), SOLVE[n][1]].filter(Boolean).join(' ');

const PARTS = {
  cross: ['The white cross', 'It starts with four white edges around the white centre. Each one also has to match the centre of its side. So the colours tell you where a piece goes. The grey stickers do not matter yet.'],
  corners: ['The white corners', 'Now the four corners of the white layer. The cube is turned over for this: white is at the bottom and stays there.'],
  middle: ['The middle layer', 'Four edges without any yellow go into the middle layer. There are two ways in, to the right and to the left. This time one edge is missing.'],
  'top-cross': ['The last layer', 'From here you use fixed moves, called algs. Each one changes only the top and puts everything else back. The first makes a yellow cross.'],
};
const goal = part => host => { host.innerHTML = '<div class="gone"></div>'; mountPlayer(host.firstChild, { setup: part === 'cross' ? 'z2' : '', alg: '', bare: true, size: 190, paint: only(part) }); };
const turning = n => (host, g) => {
  const [part, , alg, , , done] = SOLVE[n];
  const t = mountTurner(host, { setup: before(n), alg, paint: only(part), tell: a => { g.tell(...reply(a, false, done)); t.hint(); if (a.kind === 'done') g.done(); } });
  t.hint(); return t;
};
function goOn(host, g) {
  host.innerHTML = `<div class="choices small"><button class="choice" data-to="solve"><b>Solve your own cube</b><span class="muted">Enter its colours, and the app shows the steps for exactly your cube.</span></button>
    <button class="choice" data-to="route"><b>Read the lessons</b><span class="muted">Every part again, with all the ways a piece can lie.</span></button></div>`;
  host.onclick = e => { const to = e.target.closest('[data-to]')?.dataset.to; if (to) g.finish(() => switchTab('lessons', to === 'solve' ? 'route:solve' : 'route')); };
}
export const FIRST_SOLVE = { id: 'first-solve', name: 'Your first solve', steps: [
  { id: 'hello', pose: 'speak', big: true, title: 'A whole solve', next: 'Start', say: 'We solve one mixed cube together, from the first piece to the last. You turn it here on the screen, and I tell you what to look for. It takes about ten minutes. You can stop at any time, and I keep your place.' },
  { id: 'centres', pose: 'look', title: 'The centres never move', say: 'Look at the sticker in the middle of each side, the centre. However you turn the cube, the six centres stay where they are. White is always opposite yellow. So the centre tells you which colour its side will have.',
    stage: host => { mountPlayer(host, { setup: '', alg: 'R U F L D B', size: 190 }); } },
  ...SOLVE.flatMap(([part, , alg, title, say], n) => [
    ...(PARTS[part] && SOLVE.findIndex(s => s[0] === part) === n ? [{ id: `part-${part}`, pose: 'look', title: PARTS[part][0], say: PARTS[part][1], stage: goal(part) }] : []),
    { id: `do-${n + 1}`, pose: 'turn', waits: true, title, say: `${say} ${SAY[alg.split(' ')[0]]}`, stage: turning(n) }]),
  { id: 'end', pose: 'done', big: true, title: 'That was a whole solve.', say: 'White cross, white corners, middle layer, last layer: it is the same order every time. Only the pieces lie somewhere else. The next one is your own cube.', stage: goOn },
] };
export const startFirstSolve = o => startGuide(FIRST_SOLVE, o);
