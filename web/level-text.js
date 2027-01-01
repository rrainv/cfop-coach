// The ladder: the same five levels for every event. The limits are rounded from public WCA results: the best averages (for
// Blindfolded the best single) at 74 to 90 competitions between June and November 2026. The big cubes, One-handed and the Megaminx come from 40 competitions each. The third level begins at the slowest
// quarter, the fourth at the middle, the fifth at the fastest tenth. tests/test_levels.py checks every link.
// Roux has the limits of the 3x3, because the results do not say which method a solve used. 4x4 and 5x5 blindfolded have
// no limits: theirs have not been taken from results, so their levels go by what you can do. `note` says so on the page.
import { dressed } from './schemes.js';

export const LEVELS = ['First solve', 'Basics', 'Improving', 'Advanced', 'Expert'];
// limits: slower than the first is level 2, and so on. work: [what, why now, button, where it leads].
const NO_TIMES = 'There are no time limits yet: the limits of most other events were taken from public WCA results, and that has not been done for this event.';
export const LADDER = {
  333: { name: '3x3', unit: 'seconds', ask: 'Your usual average', limits: [30, 16, 9], timer: '3x3', levels: [
    { goal: 'You solve the cube without looking anything up.', work: [
      ['The route to your first solve', 'One step at a time, on your own cube.', 'Open the route', 'lessons', 'route'],
      ['Two example solves', 'Two whole solves step by step, each with a habit to avoid.', 'Open the first one', 'lessons', 'guide:ex-sides']] },
    { goal: 'You solve with CFOP: cross, four pairs, and the last layer in four looks.', work: [
      ['The cross at the bottom', 'It is the start of every solve, and planning it costs no time on the clock.', 'Practise the cross', 'cross'],
      ['Corner and edge together', 'Pairs replace two steps by one. This is the biggest gain at this level.', 'Open the lesson', 'lessons', 'route:pairs'],
      ['2-look last layer', 'Few algs, and they finish every cube.', 'Open the guide', 'lessons', 'guide:two-look'],
      ['Two example solves', 'A cross planned as a whole, and corner and edge as one pair.', 'Open the first one', 'lessons', 'guide:ex-cross']] },
    { goal: 'You know full PLL and solve pairs with few cube turns.', work: [
      ['All of PLL', '21 cases, and one of them comes up in almost every solve.', 'Open PLL', 'pll'],
      ['Pairs without turning the cube', 'A turned cube is a pause, and you lose sight of the next pair.', 'Open the guide', 'lessons', 'guide:no-turns'],
      ['OLL, a stage at a time', 'After PLL, because each case comes up less often.', 'Open your plan', 'plan'],
      ['Two example solves', 'No cube turns, and the easy pair before the hard one.', 'Open the first one', 'lessons', 'guide:ex-hold']] },
    { goal: 'You know every OLL and PLL and rarely stop between steps.', work: [
      ['The rest of OLL', 'Every case you know saves you a second look.', 'Open your plan', 'plan'],
      ['The next pair while you solve this one', 'Most of the time left is in the pauses, not in the turning.', 'Open the guide', 'lessons', 'guide:next-pair'],
      ['Better pairs', 'Look up the pairs you meet often and compare your way with a shorter one.', 'Open F2L', 'f2l'],
      ['Recognising OLL', 'A case you see at once is as good as a faster alg.', 'Open the guide', 'lessons', 'guide:reading'],
      ['Two example solves', 'A first pair that helps the next, and one look for each half of the last layer.', 'Open the first one', 'lessons', 'guide:ex-next']] },
    { goal: 'The first pair is planned with the cross, and nothing in the last layer surprises you.', work: [
      ['Cross and first pair together', 'You have 15 seconds to look. Use them for more than the cross.', 'Practise the cross', 'cross'],
      ['Your slowest cases', 'With all cases known, the slow ones decide.', 'Open Statistics', 'stats'],
      ['Extra sets', 'COLL, Winter Variation, OLLCP and ZBLL skip a step or make the next one easier. One set at a time.', 'Open More sets', 'sets'],
      ['Two example solves', 'A pair solved with the cross, and a last pair that finishes the top.', 'Open the first one', 'lessons', 'guide:ex-xcross']] }] },
  oh: { name: 'One-handed', unit: 'seconds', ask: 'Your usual average', limits: [36, 26, 15], timer: '3x3-oh', levels: [
    { goal: 'You finish a solve with one hand.', work: [['Getting started', 'You need no new method. Which hand, the rules, and your first solves.', 'Open the lessons', 'oh', 'lesson:hand']] },
    { goal: 'You solve pairs with two sides where you can, and know which algs suit one hand.', work: [
      ['Easy sides and hard sides', 'Which sides an alg turns matters more than how long it is.', 'Open the lesson', 'oh', 'lesson:sides'],
      ['Pairs with two sides', 'Half of the solve is F2L, and a change of grip in every pair adds up.', 'Practise them', 'oh', 'practice:two'],
      ['The four PLLs with two sides', 'The easiest algs there are for one hand.', 'Open your plan', 'oh', 'plan']] },
    { goal: 'You know every PLL with an alg that suits your hand.', work: [
      ['Which algs you can keep', 'Many of yours are fine. Find the ones that are not.', 'Open the lesson', 'oh', 'lesson:keep'],
      ['The slots on the other side', 'One planned turn of the cube instead of three.', 'Open the lesson', 'oh', 'lesson:slots'],
      ['The rest of PLL', 'Almost every solve ends with one.', 'Open your plan', 'oh', 'plan']] },
    { goal: 'You know every OLL and PLL for one hand and rarely stop.', work: [
      ['OLL, the easiest algs first', 'Each one saves a second alg and a second look.', 'Open your plan', 'oh', 'plan'],
      ['Fewer changes of grip', 'They are where the time goes, more than the turning.', 'Open the lesson', 'oh', 'lesson:edges'],
      ['A cross your hand can turn', 'The same cross often has a way without F and B.', 'Open the lesson', 'oh', 'lesson:cross']] },
    { goal: 'You see the next step while you turn, and every alg runs in one grip.', work: [
      ['Looking ahead', 'You turn slower than with two hands, so there is time to look.', 'Open the lesson', 'oh', 'lesson:look'],
      ['Every case at a glance', 'A case you see at once costs no pause.', 'Practise seeing them', 'oh', 'practice:name'],
      ['Other algs for the same case', 'With every case known, how well an alg turns decides.', 'Open the library', 'oh', 'library'],
      ['COLL and ZBLL', 'Many use them for one hand. Choose your hand above the cases, and the algs are sorted for it.', 'Open More sets', 'sets']] }] },
  two: { name: '2x2', unit: 'seconds', ask: 'Your usual average', limits: [8, 5.5, 3], timer: '2x2', levels: [
    { goal: 'You solve the 2x2 without looking anything up.', work: [['Your first solve', 'Three steps, and algs you may know from the 3x3.', 'Open the lessons', 'two', 'lesson:cube']] },
    { goal: 'You solve with Ortega.', work: [
      ['A side instead of a layer', 'The first step gets shorter, because the sides do not have to match.', 'Open the lesson', 'two', 'lesson:face'],
      ['A short first side', 'Most scrambles have a side within three moves. Learn to find it.', 'Practise', 'two', 'practice:side'],
      ['The 12 cases of Ortega', 'The smallest set that finishes every cube quickly.', 'Open your plan', 'two', 'plan']] },
    { goal: 'You know what the next step will be before you finish this one.', work: [
      ['See it before you start', 'The first side is short enough to plan all of it.', 'Open the lesson', 'two', 'lesson:look'],
      ['No pause between the steps', 'The bottom layer can be read before the top alg.', 'Open the lesson', 'two', 'lesson:flow'],
      ['Read the bars at once', 'The last step has five cases, so the time is in the seeing.', 'Practise reading', 'two', 'practice:bars']] },
    { goal: 'You solve the first layer and finish with one alg.', work: [
      ['CLL', '40 cases that replace two steps. Learn one shape at a time.', 'Open your plan', 'two', 'plan'],
      ['Which kind is it', 'The kinds of one shape look alike, so train the difference.', 'Practise', 'two', 'practice:name'],
      ['The last turn', 'An alg moves the corners the same way every time, so you can know the end before you start.', 'Open the lesson', 'two', 'lesson:auf']] },
    { goal: 'Any first side will do, and you know the case before you start.', work: [
      ['EG-1, then EG-2', 'They let you take the shortest side, whatever is below it. EG-1 comes up more often.', 'Open the lesson', 'two', 'lesson:eg'],
      ['The whole solve in one look', 'There is no time left to think during the solve.', 'Open the lesson', 'two', 'lesson:onelook']] }] },
  four: { name: '4x4', unit: 'seconds', ask: 'Your usual average', shown: 'or a number of seconds', limits: [62, 49, 33], timer: '4x4', levels: [
    { goal: 'You solve the 4x4 with at most two algs looked up.', work: [['Your first solve', 'Centres, edges, and a 3x3 at the end.', 'Open the lessons', 'four', 'lesson:pieces']] },
    { goal: 'Every step works without help, the parities too.', work: [
      ['The two parity algs', 'You need at least one of them in three solves out of four.', 'Practise them', 'four', 'practice:alg'],
      ['The first two centres', 'Ten moves are enough, and you can plan part of them before you start.', 'Practise two centres', 'four', 'practice:two'],
      ['Joining edges in rounds', 'Slide, swap, slide back. The fewer stops, the better.', 'Practise joining', 'four', 'practice:edge']] },
    { goal: 'You solve with Yau, and three edges come out of one slide now and then.', work: [
      ['Yau', 'The cross is done before the edges, so a whole search is gone.', 'Open the lesson', 'four', 'lesson:yau'],
      ['Three, two, three', 'Eight edges in three slides.', 'Open the lesson', 'four', 'lesson:yau-edges'],
      ['The last two centres', 'Seven cases, and each is a few moves long.', 'Open the library', 'four', 'library:centres']] },
    { goal: 'You stop only once or twice in a solve.', work: [
      ['PLL parity in one alg', 'It comes up in half of all solves.', 'Open your plan', 'four', 'plan'],
      ['Looking while you turn', 'Most of what is left is in the pauses.', 'Open the lesson', 'four', 'lesson:look'],
      ['Parity at a glance', 'The sooner you see it, the shorter the pause before the alg.', 'Practise it', 'four', 'practice:parity']] },
    { goal: 'You plan the first centres and an edge before you start.', work: [
      ['Planning two centres', 'Compare your way with the short ones.', 'Practise two centres', 'four', 'practice:two'],
      ['Every parity case by name', 'Two sides have to be enough.', 'Practise naming them', 'four', 'practice:name'],
      ['Other algs for the same case', 'With every case known, how well an alg turns decides.', 'Open the library', 'four', 'library']] }] },
  five: { name: '5x5', unit: 'seconds', ask: 'Your usual average', shown: 'or a number of seconds', limits: [105, 85, 57], timer: '5x5', levels: [
    { goal: 'You solve the 5x5 on your own.', work: [['Your first solve', 'Centres in bars, edges in rounds, then a 3x3.', 'Open the lessons', 'five', 'lesson:pieces']] },
    { goal: 'Centres and edges work without help.', work: [
      ['Centres in whole bars', 'Single pieces cost the most time.', 'Open the lesson', 'five', 'lesson:centres'],
      ['The parity', 'It comes up in half of all solves.', 'Open the lesson', 'five', 'lesson:parity'],
      ['Joining edges', 'Keep to one pattern until it runs by itself.', 'Practise joining', 'five', 'practice:edge']] },
    { goal: 'You solve with Yau, or have a fixed order for the edges.', work: [
      ['Yau on a 5x5', 'The cross comes early, and fewer places are left to search.', 'Open the lesson', 'five', 'lesson:yau'],
      ['The last two edges', '13 cases, a few at a time.', 'Open your plan', 'five', 'plan'],
      ['The last two centres', 'The three short cases first.', 'Open the lesson', 'five', 'lesson:last-centres']] },
    { goal: 'You slide freely and stop rarely.', work: [
      ['Free slicing', 'The wide turns back fall away for the first half of the edges.', 'Open the lesson', 'five', 'lesson:freeslice'],
      ['All cases of the last two edges', 'One look instead of two or three.', 'Practise naming them', 'five', 'practice:name']] },
    { goal: 'You plan the first centre before you start.', work: [
      ['The first centre in inspection', 'The line and the first bar, then all of it.', 'Practise it', 'five', 'practice:first'],
      ['Other algs for the same case', 'With every case known, how well an alg turns decides.', 'Open the library', 'five', 'library']] }] },
  six: { name: '6x6', unit: 'seconds', ask: 'Your usual average', shown: 'or a number of seconds', limits: [185, 140, 100], timer: '6x6', levels: [
    { goal: 'You solve the 6x6 on your own.', work: [['Your first solve', 'What is new after the 4x4 and the 5x5.', 'Open the lessons', 'six', 'lesson:pieces']] },
    { goal: 'You build centres bar by bar.', work: [
      ['Four bars for a centre', 'The middle ones first.', 'Open the lesson', 'six', 'lesson:centres'],
      ['Both parities', 'The algs of the 4x4 with three layers.', 'Open the lesson', 'six', 'lesson:parity']] },
    { goal: 'The last two centres and edges no longer stop you.', work: [
      ['The last two centres', 'Start with the cases where one piece is left.', 'Open your plan', 'six', 'plan'],
      ['The first centre', 'It trains your eye for bars, and all six centres need that.', 'Practise it', 'six', 'practice:first']] },
    { goal: 'You turn steadily, and your eyes are one bar ahead.', work: [
      ['Where the time goes', 'Centres on their own, again and again.', 'Open the lesson', 'six', 'lesson:look'],
      ['Joining edges', 'Two and three pieces at a time.', 'Practise joining', 'six', 'practice:edge']] },
    { goal: 'The whole solve runs without a stop.', work: [
      ['Every case of the last two centres', '32 cases, for one look instead of three.', 'Practise naming them', 'six', 'practice:name'],
      ['Other algs for the same case', 'With every case known, how well an alg turns decides.', 'Open the library', 'six', 'library']] }] },
  seven: { name: '7x7', unit: 'seconds', ask: 'Your usual average', shown: 'or a number of seconds', limits: [270, 210, 150], timer: '7x7', levels: [
    { goal: 'You solve the 7x7 on your own.', work: [['Your first solve', 'What is new after the 5x5 and the 6x6.', 'Open the lessons', 'seven', 'lesson:pieces']] },
    { goal: 'You build centres bar by bar.', work: [
      ['Five bars for a centre', 'From the middle to the outside.', 'Open the lesson', 'seven', 'lesson:centres'],
      ['The first centre', 'Every bar you see at once saves a search.', 'Practise it', 'seven', 'practice:first']] },
    { goal: 'The last two centres and edges no longer stop you.', work: [
      ['The last two centres', 'The cases of the 5x5 with blocks.', 'Open the lesson', 'seven', 'lesson:last-centres'],
      ['The last two edges', 'One flipped layer first, then the 13 cases.', 'Open your plan', 'seven', 'plan']] },
    { goal: 'You keep one speed from the first turn to the last.', work: [
      ['A steady rhythm', 'Compare the time for your centres from week to week.', 'Open the lesson', 'seven', 'lesson:look'],
      ['Joining edges', 'Two pieces on one side together.', 'Practise joining', 'seven', 'practice:edge']] },
    { goal: 'The whole solve runs without a stop.', work: [
      ['Every case by name', 'So that no picture at the end is new.', 'Practise naming them', 'seven', 'practice:name'],
      ['Other algs for the same case', 'With every case known, how well an alg turns decides.', 'Open the library', 'seven', 'library']] }] },
  pyra: { name: 'Pyraminx', unit: 'seconds', ask: 'Your usual average', limits: [14, 9.5, 4], timer: 'pyra', levels: [
    { goal: 'You solve the Pyraminx without looking anything up.', work: [['Your first solve', 'One side without algs, and one alg for the rest.', 'Open the lessons', 'pyra', 'lesson:pieces']] },
    { goal: 'You finish with one alg after the first layer.', work: [
      ['The five cases of the last three edges', 'One look and one alg instead of up to four rounds.', 'Open the lesson', 'pyra', 'lesson:five'],
      ['A short layer', 'Most layers can be shorter than the first one you see.', 'Practise layers', 'pyra', 'practice:layer'],
      ['Turning without stops', 'At this level most of the time is in the pauses. Do each alg until your hands know it.', 'Practise the algs', 'pyra', 'practice:alg']] },
    { goal: 'You leave one edge out and solve the last four together.', work: [
      ['The V', 'It saves the moves and the look for the third edge.', 'Open the lesson', 'pyra', 'lesson:v'],
      ['The last four edges', '30 new cases with short algs. Begin with the group of eight.', 'Open your plan', 'pyra', 'plan'],
      ['Reading by the yellow edge', 'It cuts the cases you have to tell apart to a dozen.', 'Open the lesson', 'pyra', 'lesson:yellow']] },
    { goal: 'You know every case, and you plan more than the V.', work: [
      ['Where the last edge goes', 'Knowing it before you start takes away most of the pause.', 'Practise following it', 'pyra', 'practice:next'],
      ['A short V every time', 'Nine of ten scrambles have one in four moves or fewer.', 'Practise the V', 'pyra', 'practice:v'],
      ['The last turn', 'You can know it before the alg begins.', 'Practise it', 'pyra', 'practice:turn']] },
    { goal: 'You see the case before you start the clock.', work: [
      ['One look', 'The V and the case after it, both planned.', 'Open the lesson', 'pyra', 'lesson:one'],
      ['More than one way in', 'Compare the short starts of a scramble and what each one leaves.', 'Open the solver', 'pyra', 'solver'],
      ['Other algs for the same case', 'With every case known, how well an alg turns decides.', 'Open the library', 'pyra', 'library'],
      ['Ends with an unfinished V', 'One good bottom edge is enough. One alg does the rest.', 'Open the lesson', 'pyra', 'lesson:one-edge']] }] },
  mega: { name: 'Megaminx', unit: 'seconds', ask: 'Your usual average', limits: [106, 80, 48], timer: 'megaminx', levels: [
    { goal: 'You solve the Megaminx without looking anything up.', work: [['Your first solve', 'Most of it is the first two layers of a 3x3, only more of them.', 'Open the lessons', 'mega', 'lesson:parts']] },
    { goal: 'You solve pairs all the way up, and the last layer in four steps.', work: [
      ['The last layer in four steps', 'A few short algs replace a long way around.', 'Open the lesson', 'mega', 'lesson:four'],
      ['The part in the middle', 'It is the longest part of the solve, so an order for it saves the most.', 'Open the lesson', 'mega', 'lesson:middle'],
      ['The last pairs', 'With grey on top they lie in ways you can learn to see at once.', 'Practise pairs', 'mega', 'practice:pair']] },
    { goal: 'You know every case for the edges and corners up, and stop less in the middle.', work: [
      ['All sixteen cases for the corners up', 'You need one of them in almost every solve.', 'Open your plan', 'mega', 'plan'],
      ['An order for the middle', 'Most of the time goes into looking for pieces.', 'Open the lesson', 'mega', 'lesson:order'],
      ['The star, planned before you start', 'It is the one step you can see through to its end before the clock runs.', 'Plan the star', 'mega', 'practice:star']] },
    { goal: 'Four looks for the last layer, and each step in one alg.', work: [
      ['The corners home', 'The longer cases take away the second alg at the very end.', 'Open the lesson', 'mega', 'lesson:corners-home'],
      ['Pairs with a piece in the slot', 'They cost the most moves when you have to think.', 'Open your plan', 'mega', 'plan'],
      ['Naming a case at once', 'The algs are quick. Seeing which one you need often is not.', 'Practise naming them', 'mega', 'practice:name']] },
    { goal: 'You find the next pair while you solve this one, all the way to the top.', work: [
      ['Better algs for the same case', 'Each case has more than one. Keep the one that fits your hands.', 'Open the library', 'mega', 'library'],
      ['Turning well', 'How to hold it, and which version of an alg to keep.', 'Open the lesson', 'mega', 'lesson:hands'],
      ['The last pair and the edges in one alg', '60 cases that take one step out of the last layer.', 'Open the lesson', 'mega', 'lesson:pair-and-edges'],
      ['Edges and corners up in one alg', '240 cases that save a look in nearly every solve.', 'Open the lesson', 'mega', 'lesson:top-in-one'],
      ['Edges and corners home in one alg', '136 cases. With them the last layer is two algs.', 'Open the lesson', 'mega', 'lesson:home-in-one']] }] },
  fto: { name: 'FTO', unit: 'seconds', ask: 'Your usual average', limits: [120, 60, 30], timer: 'fto', levels: [
    { goal: 'You solve the FTO without looking anything up.', work: [['Your first solve', 'Centres, triples and a few short moves for the top.', 'Open the lessons', 'fto', 'lesson:parts']] },
    { goal: 'You build blocks without breaking the ones you have.', work: [
      ['The first centre', 'Everything after it is built beside it.', 'Practise it', 'fto', 'practice:centre'],
      ['One triple at a time', 'Joining a corner and its triangles is the move you make most.', 'Practise triples', 'fto', 'practice:triple'],
      ['Keeping what is done', 'A finished centre has to survive the next one.', 'Practise it', 'fto', 'practice:finish']] },
    { goal: 'You know the inserts and the top triples, and you plan the first centre.', work: [
      ['The last bottom triple', 'Every solve gets there, and ends it with an insert or a join case.', 'Open your plan', 'fto', 'plan'],
      ['Which half first', 'Building out of the way saves turns.', 'Open the lesson', 'fto', 'lesson:order'],
      ['Planning the first centre', 'Inspection is free time.', 'Open the lesson', 'fto', 'lesson:ahead']] },
    { goal: 'You pause little, and fix three top triangles in one alg.', work: [
      ['Three triangles', 'These cases end solves that only have triangles left.', 'Open the lesson', 'fto', 'lesson:triangles'],
      ['The last centres', 'Three pieces in one move sequence instead of a search.', 'Open the library', 'fto', 'library:centre3'],
      ['Naming a case at once', 'The algs are quick. Seeing which one you need often is not.', 'Practise naming them', 'fto', 'practice:name']] },
    { goal: 'You know the larger triangle set and look ahead into the next block.', work: [
      ['The other triangles', 'Two, four, five or six wrong triangles, each in one alg. Most are longer than the three triangle ones.', 'Open the library', 'fto', 'library:tri'],
      ['Better algs for the same case', 'Keep the one that fits your hands.', 'Open the library', 'fto', 'library'],
      ['The whole top at once', 'One alg in place of two algs.', 'Open the lesson', 'fto', 'lesson:whole-top']], later: 'The longer whole tops can wait. The two steps do them as well.' }] },
  sq: { name: 'Square-1', unit: 'seconds', ask: 'Your usual average', limits: [38, 26, 12], timer: 'square1', levels: [
    { goal: 'You solve the Square-1 without looking anything up.', work: [['Your first solve', 'How it turns, how it becomes square again, and eight algs for the rest.', 'Open the lessons', 'sq', 'lesson:pieces']] },
    { goal: 'You find the way back to the square on your own, and each step after it in one or two algs.', work: [
      ['The shapes up to three slices', 'Every other shape ends in one of these seventeen.', 'Open the lesson', 'sq', 'lesson:shape'],
      ['Corners and edges up', 'Fourteen short cases that take away the second look.', 'Open your plan', 'sq', 'plan'],
      ['Solving a shape without help', 'It trains your eye for what a slice does.', 'Practise shapes', 'sq', 'practice:shape']] },
    { goal: 'You plan the shape before you start, and know every case up to the corner places.', work: [
      ['More shapes', 'Forty-four cases with four slices, each with one new slice.', 'Open the lesson', 'sq', 'lesson:shapes-more'],
      ['All eight cases for the corner places', 'After that this step takes one alg.', 'Open the library', 'sq', 'library:cp'],
      ['Naming a case at once', 'You have to read two layers, and one of them is below.', 'Practise naming them', 'sq', 'practice:name']] },
    { goal: 'You do the edge places in one alg, and know most shapes.', work: [
      ['The edge places', 'The cases that come up most save the most.', 'Open the lesson', 'sq', 'lesson:look'],
      ['Shapes with five slices', 'The largest group. A few at a time are enough.', 'Open your plan', 'sq', 'plan'],
      ['The other parity algs', 'They finish the solve when only the top is left, and give you a choice when it is not.', 'Open the library', 'sq', 'library:par']] },
    { goal: 'You see the whole shape, and the corners after it, before you start the clock.', work: [
      ['Better algs for the same case', 'Most cases have more than one. Keep the one that fits your hands.', 'Open the library', 'sq', 'library'],
      ['Turning well', 'Where the slice sticks, and turning both layers at once.', 'Open the lesson', 'sq', 'lesson:hands']], later: 'The page Parity in the shape teaches you to see it before the first slice.' }] },
  skewb: { name: 'Skewb', unit: 'seconds', ask: 'Your usual average', limits: [13, 9, 4.5], timer: 'skewb', levels: [
    { goal: 'You solve the Skewb without looking anything up.', work: [['Your first solve', 'One layer without algs, and one trigger of four moves for the rest.', 'Open the lessons', 'skewb', 'lesson:pieces']] },
    { goal: 'You finish the corners and then the centres without hesitating.', work: [
      ['Any colour for the first layer', 'It saves a whole move on average, and most scrambles have a layer in four.', 'Open the lesson', 'skewb', 'lesson:any'],
      ['Finding a short layer', 'Most layers can be shorter than the first one you see.', 'Practise layers', 'skewb', 'practice:layer'],
      ['Pi and Peanut from above', 'Reading them with the layer at the bottom saves you a look.', 'Open the lesson', 'skewb', 'lesson:two']] },
    { goal: 'One alg for the corners and one for the centres.', work: [
      ['The centres', '14 cases instead of up to four rounds of the same trigger.', 'Open the lesson', 'skewb', 'lesson:centres'],
      ['The triggers without stops', 'S and H come in most of your algs, so every bit of speed counts many times.', 'Practise the algs', 'skewb', 'practice:alg'],
      ['The corners before you start', 'Knowing Pi or Peanut early takes away one pause.', 'Practise it', 'skewb', 'practice:next']] },
    { goal: 'You solve many cases after the layer in one alg.', work: [
      ['All at once', 'It takes a whole look away. Learn one kind of centres at a time.', 'Open your plan', 'skewb', 'plan'],
      ['Reading a case', 'Corners first, then the front and the top centre.', 'Practise naming them', 'skewb', 'practice:name']] },
    { goal: 'You know every case, and you see it before you start.', work: [
      ['One look', 'The layer and the case after it, both planned.', 'Open the lesson', 'skewb', 'lesson:one'],
      ['More than one layer', 'Compare the short layers of a scramble and what each one leaves.', 'Open the solver', 'skewb', 'solver'],
      ['Other algs for the same case', 'With every case known, how well an alg turns decides.', 'Open the library', 'skewb', 'library']] }] },
  bld: { name: 'Blindfolded', unit: 'seconds', shown: 'or a number of seconds', ask: 'A usual time for a solve that worked', limits: [150, 80, 25], timer: '3bld', levels: [
    { goal: 'You solve a cube with your eyes closed, however long it takes.', work: [
      ['From one letter to a full solve', 'Tracing, memorising and solving, one after another.', 'Open the lessons', 'bld', 'course']] },
    { goal: 'Most of your solves work.', work: [
      ['Words for your pairs', 'Pictures you already have are quicker than pictures you invent.', 'Open Letter pairs', 'bld', 'pairs'],
      ['Setups without thinking', 'Every pause in the solving is a chance to forget something.', 'Practise the letters', 'bld', 'algs:letters'],
      ['Tracing without a mistake', 'One wrong letter spoils the whole solve.', 'Practise tracing', 'bld', 'train']] },
    { goal: 'You use M2 for edges and turn flipped and twisted pieces with one alg.', work: [
      ['M2', 'It takes less than half the moves for your edges.', 'Open the lesson', 'bld', 'lesson:m2'],
      ['Flips and twists in one go', 'Two turned pieces cost four letters otherwise.', 'Open the lesson', 'bld', 'lesson:turned-algs'],
      ['The first commutators', 'You can begin with a single pair and use it the same day.', 'Open the lesson', 'bld', 'lesson:comm-idea']] },
    { goal: 'You solve most corner pairs with commutators, then the edges too.', work: [
      ['Corner pairs', 'A pair takes about 36 moves with single letters and about 9 as a commutator. Nothing else saves as much.', 'Open your plan', 'bld', 'plan'],
      ['Edge pairs', 'From M2 the gain is smaller, about 15 moves to 8, so they come second.', 'Look them up', 'bld', 'library:edge']] },
    { goal: 'You know all your pairs, and memorising takes less time than solving.', work: [
      ['Every pair, and none slow', 'Time them one by one. The app finds the ones that hold you up.', 'Time your algs', 'bld', 'timed'],
      ['Straight from the cube', 'At this speed memorising is the longer half.', 'Open the lesson', 'bld', 'lesson:blind']] }] },
  roux: { name: 'Roux', unit: 'seconds', ask: 'Your usual average with Roux', limits: [30, 16, 9], timer: null,
    note: 'These are the time limits of the 3x3 levels. The public WCA results do not record which method a solve used, so there are no limits of their own for Roux. Only the skills are different. The Timer does not know your method either, so type your average here.', levels: [
    { goal: 'You solve the cube with Roux without looking anything up.', work: [
      ['The lessons, in order', 'They go from the two blocks to the last six edges.', 'Open the lessons', 'roux', 'lesson:what'],
      ['Your study plan', 'It puts the steps of a first solve in an order.', 'Open your plan', 'roux', 'plan']] },
    { goal: 'You build both blocks on your own, do the corners in two looks and the last six edges in three steps.', work: [
      ['The first block', 'Most of a Roux solve is worked out, and this is where it begins.', 'Practise it', 'roux', 'practice:fb'],
      ['The second block', 'It must leave the first one alone, so it needs practice of its own.', 'Practise it', 'roux', 'practice:sb'],
      ['Corners in two looks', 'Four algs, and they solve every set of top corners.', 'Open the lesson', 'roux', 'lesson:cmll']] },
    { goal: 'You plan the first square before you start and stop less in the last six edges.', work: [
      ['Square, then pair', 'A square is short enough to plan all of it in the inspection.', 'Open the lesson', 'roux', 'lesson:square'],
      ['Turning the edges', 'The first part of the last six decides how the rest goes.', 'Practise it', 'roux', 'practice:eo'],
      ['The corners in one alg', 'Each case you add saves a second look.', 'Open your plan', 'roux', 'plan']] },
    { goal: 'You know the corners in one alg and choose your first block well.', work: [
      ['All of CMLL', 'The top corners then take one look in every solve.', 'Open the cases', 'sets', 'pack:cmll'],
      ['Choosing the first block', 'It is where the most moves can be saved.', 'Open the lesson', 'roux', 'lesson:choose'],
      ['Every shape of bad edges', 'A shape you know costs no thought.', 'Open the cases', 'sets', 'pack:eo4a']] },
    { goal: 'You plan the whole first block and see the next step while you turn.', work: [
      ['Inspection', 'What you plan before the clock runs costs no time.', 'Open the lesson', 'roux', 'lesson:inspect'],
      ['Common wastes', 'At this level the gain is in what you leave out.', 'Open the lesson', 'roux', 'lesson:wastes'],
      ['Shorter last six edges', 'Compare your way with the shortest one the app knows.', 'Look one up', 'roux', 'lookup']], later: 'Lessons that join the steps of the last six edges are not in the app yet.' }] },
  fourbld: { name: '4x4 blindfolded', names: ['Tracing', 'Centres', 'First solve', 'Repeating it', 'Most solves work'], limits: [], timer: null, note: NO_TIMES, levels: [
    { goal: 'You trace a scramble of the 4x4 without a mistake. Tracing means writing down, as letters, where each piece has to go.', work: [
      ['The lessons, in order', 'They start with what you need from the 3x3.', 'Open the lessons', 'fourbld', 'lesson:start'],
      ['Tracing one kind of piece', 'One wrong letter spoils the whole solve.', 'Practise tracing', 'fourbld', 'practice:trace']] },
    { goal: 'You solve the centres blindfolded.', work: [
      ['Letters for centres', 'Four places hold the same colour, so there is a choice to make.', 'Open the lesson', 'fourbld', 'lesson:centre-letters'],
      ['Your first centre commutator', 'A commutator is four short parts: in, turn, out, turn back.', 'Open the lesson', 'fourbld', 'lesson:commutator'],
      ['One kind of piece blind', 'Centres alone are a short attempt that you can repeat often.', 'Practise it', 'fourbld', 'practice:solve']] },
    { goal: 'You have solved a whole 4x4 blindfolded.', work: [
      ['Wings, one at a time', 'You can solve them before you know any wing commutator.', 'Open the lesson', 'fourbld', 'lesson:r2'],
      ['Parity', 'An odd number of letters needs one more alg.', 'Open the lesson', 'fourbld', 'lesson:parity'],
      ['The whole solve', 'Memorising and solving, timed apart.', 'Try it', 'fourbld', 'practice:full']] },
    { goal: 'Two of your last five full solves work.', work: [
      ['Remembering for longer', 'A memo that fades is a common way for a solve to fail.', 'Practise it', 'fourbld', 'practice:recall'],
      ['Choosing the hold', 'It can save letters before you begin.', 'Practise it', 'fourbld', 'practice:hold'],
      ['Your cases', 'Cases you know by heart leave your head free for the memo.', 'Open your plan', 'fourbld', 'plan']] },
    { goal: 'Most of your full solves work: three of five or more.', work: [
      ['Wing commutators', 'Two wing letters in one go, so there is less to do blind.', 'Open the lesson', 'fourbld', 'lesson:wing-commutators'],
      ['Other algs for the same case', 'Keep the one your hands do without a mistake.', 'Open the library', 'fourbld', 'library']] }] },
  fivebld: { name: '5x5 blindfolded', names: ['Tracing', 'Centres', 'First solve', 'Repeating it', 'Most solves work'], limits: [], timer: null, note: NO_TIMES, levels: [
    { goal: 'You trace a scramble of the 5x5 without a mistake. Tracing means writing down, as letters, where each piece has to go.', work: [
      ['From the 4x4 to the 5x5', 'Most of it you know from the 4x4.', 'Open the lesson', 'fivebld', 'lesson:from-four'],
      ['Tracing one kind of piece', 'One wrong letter spoils the whole solve.', 'Practise tracing', 'fivebld', 'practice:trace']] },
    { goal: 'You solve the centres blindfolded, both kinds.', work: [
      ['T-centres', 'They are the second kind of centre, the ones beside the middle of each side.', 'Open the lesson', 'fivebld', 'lesson:t-letters'],
      ['T-centre commutators', 'A commutator is four short parts: in, turn, out, turn back.', 'Open the lesson', 'fivebld', 'lesson:t-commutators'],
      ['One kind of piece blind', 'One kind alone is a short attempt that you can repeat often.', 'Practise it', 'fivebld', 'practice:solve']] },
    { goal: 'You have solved a whole 5x5 blindfolded.', work: [
      ['Middle edges', 'Your 3x3 pairs work, with some care.', 'Open the lesson', 'fivebld', 'lesson:midges'],
      ['Parity', 'On the 5x5 some kinds of piece are odd together.', 'Open the lesson', 'fivebld', 'lesson:parity'],
      ['The whole solve', 'Memorising and solving, timed apart.', 'Try it', 'fivebld', 'practice:full']] },
    { goal: 'Two of your last five full solves work.', work: [
      ['A place for every letter', 'A long memo needs an order you can walk through again.', 'Open the lesson', 'fivebld', 'lesson:memo'],
      ['Remembering for longer', 'A memo that fades is a common way for a solve to fail.', 'Practise it', 'fivebld', 'practice:recall']] },
    { goal: 'Most of your full solves work: three of five or more.', work: [
      ['Your cases', 'Cases you know by heart leave your head free for the memo.', 'Open your plan', 'fivebld', 'plan'],
      ['Other algs for the same case', 'Keep the one your hands do without a mistake.', 'Open the library', 'fivebld', 'library']] }] },
  fmc: { name: 'Fewest moves', unit: 'moves', ask: 'Your usual number of moves', limits: [42, 35, 24], timer: null, levels: [
    { goal: 'You hand in a solution that works.', work: [['Your first solution', 'Learn the rules, then write down an ordinary solve.', 'Open the lessons', 'fmc', 'lesson:rules']] },
    { goal: 'You begin with blocks instead of a cross.', work: [
      ['Building blocks', 'A cross and four pairs costs many moves. Blocks do the same in fewer.', 'Open the lesson', 'fmc', 'lesson:blocks'],
      ['Attempts without the clock', 'Time to look for a second way is what teaches you most.', 'Open Attempts', 'fmc', 'attempts'],
      ['Finding short blocks', 'Ten scrambles on which you only look for a block show you more than one whole attempt.', 'Practise blocks', 'fmc', 'practice:block']] },
    { goal: 'You stop before the end and put the rest in earlier.', work: [
      ['Stop before the end', 'An alg for the last layer is long. A few pieces left over cost less.', 'Open the lesson', 'fmc', 'lesson:skeleton'],
      ['Insertions', 'A commutator in the right place loses most of its moves.', 'Open the lesson', 'fmc', 'lesson:insertions'],
      ['The commutators themselves', 'You insert better when you know the short ones in every place.', 'Open the study plan', 'fmc', 'plan']] },
    { goal: 'You work from both directions of the scramble.', work: [
      ['The other direction', 'When you are stuck, the inverse gives you a fresh start with the same moves.', 'Open the lesson', 'fmc', 'lesson:inverse'],
      ['Turning all edges the right way', 'It is the door to the shortest method there is.', 'Open the lesson', 'fmc', 'lesson:eo'],
      ['Seeing bad edges at once', 'Every step after it depends on this count.', 'Practise bad edges', 'fmc', 'practice:count']] },
    { goal: 'You reach Domino Reduction and choose between several ways.', work: [
      ['From EO to the end', 'With only half turns on four sides, short endings are easy to find.', 'Open the lesson', 'fmc', 'lesson:dr'],
      ['Domino triggers', 'The shorter the ending you recognise, the sooner you can stop looking.', 'Open the library', 'fmc', 'library'],
      ['Planning your hour', 'You know enough ways now. What decides is which ones you try.', 'Open the lesson', 'fmc', 'lesson:hour']] }] },
};
dressed('mega', LADDER.mega);
/** Which level an average belongs to. Nothing typed: none. */
export function levelFor(event, value) {
  const v = +value; if (!value || !(v > 0) || !LADDER[event].limits.length) return -1;
  return 1 + LADDER[event].limits.filter(x => v < x).length;
}
const LONG = ['bld', 'four', 'five', 'six', 'seven'];
const say = (event, x) => LONG.includes(event) && x >= 60 ? `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}` : `${x}`;
/** The range of a level in words. */
export function rangeOf(event, i) {
  if (!LADDER[event].limits.length) return '';
  const l = LADDER[event].limits, u = LADDER[event].unit, long = LONG.includes(event), t = x => say(event, x) + (long && x >= 60 ? '' : ` ${u}`);
  return i === 0 ? 'Not solved alone yet' : i === 1 ? `${u === 'moves' ? 'More than' : 'Slower than'} ${t(l[0])}` : i === 4 ? `Under ${t(l[2])}` : `${long && l[i - 1] < 60 && l[i - 2] >= 60 ? t(l[i - 1]) : say(event, l[i - 1])} to ${t(l[i - 2])}`;
}
