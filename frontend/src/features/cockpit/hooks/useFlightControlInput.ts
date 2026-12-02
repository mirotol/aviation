import { useEffect } from 'react';
import { flightControls } from '../../../avionics/cockpit';
import { gamepadStick } from '../../../avionics/flightControls';
import { isTypingTarget } from './useCockpitViewPreference';

/**
 * Feeds the hand-flying inputs: the arrow keys, and the left stick of the first connected
 * gamepad. The avionics core decides what they do (see avionics/flightControls.ts).
 */
export function useFlightControlInput() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(e.target)) return;
      if (flightControls.keyDown(e.key)) e.preventDefault(); // arrows would scroll the page
    };
    const onKeyUp = (e: KeyboardEvent) => {
      flightControls.keyUp(e.key);
    };
    const onBlur = () => flightControls.releaseAll();

    // The Gamepad API has no events for stick movement, so poll it once per frame.
    let frame = 0;
    const pollGamepad = () => {
      const pad = navigator.getGamepads?.().find((p) => p?.connected) ?? null;
      flightControls.setStick(pad ? gamepadStick(pad.axes) : { pitch: 0, roll: 0 });
      frame = requestAnimationFrame(pollGamepad);
    };
    frame = requestAnimationFrame(pollGamepad);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      flightControls.releaseAll();
    };
  }, []);
}
