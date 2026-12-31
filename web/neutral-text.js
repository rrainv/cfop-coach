// The course in colour neutrality: optional lessons after the cross lessons. The words are our own.
// AVERAGE: turns of the shortest cross over 20000 random scrambles (python -m pipeline.neutral); tests/test_neutral.py measures again.
export const AVERAGE = { one: 5.8, two: 5.4, six: 4.8 };
/** The side colours with this colour at the bottom: front, right, back, left. tests/test_neutral.py checks it on the simulator. */
export const RINGS = [
  ['White', 'Green', 'Orange', 'Blue', 'Red'], ['Yellow', 'Green', 'Red', 'Blue', 'Orange'], ['Green', 'White', 'Red', 'Yellow', 'Orange'],
  ['Blue', 'White', 'Orange', 'Yellow', 'Red'], ['Red', 'Green', 'White', 'Blue', 'Yellow'], ['Orange', 'Green', 'Yellow', 'Blue', 'White'],
];

export const NEUTRAL = [
  { id: 'cn-worth', title: 'Is colour neutral for you?', about: 'What you gain, what it costs, and three ways to do it.', text: [
    'Colour neutral means that you can start the cross on a colour of your choice, and pick the easiest one for each scramble. It is optional. Many fast cubers always start on white.',
    `We measured the shortest cross over 20000 random scrambles with the solver of this app. With white only it takes ${AVERAGE.one} turns on average. With the better of white and yellow it takes ${AVERAGE.two} turns. With the best of all six colours it takes ${AVERAGE.six} turns.`,
    { table: [['Way', 'Average shortest cross, in turns'], ['White only', `${AVERAGE.one}`], ['White or yellow', `${AVERAGE.two}`], ['All six colours', `${AVERAGE.six}`]] },
    'These are the best possible crosses. You will not always find them, so what you gain in your own solves is often less.',
    'It costs time. For some weeks your solves on a new colour are slower, because the colours are in places you do not expect.',
    'Wait if you still plan the cross one step at a time. Learn to plan the whole cross on white first. That helps more than a second colour.',
    ['White only: nothing new to learn. You keep all your time for other things.',
      'White and yellow: the side colours stay the same, only their order runs the other way. This is the cheapest second choice.',
      'All six colours: the most to gain and the most to learn.']],
    slips: ['Your times got worse and stay worse: go back to white for your timed solves. Keep the new colour in a session of its own.'] },
  { id: 'cn-around', title: 'The colours around each cross', about: 'For every cross colour: which colour is opposite, and the order around.', text: [
    'White is opposite yellow. Green is opposite blue. Red is opposite orange. This never changes.',
    'What changes is the order around the cross. Hold the cross colour at the bottom and read the sides from the front to the right, the back and the left.',
    { table: [['At the bottom', 'In front', 'On the right', 'At the back', 'On the left'], ...RINGS] },
    'Learn one row at a time. Know the colour in front and you also know the colour behind it. Then only the right side is left to remember.'] },
  { id: 'cn-yellow', title: 'White and yellow', about: 'The same side colours, running the other way round.', text: [
    'A yellow cross uses the same four side colours as a white cross. With green in front, orange is on the right for white, and red is on the right for yellow.',
    'So the order around is mirrored. For white it is green, orange, blue, red. For yellow it is green, red, blue, orange.',
    'Hold yellow at the bottom, as you do with white, and plan the cross the same way. Place each edge by its neighbour and use the new order.'],
    doit: [['anycolour', 'Open the any colour cross', 'Untick the other colours, and do ten yellow crosses.']],
    slips: ['No turn of the bottom matches all four edges: you used the order of white. Say the order for yellow out loud before you start.'] },
  { id: 'cn-new', title: 'One new colour at a time', about: 'A week for each colour, without ruining your times.', text: [
    'Add one colour and give it a week. Start with blue or green, then red or orange.',
    'Practise it in the trainer and not in your timed solves. In the timer, use a session of its own for whole solves on the new colour, so your usual averages stay as they are.',
    'Each day do ten crosses on the new colour without a clock. Say the order around before the first one.',
    'The first two days feel slow. Stay with the colour until you stop thinking about the order, then take the next.',
    'The pairs change too. Practise whole solves on the new colour, not only the cross.'],
    doit: [['anycolour', 'Open the any colour cross', 'Choose one new colour in the Cross list.'], ['timer', 'Open the timer', 'Make a new session for whole solves on the new colour.']],
    slips: ['You mix up the sides of two colours: you took on too much at once. Stay with one colour for another week.'] },
  { id: 'cn-choose', title: 'Choosing in inspection', about: 'Look at two colours and take the easier cross.', text: [
    'In inspection, look at your first colour and count the edges that are already done or nearly done. Then look at the second colour and count again.',
    'An edge is nearly done when one turn brings it home. Two edges that already sit next to each other in the right order are a good sign.',
    'Choose the colour with more done. If you see no clear difference within a few seconds, take the one you know best.',
    'Do not look at all six colours at once while you are learning. Start with two.'],
    doit: [['anycolour', 'Open the any colour cross', 'Take the best of your colours, choose yourself, then look at the answer.']],
    slips: ['You use all your inspection on choosing and have no time to plan: choose between two colours only, and stop counting after a few seconds.'] },
];
export const NEUTRAL_IDS = NEUTRAL.map(l => l.id);
