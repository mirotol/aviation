/** The cursor highlight on a field of a WPT or NRST page. */
export const focusClass = (focused: boolean, base = '') =>
  [base, focused ? 'info-focused' : ''].filter(Boolean).join(' ');
