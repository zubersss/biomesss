// One mark per spell, shared by the picker and the thumb pad.
export const glyph = paths => `<svg viewBox="0 0 32 32" width="100%" height="100%" aria-hidden="true" fill="none"
  stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

export const SPELLS = [
  ['guard', 'Riposte', 'Reflect a hit within 1.5 seconds', '#91ebce',
    '<path d="M16 3 27 7v6q0 10-11 16Q5 23 5 13V7Z"/><path d="m10 18 6-9 6 9-6-3Z" fill="currentColor"/><path d="M16 15v7"/>'],
  ['door', 'Rift', 'Tap two places to link them', '#bdabff',
    '<ellipse cx="9" cy="14" rx="5.5" ry="10.5"/><ellipse cx="23" cy="18" rx="5.5" ry="10.5"/><path d="M9 16h14m-3-3 3 3-3 3"/>'],
  ['loop', 'Freefall', 'Stack two vertical portals', '#89d9ff',
    '<ellipse cx="16" cy="6.5" rx="12" ry="3.8"/><ellipse cx="16" cy="25.5" rx="12" ry="3.8"/><path d="M16 7v11m-4-4 4 4 4-4M6 13v4m20-4v4"/>'],
  ['shear', 'Sever', 'Slice through structures', '#ffd591',
    '<path d="M5 22 26 4l-8 11z" fill="currentColor"/><path d="M6 27Q17 24 28 12M4 15l2-4 4-2-4-1-2-4"/>'],
  ['sun', 'Sunfall', 'Hold to charge a molten star', '#ffac72',
    '<path d="M5 14 16 3m-5 13L24 3m-8 18L29 7M10 29l7-7"/><circle cx="10" cy="22" r="7" fill="currentColor"/><path d="m21 24 4-1 1-4 1 4 3 1-3 1-1 4-1-4Z" stroke-width="1.3"/>'],
  ['bolt', 'Skystrike', 'Hold to charge a lightning strike', '#ffe988',
    '<path d="m19 3-4 10h8L11 29l4-12H8Z" fill="currentColor"/><path d="m6 6-3 5m23-1-3 5m-1 6-4 6M8 24l-3 4"/>'],
  ['lance', 'Star Lance', 'Hold to repeat a piercing ray', '#ffd2f6',
    '<path d="m3 29 15-19 2-7 2 7 7 2-7 2-2 7-1-6Z" fill="currentColor" stroke-width="1.3"/><path d="M4 20 12 12m0 16 4-4M26 3l3 3m0-3-3 3"/>'],
  ['wave', 'Firebreak', 'Send a wave of flame', '#ff9580',
    '<path d="M7 24c-7-5 2-10 0-15 3 1 4 5 4 6 5-6 0-9 6-13-1 6 6 8 5 14 2-1 3-3 3-5 6 8 1 12-1 13"/><path d="m4 28 12-7 12 7-12-3Z" fill="currentColor"/>'],
  ['keep', 'Raise Keep', 'Summon a stone watchtower', '#bcdaca',
    '<path d="M6 4h4v4h4V4h4v4h4V4h4v8l-3 3 2 13H7l2-13-3-3ZM9 15h14"/><path d="M13 28v-5a3 3 0 0 1 6 0v5" fill="currentColor"/>']
].map(([key, name, tip, tint, paths]) => ({key, name, tip, tint, icon:glyph(paths)}));

export const spellByKey = new Map(SPELLS.map(spell => [spell.key, spell]));
