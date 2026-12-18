import React from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import { BezelKey } from '../bezelControls';
import { dispatchBezelEvent } from '../../../avionics/cockpit';

jest.mock('../../../avionics/cockpit', () => ({ dispatchBezelEvent: jest.fn() }));
jest.mock('../../../avionics/hooks', () => ({ useActiveKey: () => null }));
// Jest has no CSS transform.
jest.mock('../styles/Knob.css', () => ({}));
jest.mock('../styles/BezelButton.css', () => ({}));

const dispatched = dispatchBezelEvent as jest.Mock;

function renderKey(keyId: 'COM_SWAP' | 'NAV_SWAP') {
  const { container } = render(<BezelKey display="PFD" keyId={keyId} label="↔" />);
  return container.querySelector(`[data-control-id="PFD_${keyId}"]`) as HTMLElement;
}

describe('BezelKey press and hold', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    dispatched.mockClear();
  });
  afterEach(() => jest.useRealTimers());

  it('publishes a press for a short click', () => {
    const key = renderKey('COM_SWAP');
    fireEvent.pointerDown(key);
    act(() => jest.advanceTimersByTime(500));
    fireEvent.pointerUp(key);
    fireEvent.click(key);
    expect(dispatched.mock.calls).toEqual([[{ type: 'key', display: 'PFD', key: 'COM_SWAP' }]]);
  });

  it('publishes a hold, and no press, once the COM transfer key is held for two seconds', () => {
    const key = renderKey('COM_SWAP');
    fireEvent.pointerDown(key);
    act(() => jest.advanceTimersByTime(2000));
    fireEvent.pointerUp(key);
    fireEvent.click(key);
    expect(dispatched.mock.calls).toEqual([[{ type: 'keyHold', display: 'PFD', key: 'COM_SWAP' }]]);

    // The next click is an ordinary press again.
    fireEvent.pointerDown(key);
    fireEvent.pointerUp(key);
    fireEvent.click(key);
    expect(dispatched.mock.calls.at(-1)).toEqual([
      { type: 'key', display: 'PFD', key: 'COM_SWAP' },
    ]);
  });

  it('cancels the hold when the pointer leaves the key', () => {
    const key = renderKey('COM_SWAP');
    fireEvent.pointerDown(key);
    fireEvent.pointerLeave(key);
    act(() => jest.advanceTimersByTime(3000));
    expect(dispatched).not.toHaveBeenCalled();
  });

  it('has no hold on keys without a hold function', () => {
    const key = renderKey('NAV_SWAP');
    fireEvent.pointerDown(key);
    act(() => jest.advanceTimersByTime(3000));
    fireEvent.click(key);
    expect(dispatched.mock.calls).toEqual([[{ type: 'key', display: 'PFD', key: 'NAV_SWAP' }]]);
  });
});
