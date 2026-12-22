// PLL practice angles: turn the top layer and/or the whole cube so you learn the case, not one picture of it.
const SPIN = { G: 'R', R: 'B', B: 'O', O: 'G' };            // the colour that comes to the front after turning the cube

/** `view` = U,F,R (27); `bl` = Back(3, x=-1..1) + Left(3, z=-1..1). k = clockwise U turns, y = whole-cube turns. */
export function turnFace(view, bl, k = 0, y = 0) {
  let sides = [view.slice(9, 12), view.slice(18, 21), [...bl.slice(0, 3)].reverse().join(''), bl.slice(3, 6)]; // F R B L, each as you face it
  let low = [view.slice(12, 18), view.slice(21, 27), null, null];
  const colour = s => [...s].map(c => SPIN[c] || c).join('');
  for (let i = 0; i < y % 4; i++) { sides = sides.map(colour); low = [colour(low[0]), colour(low[1])]; }
  for (let i = 0; i < k % 4; i++) sides = [sides[1], sides[2], sides[3], sides[0]];   // a clockwise U brings the right side to the front
  return { view: view.slice(0, 9) + sides[0] + low[0] + sides[1] + low[1], bl: [...sides[2]].reverse().join('') + sides[3] };
}
