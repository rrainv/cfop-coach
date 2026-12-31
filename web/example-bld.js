// Two whole blindfolded solves with Old Pochmann, with the memo. Each shows one good principle, and the habit it replaces.
// Hold white on top and green in front to scramble. The letters are the standard ones, the buffers UR and LUB.
// tests/test_examples_bld.py traces both scrambles again and plays every step. `memo` is what you keep: pairs of letters with a
// word. `shots` are the letters a step solves, each with its setup. A step with neither is one where the hands rest.
const T = "R U R' U' R' F R2 U' R' U' R U R' F'", Y = "R U' R' U' R U R' F' R U R' U' R' F R", PARITY = "R U' R' U' R U R D R' U' R D' R' U2 R' U'";
const back = moves => moves.split(' ').filter(Boolean).reverse().map(m => m.endsWith('2') ? m : m.endsWith("'") ? m[0] : `${m}'`).join(' ');
const shoot = swap => ([, setup]) => [setup, swap, back(setup)].filter(Boolean).join(' ');
const edges = (...shots) => ({ kind: 'edge', shots, alg: shots.map(shoot(T)).join(' ') }), corners = (...shots) => ({ kind: 'corner', shots, alg: shots.map(shoot(Y)).join(' ') });
const solve = (scramble, steps) => { let so = `z2 ${scramble}`; return steps.map(s => { const step = { alg: '', ...s, setup: so }; if (s.alg) so += ` ${s.alg}`; return step; }); };
const ex = (id, title, about, rule, scramble, steps) => ({ id, event: 'bld', title, about, rule, scramble, steps: solve(scramble, steps) });

export const SOLVES = [
  ex('exb-order', 'Corners in, edges in, edges out', 'A plain scramble with eight letters for the edges and six for the corners. The order of the memo does half of the work.',
    'Memorise the corners first and the edges last. Solve the edges first, while they are fresh.', "L2 F2 U' B2 F2 U F2 U F' D2 F' L' D' B' U' F2 D' R F'", [
      { t: 'Memorise the corners', kind: 'corner', memo: [['CG', 'cigar'], ['PI', 'pizza'], ['HO', 'horse']], p: 'Trace two letters, make a word, and only then trace the next two. At your front door a burning cigar lands on a pizza. In the hall stands a horse. These pictures have to last until the end, so give them places.' },
      { t: 'Memorise the edges', kind: 'edge', memo: [['VI', 'viking'], ['FD', 'food'], ['GH', 'ghost'], ['TU', 'tuba']], p: 'In the kitchen a viking throws his food at the wall. In the living room a ghost plays the tuba. Eight letters and six letters are both even, so there is no parity.' },
      { t: 'One look back', p: 'Walk through all four places once more: door, hall, kitchen, living room. Then close your eyes and begin at once.',
        habit: { p: 'Closing your eyes right after the last letter, to save three seconds. The cigar is by then the oldest picture, and the one you need last. A second look costs little, and a lost corner costs the whole solve.' } },
      { t: 'V and I: the viking', ...edges(['V', 'D2 L2'], ['I', "M D' L2"]), p: 'Say the letter, do the setup, do the T perm, undo the setup. Only then think of the next letter.' },
      { t: 'F and D: the food', ...edges(['F', "E' L"], ['D', '']), p: 'D already is the place the T perm swaps with, so it has no setup.' },
      { t: 'G and H: the ghost', ...edges(['G', "L E L'"], ['H', "E L'"]), p: 'The setup of G has three moves. Undo them backwards, the last one first.' },
      { t: 'T and U: the tuba', ...edges(['T', "E2 L'"], ['U', "D' L2"]), p: 'Eight letters are done, and all the edges are home. An even number also means that the two corners the T perm moves are back in place.' },
      { t: 'C and G: the cigar', ...corners(['C', "R2 D'"], ['G', "F'"]), p: 'Now go back to the front door. The corners use the Y perm without its first F and last F\u2019. The rest is the same: setup, swap, setup undone.' },
      { t: 'P and I: the pizza', ...corners(['P', 'R F'], ['I', "F R'"]), p: 'I also was an edge letter. That does not matter, because you know that you are among the corners now.' },
      { t: 'H and O: the horse', ...corners(['H', "D' R"], ['O', 'R2 F']), shows: 'solved', p: 'After the last setup is undone, take a breath and go through it once more: was every setup undone? Then open your eyes.' },
    ]),
  ex('exb-cycle', 'A new cycle and a twisted corner', 'The buffer piece turns up early, one corner is only twisted, and there is parity. The count shows whether you missed something.',
    'When the buffer piece comes up, look for the next unsolved piece. At the end, count both memos: both even or both odd.', "U2 L2 U B L2 B U D' R' F' R2 U2 R2 F2 U2 R2 U' B2 D L2", [
      { t: 'Look for turned pieces', p: 'Before the first letter, look over all corners and edges. The corner at the bottom, back right, is in its own place, but its yellow sticker looks to the right and not down: it is only twisted. No other piece leads you to it, so remember it now.' },
      { t: 'Memorise the corners', kind: 'corner', memo: [['HI', 'hippo'], ['PB', 'paintbrush'], ['LO', 'lollipop'], ['W', 'alone']], p: 'The trace goes H, I, P, B, L, and at L you find the buffer piece. Now the twisted corner gets two of its own letters, O and then W. At the door a hippo eats a paintbrush, in the hall it holds a lollipop. One letter is left over.',
        habit: { p: 'Stopping at L because the buffer piece has turned up. Then the corner that is only twisted is forgotten, and at the end two corners are twisted: that one and the buffer.' } },
      { t: 'Memorise the edges', kind: 'edge', memo: [['SP', 'spoon'], ['RO', 'robot'], ['CL', 'clown'], ['I', 'alone']], p: 'In the kitchen a spoon bends a robot. In the living room sits a clown. After O the buffer piece comes up, but the edge at the top front is still wrong. Begin a new cycle there with C. C leads to L, and L leads back to the edge you began on. This time its other sticker is asked for, and that is I. So the letter that closes a cycle is not always the one that opened it.',
        habit: { p: 'Writing C again at the end, because the cycle began with C. Look at the sticker on L and ask where it belongs, as always. With C the edge at the top front would end up flipped, and the buffer edge with it.' } },
      { t: 'Count the letters', p: 'Seven letters for the edges, seven for the corners. Both are odd, so nothing is missing and there is parity. Had you forgotten the closing I, you would have six and seven, and you would know it before you turn anything.' },
      { t: 'S and P: the spoon', ...edges(['S', "M' D' L2"], ['P', "E' L'"]), p: 'The edges first, because they are the fresh ones.' },
      { t: 'R and O: the robot', ...edges(['R', 'L'], ['O', "D M' D' L2"]), p: 'The first cycle ends here. Your hands do not notice it: a letter is a letter.' },
      { t: 'C and L: the clown', ...edges(['C', 'M2 D L2'], ['L', "L'"]), p: 'The first letter of the new cycle puts the buffer piece down on the top front. It waits there.' },
      { t: 'I alone, then the parity', ...(e => ({ ...e, alg: `${e.alg} ${PARITY}`, parity: PARITY }))(edges(['I', "M D' L2"])), p: 'I brings the buffer piece home again. A single letter is left at the end of the edges, and that is your sign for the parity alg. It comes now, between the edges and the corners.',
        habit: { p: 'Forgetting the parity alg. Then two edges and two corners are swapped at the end, although every letter was right. If you see that after a solve, you know what was left out.' } },
      { t: 'H and I: the hippo', ...corners(['H', "D' R"], ['I', "F R'"]), p: 'Back to the front door.' },
      { t: 'P and B: the paintbrush', ...corners(['P', 'R F'], ['B', 'R2']), p: 'The setup of B is a single half turn, and undoing it is the same half turn.' },
      { t: 'L and O: the lollipop', ...corners(['L', 'D2 R'], ['O', 'R2 F']), p: 'With L the first cycle is home. O takes the twisted corner out of its place.' },
      { t: 'W alone', ...corners(['W', "D'"]), shows: 'solved', p: 'W puts the same corner back, on another sticker. That is how two letters twist one corner, and the buffer corner is right again too.' },
    ]),
];
