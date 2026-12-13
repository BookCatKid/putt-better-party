// The original game renders the first ten standings rows, plus the local
// player's row when outside that set. On phones this can cover half the course.
// Keep its status/timer visible and collapse only the list, without replacing
// or reimplementing the game's own ranking and score rendering.
function BpMobileStandings({ count, children }) {
  const breakpoint = '(max-width: 680px), (max-height: 480px)';
  const [compact, setCompact] = BetterPartyReact.useState(
    () => window.matchMedia(breakpoint).matches,
  );
  const [expanded, setExpanded] = BetterPartyReact.useState(false);
  BetterPartyReact.useEffect(() => {
    const query = window.matchMedia(breakpoint);
    const update = (event) => setCompact(event.matches);
    query.addEventListener('change', update);
    setCompact(query.matches);
    return () => query.removeEventListener('change', update);
  }, []);
  // Desktop must have exactly the original DOM structure: a wrapper alters
  // the intrinsically sized HUD and silently reintroduces name ellipses.
  if (!compact) {
    return children;
  }
  const createElement = BetterPartyReact.createElement;
  return createElement(BetterPartyReact.Fragment, {}, [
    createElement(
      'button',
      {
        key: 'toggle',
        type: 'button',
        className: 'bp-standings-toggle',
        'aria-expanded': expanded,
        'aria-controls': 'bp-standings-rows',
        'aria-label': (expanded ? 'Hide' : 'Show') + ' standings for ' + count + ' players',
        onClick: () => setExpanded((open) => !open),
      },
      [
        createElement('span', { key: 'label' }, 'Standings' + (count ? ' (' + count + ')' : '')),
        createElement(
          'span',
          { key: 'action', 'aria-hidden': true },
          expanded ? 'Hide ↑' : 'Show ↓',
        ),
      ],
    ),
    createElement(
      'div',
      {
        key: 'rows',
        id: 'bp-standings-rows',
        className: 'bp-standings-content',
        'data-open': expanded,
      },
      children,
    ),
  ]);
}
