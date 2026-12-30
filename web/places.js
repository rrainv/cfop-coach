// Which entry of the menu a page belongs to, for the pages that have none of their own.
const HOME = { oll: 'cases', pll: 'cases', f2l: 'cases', sets: 'cases', lookalikes: 'practice', learn: 'practice', flash: 'practice', type: 'practice', thread: 'practice' };
export const menuTab = tab => HOME[tab] || tab;
/** The parts of the 3x3 library, which share one entry of the menu: [tab, name]. */
export const LIBRARY = [['oll', 'OLL'], ['pll', 'PLL'], ['f2l', 'F2L'], ['sets', 'More sets']];
export const inLibrary = tab => LIBRARY.some(([t]) => t === tab);
