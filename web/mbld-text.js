// The eight lessons of multi-blind. No imports, so the tests can read it. CHECKS are the examples of the last lesson.
export const CHECKS = [
  { solved: 2, tried: 2, points: 2, dnf: false },
  { solved: 1, tried: 2, points: 0, dnf: true },
  { solved: 2, tried: 4, points: 0, dnf: false },
  { solved: 2, tried: 5, points: -1, dnf: true },
  { solved: 5, tried: 6, points: 4, dnf: false },
];

export const LESSONS = [
  { id: 'ready', level: 'Before you start', title: 'Is multi-blind for you?', about: 'What the event is, and what you need first.', text: [
    'In multi-blind you memorise several 3x3 cubes, put the blindfold on and solve all of them. One clock runs for the whole attempt, from the first look to the last turn.',
    'Start when you can solve one cube blindfolded more often than not. If single cubes still fail often, two cubes will fail more, and you learn little from it. The Blindfolded lessons come first.',
    'Nothing new is turned here. You use the same buffers, letters and algorithms as for one cube. What is new is holding more memory and keeping it in order.'] },
  { id: 'two', level: 'Before you start', title: 'Two cubes', about: 'The smallest attempt, and the habit that everything else grows from.', text: [
    'Two cubes is the smallest attempt. Both must be solved for it to count: one of two is a DNF.',
    'For two cubes this is enough: memorise the first cube, then the second, then go through the first again, then the second again. Only then put the blindfold on.',
    'When you finish a cube, put it down on the same side of the table every time, so your hands never take a solved cube again.'] },
  { id: 'words', level: 'Memory', title: 'Words that stay', about: 'Pictures that survive while you memorise the next cube.', text: [
    'For one cube you can often repeat the letters in your head. That fails with two cubes, because the second cube pushes out the first.',
    'Turn every letter pair into the same word every time, and see the picture. Let each picture do something to the next one. Add your words under Letter pairs.',
    'A cube needs about twenty letters, so about ten pairs. Use pictures for everything. Only the cube you solve first can keep a few letters as sounds, because sounds do not last through several cubes.'] },
  { id: 'places', level: 'Memory', title: 'Places in a route', about: 'A fixed walk that keeps cubes apart.', text: [
    'Choose rooms or spots you know well and put them in a fixed order, for example the walk from your front door to your bed. Each place holds a few pictures.',
    'Give every cube its own places. A common plan is one place for two or three pairs, so a cube takes about four to five places for its edges and corners.',
    'Always walk the route the same way. You can write your places down on the Practice page.'] },
  { id: 'review', level: 'Memory', title: 'Reviewing', about: 'When to go back, and how often.', text: [
    'A picture seen once is weak. Go back to it soon, and again after a little longer.',
    'A plan for three cubes or more: memorise a cube, review it at once, memorise the next, review it, and after all cubes walk the whole route once or twice more.',
    'The attempt screen has a review round that shows the cubes again from the first one. Where a picture does not come back at once, repair it before you close your eyes.'] },
  { id: 'order', level: 'The solve', title: 'The order of solving', about: 'Which cube first, and what to do when one is stuck.', text: [
    'Many people solve the last cube first, while it is fresh, and then the others in the order they memorised them. The early cubes have had the most reviews, so they can wait.',
    'Solve one cube fully before you take the next: edges, parity if there is one, then corners.',
    'If a memory is gone, do not sit on it until the clock is lost. Skip that cube, solve the others and come back. An unsolved cube costs the same whether you tried it or not.'] },
  { id: 'count', level: 'The result', title: 'How many cubes to try', about: 'Points reward cubes you solve, and punish cubes you miss.', text: [
    'Your points are the solved cubes minus the unsolved cubes. Trying one more cube adds a point if you solve it and takes one away if you miss it.',
    'So add a cube only when your last attempts were clean or nearly clean. If you often miss two or more, try fewer and make them reliable.',
    'Also check the clock. Up to six cubes, each cube adds 10 minutes. From six on the limit stays at 60 minutes, so another cube only fits if you had time left.'] },
  { id: 'score', level: 'The result', title: 'Time and scoring', about: 'The limit, penalties, DNF and ties.', text: [
    'The limit is 10 minutes for each cube below 6 cubes, and 60 minutes from 6 cubes on. So 2 cubes get 20 minutes and 5 cubes get 50. At the limit the attempt stops and the limit is your time.',
    'A cube that is one turn away from solved gets +2: it counts as solved and 2 seconds are added. Penalties add up and may pass the limit. Time is cut to whole seconds.',
    'Points are solved minus unsolved. The attempt is a DNF when the points are below zero, or when only one cube is solved.',
    ...CHECKS.map(c => `${c.solved} of ${c.tried} solved gives ${c.points} points${c.dnf ? ', and it is a DNF' : ''}.`),
    'When two results have the same points, the shorter time is better. When the time is the same too, the one with fewer unsolved cubes is better.'] },
];
