// Which entry of the menu a page belongs to, for the pages that have none of their own.
const HOME = { oll: 'cases', pll: 'cases', f2l: 'cases', sets: 'cases', known: 'cases', lookalikes: 'practice', learn: 'practice', flash: 'practice', type: 'practice', exam: 'practice', thread: 'practice', lastturn: 'practice', judging: 'timer', compweek: 'timer', round: 'timer', ownsets: 'practice' };
export const menuTab = tab => HOME[tab] || tab;
/** The parts of the 3x3 library, in the order of a solve, which share one entry of the menu: [tab, name]. */
export const LIBRARY = [['f2l', 'F2L'], ['oll', 'OLL'], ['pll', 'PLL'], ['sets', 'More sets']];
export const inLibrary = tab => LIBRARY.some(([t]) => t === tab);
