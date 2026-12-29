// The lessons of multi-blind. No imports, so the tests can read it. CHECKS are the examples of the last lesson.
export const CHECKS = [
  { solved: 2, tried: 2, points: 2, dnf: false },
  { solved: 1, tried: 2, points: 0, dnf: true },
  { solved: 2, tried: 4, points: 0, dnf: false },
  { solved: 2, tried: 5, points: -1, dnf: true },
  { solved: 5, tried: 6, points: 4, dnf: false },
];

/** The two cubes of the worked memo, in standard letters with the buffers UR and LUB, white on top and green in front.
 *  The test reads both scrambles with the app's own tracer. */
export const WORKED = [
  { scramble: "R' F' D R' F U2 L F' B R2 F' D' U' F R2 D' B2 R U2 B2", edges: 'LE NR SA KP XO CA', corners: 'OS NM DP UD' },
  { scramble: "B2 F2 U2 L D' F' R' D2 U B2 R L' D2 R2 F L' U2 B2 F2 R'", edges: 'SO GL HI UA JN EQ', corners: 'XM VW GB FN' },
];
/** Where each group of pairs goes: place, cube, pieces, pairs, pictures. */
export const ROUTE = [
  ['Front door', 1, 'edges', 'LE NR SA', 'lemon, nurse, sauce'], ['Hall', 1, 'edges', 'KP XO CA', 'kipper, xylophone, cat'],
  ['Kitchen', 1, 'corners', 'OS NM', 'oyster, nomad'], ['Stairs', 1, 'corners', 'DP UD', 'dip, udder'],
  ['Living room', 2, 'edges', 'SO GL HI', 'soap, glue, hive'], ['Desk', 2, 'edges', 'UA JN EQ', 'umbrella, jeans, equator'],
  ['Bathroom', 2, 'corners', 'XM VW', 'xmas tree, vow'], ['Bed', 2, 'corners', 'GB FN', 'globe, fan'],
];

export const LESSONS = [
  { id: 'ready', level: 'Before you start', title: 'Is multi-blind for you?', about: 'What the event is, and what you need first.', text: [
    'In multi-blind you memorise several 3x3 cubes, put the blindfold on and solve all of them. One clock runs for the whole attempt, from the first look to the last turn.',
    'Start when you can solve one cube blindfolded more often than not. If single cubes still fail often, two cubes will fail more, and you learn little from it. The Blindfolded lessons come first.',
    'Nothing new is turned here. You use the same buffers, letters and algorithms as for one cube. What is new is holding more memory and keeping it in order.'],
    doit: [['practice:recall', 'Recall two cubes', 'See whether the letters of two cubes stay with you. No cube is turned.']] },
  { id: 'two', level: 'Before you start', title: 'Two cubes', about: 'The smallest attempt, and the habit that everything else grows from.', text: [
    'Two cubes is the smallest attempt. Both must be solved for it to count: one of two is a DNF.',
    'For two cubes this is enough: memorise the first cube, then the second, then go through the first again, then the second again. Only then put the blindfold on.',
    'When you finish a cube, put it down on the same side of the table every time, so your hands never take a solved cube again.'],
    doit: [['practice:memo', 'Memorise two real scrambles', 'Read two scrambled cubes, hide them and write both memos down.']] },
  { id: 'words', level: 'Memory', title: 'Words that stay', about: 'Pictures that survive while you memorise the next cube.', text: [
    'For one cube you can often repeat the letters in your head. That fails with two cubes, because the second cube pushes out the first.',
    'Turn every letter pair into the same word every time, and see the picture. Let each picture do something to the next one. Add your words under Letter pairs.',
    'A cube needs about twenty letters, so about ten pairs. Use pictures for everything. Only the cube you solve first can keep a few letters as sounds, because sounds do not last through several cubes.',
    'For example, the pairs LE, NR and SA can become a lemon, a nurse and sauce: the lemon hits the nurse, and the nurse spills the sauce.'],
    doit: [['practice:recall', 'Practise turning letters into pictures', 'Recall two cubes, and give every pair a picture before you hide the letters.']] },
  { id: 'places', level: 'Memory', title: 'Places in a route', about: 'A fixed walk that keeps cubes apart.', text: [
    'Choose rooms or spots you know well and put them in a fixed order, for example the walk from your front door to your bed. Each place holds a few pictures.',
    'Give every cube its own places. A common plan is one place for two or three pairs, so a cube takes about four to five places for its edges and corners.',
    'Cube one: front door, hall, kitchen, stairs. Cube two begins in the next room. Two pairs at the door could be: the cat rips open the box. When you solve cube one, you walk only its four places.',
    'Always walk the route the same way.',
    'Have more than one route. When you use the same places again on the same day, pictures from the last attempt can still be there. Let a route rest for a few days and take another one. The app remembers when you used each route and offers the one that rested longest.'],
    doit: [['practice:places', 'Write down your routes', 'One place on a line, in the order you walk it. Eight places are enough for two cubes.']] },
  { id: 'worked', level: 'Memory', title: 'A memo of two cubes', about: 'Two real scrambles, their letters, and where each picture goes.', text: [
    'Take two cubes, white on top and green in front, and scramble them with these moves. The letters are the standard ones, with the buffers UR for edges and LUB for corners.',
    { table: [['Cube', 'Scramble', 'Edges', 'Corners'], ...WORKED.map((c, i) => [`${i + 1}`, c.scramble, c.edges, c.corners])] },
    'Each cube gives twelve edge letters and eight corner letters, and has no flips, twists or parity. So there are ten pairs for a cube, and they go to four places.',
    { table: [['Place', 'Cube', 'Pairs', 'Pictures'], ...ROUTE.map(([place, cube, kind, pairs, words]) => [place, `${cube}, ${kind}`, pairs, words])] },
    'Make the pictures of one place act on each other:',
    ['At the front door a lemon hits a nurse, who drops the sauce.', 'In the hall a kipper slaps a xylophone, and a cat jumps out of it.', 'In the kitchen an oyster snaps at a nomad.', 'On the stairs the dip is poured over an udder.'],
    'Do cube two the same way, from the living room on. Go through cube one, then cube two. To solve, walk the places of one cube in order and read each picture back as its letters.'],
    slips: ['Your letters differ from these: the app may be set to other buffers, letters or colours in front. Check the blindfolded settings, or memorise your own letters.'],
    doit: [['practice:memo', 'Try it with new scrambles', 'Two scrambles you have not seen, in your own letters. Hide them and write both down.']] },
  { id: 'review', level: 'Memory', title: 'Reviewing', about: 'When to go back, and how often.', text: [
    'A picture seen once is weak. Go back to it soon, and again after a little longer. This is the order to follow:',
    { table: [['Step', 'Two cubes', 'Three cubes'], ['1', 'Memorise cube 1', 'Memorise cube 1'], ['2', 'Memorise cube 2', 'Review cube 1'], ['3', 'Review cube 1', 'Memorise cube 2'],
      ['4', 'Review cube 2', 'Review cube 2'], ['5', 'Blindfold on', 'Memorise cube 3'], ['6', '', 'Review cube 3'], ['7', '', 'Walk the whole route once or twice'], ['8', '', 'Blindfold on']] },
    'The attempt screen has a review round that shows the cubes again from the first one. Where a picture does not come back at once, repair it before you close your eyes.'],
    doit: [['practice:delayed', 'Practise delayed recall', 'Memorise your letters, then other letters, and only then write the first ones down.']] },
  { id: 'order', level: 'The solve', title: 'The order of solving', about: 'Which cube first, and what to do when one is stuck.', text: [
    'Many people solve the last cube first, while it is fresh, and then the others in the order they memorised them. The early cubes have had the most reviews, so they can wait.',
    'Solve one cube fully before you take the next: edges, parity if there is one, then corners.',
    'If a memory is gone, do not sit on it until the clock is lost. Skip that cube, solve the others and come back. An unsolved cube costs the same whether you tried it or not.'],
    doit: [['attempt', 'Open an attempt', 'Try two cubes and decide your order before you start the clock.']] },
  { id: 'count', level: 'The result', title: 'How many cubes to try', about: 'Points reward cubes you solve, and punish cubes you miss.', text: [
    'Your points are the solved cubes minus the unsolved cubes. Trying one more cube adds a point if you solve it and takes one away if you miss it.',
    'So add a cube only when your last attempts were clean or nearly clean. If you often miss two or more, try fewer and make them reliable.',
    'Also check the clock. Up to six cubes, each cube adds 10 minutes. From six on the limit stays at 60 minutes, so another cube only fits if you had time left.'],
    doit: [['results', 'Look at your results', 'After three attempts with the same number of cubes, the page says which number to try next.']] },
  { id: 'score', level: 'The result', title: 'Time and scoring', about: 'The limit, penalties, DNF and ties.', text: [
    'The limit is 10 minutes for each cube below 6 cubes, and 60 minutes from 6 cubes on. So 2 cubes get 20 minutes and 5 cubes get 50. At the limit the attempt stops and the limit is your time.',
    'A cube that is one turn away from solved gets +2: it counts as solved and 2 seconds are added. Penalties add up and may pass the limit. Time is cut to whole seconds.',
    'Points are solved minus unsolved. The attempt is a DNF when the points are below zero, or when only one cube is solved.',
    { table: [['Solved', 'Tried', 'Points', 'The attempt'], ...CHECKS.map(c => [`${c.solved}`, `${c.tried}`, `${c.points}`, c.dnf ? 'DNF' : 'counts'])] },
    'When two results have the same points, the shorter time is better. When the time is the same too, the one with fewer unsolved cubes is better.'],
    doit: [['attempt', 'Open an attempt', 'The app counts the time, the points and the limit for you.']] },
];
