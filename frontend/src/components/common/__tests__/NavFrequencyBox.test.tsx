import React from 'react';
import { act, render } from '@testing-library/react';
import { NavFrequencyBox } from '../NavFrequencyBox';
import { cdi, navRadios } from '../../../avionics/cockpit';
import { createNavRadios } from '../../../avionics/navRadios';
import { createStore } from '../../../avionics/core/store';

// Stand-ins for the cockpit's stores, so the box renders without the rest of the avionics.
jest.mock('../../../avionics/cockpit', () => {
  const { createNavRadios: createRadios } = jest.requireActual('../../../avionics/navRadios');
  const { createStore: create } = jest.requireActual('../../../avionics/core/store');
  return {
    navRadios: createRadios(),
    navReceiver: { store: create({ received: [null, { ident: 'IVL' }] }) },
    cdi: { store: create({ source: 'GPS' }) },
  };
});
jest.mock('../styles/NavFrequencyBox.css', () => ({}));

const cdiStore = cdi.store as unknown as ReturnType<typeof createStore<{ source: string }>>;
const radios = navRadios as unknown as ReturnType<typeof createNavRadios>;

describe('NavFrequencyBox', () => {
  beforeEach(() => {
    act(() => {
      cdiStore.set({ source: 'GPS' });
      radios.selectForTuning(0);
    });
  });

  it('shows the active and standby frequencies of NAV1 and NAV2 and the station identifier', () => {
    const { container } = render(<NavFrequencyBox />);
    const rows = container.querySelectorAll('.nav-freq-row');
    expect(rows).toHaveLength(2);
    expect(rows[0].querySelector('.nav-freq-active')?.textContent).toBe('110.50');
    expect(rows[0].querySelector('.nav-freq-standby')?.textContent).toBe('108.00');
    expect(rows[1].querySelector('.nav-freq-active')?.textContent).toBe('113.70');
    expect(rows[1].querySelector('.nav-freq-ident')?.textContent).toBe('IVL');
  });

  it('puts the cyan tuning box around the standby field of the radio being tuned', () => {
    const { container } = render(<NavFrequencyBox />);
    const tuning = () =>
      Array.from(container.querySelectorAll('.nav-freq-row')).map((row) =>
        row.querySelector('.nav-freq-standby')?.classList.contains('tuning')
      );
    expect(tuning()).toEqual([true, false]);
    act(() => radios.selectForTuning(1));
    expect(tuning()).toEqual([false, true]);
  });

  it('shows the active frequency of the radio the CDI uses in green, and none with GPS', () => {
    const { container } = render(<NavFrequencyBox />);
    const selected = () =>
      Array.from(container.querySelectorAll('.nav-freq-row')).map((row) =>
        row.querySelector('.nav-freq-active')?.classList.contains('selected')
      );
    expect(selected()).toEqual([false, false]);
    act(() => cdiStore.set({ source: 'NAV2' }));
    expect(selected()).toEqual([false, true]);
  });
});
