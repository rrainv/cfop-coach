// One-handed: what each lesson says and shows, written for a cube held in the left hand. For the right hand the app mirrors the words and
// the examples, except where a lesson is `both`: that one speaks about both hands.
// No page code here: tests/test_oh_web.py runs every example on the simulator.
export const undo = alg => alg.split(/\s+/).filter(Boolean).reverse().map(t => t.endsWith('2') ? t : t.endsWith("'") ? t.slice(0, -1) : `${t}'`).join(' ');
const back = (alg, ends, rest) => ({ setup: undo(alg), alg, ends, ...rest });
export const CROSS = "D' U' L2 F2 B' L F R' L F2 U' L' F B' R' U2 F2 B2 L' U' D' B' R' L' B";     // both crosses below take six moves

// `cases`: moves on a cube with yellow on top, and `ends`: what is true afterwards (cross, f2l, oll or pll). `list`: cases of the library shown below the text,
// and `other`: the ones for the right hand, where they differ.
/** A solve in steps: each picture starts where the one before it ended. */
const chain = (start, steps) => { let setup = start; return steps.map(x => { const k = { ...x, setup }; setup = `${setup} ${x.alg}`; return k; }); };
const SOLVE = "D2 L' B2 U' D' R B L2 U2 R D' B2 F D U R L' D2 U R";
export const LESSONS = [
  { id: 'hand', both: true, level: 'Getting started', title: 'Which hand', about: 'The hand that holds the cube also turns it.', doit: [['practice:two', 'Practise pairs with two sides', 'Put pairs in with one hand, turning only the two easy sides.']], text: [
    'One-handed is the normal 3x3, solved with one hand. That hand holds the cube and turns it at the same time: the palm and some fingers keep it still while the others turn.',
    'In the left hand, the right side and the top are free, so R and U are the easy turns. In the right hand it is the left side and the top. Most algs for two hands are built from R and U already, and that is why many people hold the cube in the left hand, also when they write with the right.',
    'Try both for a few solves. Take the one that feels steady when you turn, not the one that is faster on the first day. The switch at the top of the library, the plan and the practice pages sets your hand for the whole event: every alg, picture and example is made for it.'],
    cases: [{ t: 'The two easy turns', p: 'Do these four moves over and over with one hand. After six rounds the cube is solved again.', setup: '', alg: Array(6).fill("R U R' U'").join(' '), ends: 'pll' }] },
  { id: 'rules', both: true, level: 'Getting started', title: 'The rules', about: 'One hand from the first turn to the last. The table is allowed.', text: [
    'These are the rules of the WCA, as of 2 January 2027. During the 15 seconds of inspection you may use both hands. Then the solve begins, and from the first touch on, only one hand may work on the cube. If the other hand helps, the solve does not count.',
    'You may choose another hand for your next solve, but you cannot change during one. If a piece pops out, you repair the cube with the solving hand only.',
    'You may press the cube against the table while you turn. An accidental touch with another part of the body, without a turn, is left to the judge.',
    'The timer is started and stopped as in every other event. It is stopped with both hands flat on it, so put the cube down first. A round has five solves, and the average is that of the middle three.'],
    link: ['timer', 'Open the timer'] },
  { id: 'first', level: 'Getting started', title: 'Your first solve with one hand', about: 'You need no new method and no new algs.', text: [
    'Solve the cube the way you do with two hands, slowly, and without a clock. Every method works. The first solves take a few minutes.',
    ['Let the left side of the cube rest in your palm.',
      'Check that R and U are free to turn.',
      'If one of them is blocked, shift the cube before you go on.',
      'Turn R and then U a few times, until the cube no longer wobbles.'],
    'Keep the cube in the same grip as long as you can. Each time you put your fingers somewhere else, you lose time and often the thread as well. If one move of an alg always forces you to do that, remember it. Those are the algs you will replace first.',
    'Let your hand rest when it gets tired. If it hurts, stop for the day.',
    'For regular practice, one alg at a time works better than whole solves. The practice page gives you the scramble for a case and asks how it went.'],
    link: ['practice:alg', 'Practise one alg at a time'],
    slips: ['A turn catches halfway: the cube was not square in your hand. Line the layers up and turn again.',
      'R or U will not move: a finger is resting on that side. Shift the cube in your palm until both turn.'] },
  { id: 'sides', level: 'Getting started', title: 'Easy sides and hard sides', about: 'How this app sorts the algs for one hand.', doit: [['library', 'Open the library', 'Open a case you know and compare its algs, the first one and the last one.']], text: [
    'With two hands, a short alg is usually a good one. With one hand it matters more which sides it turns. R and U are easy. A turn of two layers on the right, written r, is close. D and F need another finger or a small change of grip. L is the side your palm holds. B, the middle layers and moves like S need the table or a new grip.',
    'So the app gives every turn a cost: 1 for R and U, 1.5 for r and D, about 2 for F and L, and up to 5 for the middle layers. Half turns cost a little more than quarter turns. The algs of each case are sorted by the sum. A longer alg with only R and U can beat a shorter one with F and B.',
    'This order is our own judgement, not a measurement. Hands differ. If another alg feels better, press Use next to it and the app keeps it, for each hand on its own.'],
    cases: [back("R U R' U R U2 R'", 'oll', { t: 'Only R and U', p: 'Sune: seven moves, and no change of grip.' }), back("R U' L' U R' U' L", 'oll', { t: 'As many moves, but with L', p: 'It does the same job. With one hand, the two turns of the left side cost you the time.' })] },

  { id: 'cross', level: 'The first two layers', title: 'The cross', about: 'Prefer the solution that your hand can turn.', doit: [['timer', 'Open the timer', 'Do a few solves and look at which sides each cross turned.']], text: [
    'Hold white at the bottom, as with two hands. Every cross can be solved in eight moves or fewer, and most scrambles have several short ways. With one hand, take the one with the most R, U and D, even if it is a move longer.',
    'Both ways below solve the same cross in six moves. The first turns only the right side and the bottom. The second needs the back twice and the left side once.',
    'Half turns of the front or back are the slowest. Often you can turn the whole cube during inspection, so that the edges you need are on the right side instead. That turn is free: the clock is not running.',
    'Plan the whole cross before you start. Searching costs the same as with two hands, but each correction costs more.'],
    cases: [{ t: 'Right side and bottom', p: 'Six moves that stay in one grip.', setup: CROSS, alg: "R' D' R D2 R' D", ends: 'cross' }, { t: 'All around', p: 'Also six moves. Try both on your own cube.', setup: CROSS, alg: "R2 U' B2 D2 L' B2", ends: 'cross' }] },
  { id: 'pairs', level: 'The first two layers', title: 'Pairs on the easy side', about: 'Two slots can be filled with R and U alone.', text: [
    'The two slots on the right side, front and back, can be filled with R and U. These are your best places. The front one takes a pair with R U R\', the back one with R\' U\' R.',
    'For a pair whose colours belong in the front right slot, there are many ways that turn only R and U. Below are five cases to begin with. The library shows all of them when you choose "Has an alg with only R and U".'],
    cases: [back("R U R'", 'f2l', { step: 'f2l', t: 'Front right', p: 'The pair waits at the top and goes in.' }), back("R' U' R", 'f2l', { step: 'f2l', t: 'Back right', p: 'The same idea on the other side of R. You do not see this slot, so remember which colours are missing there.' })],
    list: ['f2l-4', 'f2l-1', 'f2l-5', 'f2l-21', 'f2l-27'], other: ['f2l-3', 'f2l-2', 'f2l-6', 'f2l-22', 'f2l-28'], link: ['practice:two', 'Practise pairs with two sides'] },
  { id: 'slots', level: 'The first two layers', title: 'The slots on the other side', about: 'One turn of the whole cube brings them over.', doit: [['timer', 'Open the timer', 'Do a few solves and count the turns of the whole cube between the pairs.']], text: [
    'The two slots on the left are behind your palm. Turning L works, but slowly. The usual way is to turn the whole cube once, so that the slot comes to the right side. With y, the back left slot moves to the back right. With y\', the front left slot moves to the front right.',
    'One turn like that is enough for a whole solve if you plan it: fill both slots on the right, turn the cube with y2, and the other two are on the right. When you may choose between two pairs, take the one that fits the side you are on.',
    'Turn the cube while your eyes are already on the next pair. Then the turn costs almost nothing.'],
    cases: [back("y R' U' R", 'f2l', { step: 'f2l', t: 'Back left', p: 'y brings it to the back right, and R\' U\' R fills it.' }), back("y' R U R'", 'f2l', { step: 'f2l', t: 'Front left', p: "y' brings it to the front right, and R U R' fills it." })] },
  { id: 'front', level: 'The first two layers', title: 'F or a turn of the cube', about: 'Two ways to do what the left index finger does with two hands.', text: [
    'Some pairs go into the front right slot from the front: F\' U\' F. With one hand you can turn F with a finger that reaches around, press the front against the table, or turn the whole cube and use R.',
    'Neither is better for everyone. F keeps the cube still, so you see the next pair. The turn of the cube keeps your fingers where they are. Try both ways below until one of them feels calm, and then always take the same one.'],
    cases: [back("F' U' F", 'f2l', { step: 'f2l', t: 'With F', p: 'Three moves, and the cube stays as it is.' }), { t: 'With a turn of the cube', p: 'The same pair, with R.', setup: undo("F' U' F"), alg: "y' R' U' R", ends: 'f2l', step: 'f2l' }],
    link: ['practice:pair', 'Practise pairs'] },
  { id: 'table', level: 'The first two layers', title: 'The table', about: 'It can hold the cube for you, but it ties you down.', doit: [['library', 'Open the library', 'Find the H perm and try two of its algs, one in the air and one on the table.']], text: [
    'When the cube is pressed on the table, your hand is free to turn sides it cannot turn in the air. Middle layers and turns of the left side become possible at a good speed. That is useful for a few cases of the last layer.',
    'The price is the way down and up again, and that you cannot see the lower sides. So use it for whole algs, not for single moves. Everything before the last layer is better in the air.',
    'Below is the H perm in both styles. Learn the one with R and U first, because it works anywhere.'],
    cases: [{ t: 'In the air', p: 'Only the right side and the top.', setup: "M2 U M2 U2 M2 U M2", alg: "R2 U2 R U2 R2 U2 R2 U2 R U2 R2", ends: 'pll' }, { t: 'On the table', p: 'Seven moves, but the middle layer needs support.', setup: "M2 U M2 U2 M2 U M2", alg: "M2 U M2 U2 M2 U M2", ends: 'pll' }] },

  { id: 'keep', level: 'The last layer', title: 'Which algs you can keep', about: 'Many of your algs for two hands are fine.', text: [
    'You do not have to learn all 78 algs of OLL and PLL again. Start with the ones you know, and look at each only once: does it turn mostly R, U and r? Then keep it.',
    'In the library, choose "My two-handed alg is listed" to see the cases where the alg you use with two hands is among the best five for one hand. The others are the ones worth a second look. Open a case and compare.',
    'Change one alg at a time, and practise the new one until it comes without thinking. Knowing two algs for one case and hesitating between them is slower than either.'],
    link: ['library', 'Open the library'] },
  { id: 'pll', level: 'The last layer', title: 'PLL first', about: 'Four of the 21 turn only R and U.', text: [
    'PLL comes up in almost every solve, so begin here. The two U perms, H and Z can be done with R and U alone. Together they come up once in six or seven solves.',
    'After them, take the ones you meet often: T, Ja and Jb, Ra and Rb, Aa and Ab, F, V, Y and the four G perms each come up once in 18 solves. Only E and the two N perms are rarer. Your study plan puts the easy ones before the hard ones.'],
    list: ['pll-ua', 'pll-ub', 'pll-h', 'pll-z'], link: ['plan', 'Open the plan'] },
  { id: 'oll', level: 'The last layer', title: 'OLL', about: 'The cases with a yellow cross are the easiest.', doit: [['plan', 'Open the plan', 'Start with the group where the yellow cross is there.']], text: [
    'When all four yellow edges look up, only the corners remain, and there are seven cases. Four of them have a short alg with only R and U. They are also the seven of 2-look OLL, so you may know them already.',
    'Until you know the others, make the cross first and then the corners, as with two hands. The best known alg for that is F R U R\' U\' F\', and it turns F only twice.',
    'After that, go by how easy the alg is. The study plan has the other 50 cases in three groups, the kindest algs first.'],
    cases: [back("F R U R' U' F'", 'oll', { step: 'oll', t: 'The cross with one alg', p: 'F at the start and at the end, and R and U between.' })], list: ['oll-27', 'oll-26', 'oll-21', 'oll-22'] },

  { id: 'edges', level: 'Going further', title: 'Fewer changes of grip', about: 'What makes a solve run through without a stop.', doit: [['timer', 'Open the timer', 'Do five solves and note where your fingers move to another place.']], text: [
    'The big difference to two hands is not the speed of one turn but the change of grip. Watch yourself for a few solves and note where your fingers move to another place. It is nearly always the same two or three spots.',
    'Look at the way in and the way out. An alg that begins where the last one ended needs no new grip. That is a good reason to prefer an alg that starts with R after a pair that ended with R.',
    'There are methods that go further. ZZ turns all edges the good way round at the start, and after that the solve needs only R, U and L. Roux uses the middle layer a lot, often on the table. Both are popular for one hand, but nobody has to change: this event works with the cross, pairs, OLL and PLL.'] },
  { id: 'look', level: 'Going further', title: 'Looking ahead', about: 'You turn slower, so you have more time to look.', text: [
    'With one hand each turn takes longer, but your eyes are as fast as ever. So it is easier than with two hands to find the next pair while you solve this one. Use that. A solve with slow turns and no stops beats one with fast turns and pauses.',
    'Do a few solves at half your speed and never stop turning. If you have to stop, you were too fast.',
    'The same works in the last layer. During the last pair, watch the yellow edges. During OLL, watch two corners on one side. Then you know a part of the next case before it is there.'],
    link: ['practice:name', 'Practise seeing the case'] },
  { id: 'right', both: true, level: 'Going further', title: 'The other hand', about: 'Everything mirrored: R becomes L.', doit: [['library', 'Open the library', 'Switch the hand and watch how the algs of one case change.']], text: [
    'Held in the right hand, the cube is a mirror image. R becomes L and turns the other way, U turns the other way, and F too. A case turns into its mirror image as well: Sune becomes Anti-Sune, one J perm the other.',
    'The app does this for you. Set your hand, and every case has its own list of algs, sorted for that hand and checked in the same way.',
    'If you use the right hand and know your algs from two hands, look at both lists before you decide. Some people turn the cube instead and keep the algs they know.'],
    cases: [{ t: 'For the left hand', p: 'Sune with R and U.', setup: undo("R U R' U R U2 R'"), alg: "R U R' U R U2 R'", ends: 'oll', fixed: true }, { t: 'Its mirror image', p: 'The same alg for the right hand, with L and U.', setup: undo("L' U' L U' L' U2 L"), alg: "L' U' L U' L' U2 L", ends: 'oll', fixed: true }] },
  { id: 'commented', level: 'Going further', title: 'One solve, chosen for one hand', about: '47 turns, no L and no B, and the reason for each choice.', doit: [['timer', 'Open the timer', 'Do a solve, then ask for each step whether your hand had an easier way.']], text: [
    'This solve was not picked for few moves. With two hands you would find shorter ways. It was picked for what one hand turns easily: there is no turn of the left side and none of the back in it.',
    'Hold white at the bottom and green in front, and scramble so that yellow is on top. The player shows the moves:', SOLVE,
    'Read each step in the same way: what is there, which ways exist, and why this one. Two turns of the whole cube come before the pairs. Each brings the next open slot to the front right, and neither is there only to see something.'],
    cases: chain(SOLVE, [
      { t: 'The cross', p: 'Five turns, all of the right side and the bottom, so the grip never changes. One slot at the left is filled by luck when the cross is done.', alg: "R' D2 R D' R'", ends: 'cross' },
      { t: 'The first pair', p: 'Corner and edge are both on top, but they do not fit each other yet. The front turns away, the edge moves over, and then R and U finish it. F costs a little, a turn of the cube would cost more.', alg: "U F' U F U2 R U R'", ends: 'pair' },
      { t: 'The second pair', p: 'One turn of the whole cube brings the next open slot to the front right. The pair goes in with the same idea as before, so your fingers are already in place.', alg: "y U2 F' U F U R U R'", ends: 'pair' },
      { t: 'The third pair', p: 'The last open slot, again after one y. Only R and U. While they run, the yellow edges on top lie in view.', alg: "y U' R U2 R' U' R U2 R'", ends: 'f2l' },
      { t: 'OLL', p: 'The yellow cross is there, so it is one of the seven cases without a turned edge. This is Anti-Sune, written with R and U alone.', alg: "U R' U' R U' R' U2 R", ends: 'oll' },
      { t: 'PLL', p: 'Three corners go round: an A perm. x\' tips the cube once, and then only R, U and D turn. It is one grip for the whole alg.', alg: "U x' R U' R D2 R' U R D2 R2", ends: 'pll' }]) },
  { id: 'spend', level: 'Going further', title: 'Where one hand loses time', about: 'Three kinds of lost time, and which one is yours.', doit: [['timer', 'Open the timer', 'Turn on Steps, and film one solve of the twelve.'], ['practice:two', 'Practise pairs with two sides', 'If the pairs are what costs you.']], text: [
    'Film one solve and watch it at a quarter of the speed. Sort every moment in which nothing turns, or in which it turns badly, into one of three kinds.',
    ['The cube stands still and your fingers are ready: you are looking. Slower turning helps, with your eyes on the next pair.', 'Your fingers walk to another place: a change of grip. Another alg helps, or another order of the pairs.', 'A turn starts twice or stops halfway: the hand is tired or the cube too tight. Shorter practice and a looser cube help.'],
    'Most people guess wrongly. They believe that their hand is slow, and the film shows that they look.',
    'Take only the kind that comes up most, for two weeks. A strong hand grows by itself with the solves, looking does not.',
    'Practise in short rounds: ten or fifteen minutes, then a rest. A tired hand learns bad turns. Stop at once when it hurts.'] },
];
