/**
 * The title card on the first screen: a greeting that fades in over the
 * arrival view, holds, and hands over to the movement hint. Both beats are
 * CSS animations on server-rendered markup, so the card is painted with the
 * poster, long before the engine chunk is requested.
 *
 * Both hint variants ship in the HTML; `html[data-pointer]` is set by the
 * inline <head> script before first paint (src/lib/capabilities.ts), so CSS
 * picks one with no hydration mismatch and no client JavaScript.
 */
/** Also the title and image of the home page's share card. */
export const GREETING = "Welcome to Ronan’s world";

export function Welcome() {
  return (
    <div className="welcome">
      <h1 className="welcome-title">{GREETING}</h1>
      <p className="welcome-hint" data-testid="walk-hint">
        <span className="when-keys">
          <kbd className="keycap">W</kbd>
          <kbd className="keycap">A</kbd>
          <kbd className="keycap">S</kbd>
          <kbd className="keycap">D</kbd> to move &middot; arrows to look
        </span>
        <span className="when-touch">Drag to look around, tap the floor to walk</span>
      </p>
    </div>
  );
}
