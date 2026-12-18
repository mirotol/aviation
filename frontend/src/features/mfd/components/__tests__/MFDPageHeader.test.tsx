import React from 'react';
import { render } from '@testing-library/react';
import { MFDPageHeader } from '../MFDPageHeader';

jest.mock('../../../../avionics/cockpit', () => {
  const { createStore } = jest.requireActual('../../../../avionics/core/store');
  return { mfd: { store: createStore({ modal: null, group: 'MAP' }) } };
});
jest.mock('../../../../avionics/telemetry', () => ({ useFlightData: () => null }));
jest.mock('../../../../avionics/hooks', () => ({ useActiveLeg: () => null }));
jest.mock('../../../../components/common/NavFrequencyBox', () => ({
  NavFrequencyBox: () => <div data-testid="nav-box" />,
}));
jest.mock('../../../../components/common/ComFrequencyBox', () => ({
  ComFrequencyBox: () => <div data-testid="com-box" />,
}));
jest.mock('../../styles/MFDPageHeader.css', () => ({}));

describe('MFDPageHeader', () => {
  it('shows the NAV Frequency Box on the left and the COM Frequency Box on the right', () => {
    const { container } = render(<MFDPageHeader title="Navigation Map" />);
    const left = container.querySelector('.header-section.left');
    const right = container.querySelector('.header-section.right');
    expect(left?.querySelector('[data-testid="nav-box"]')).not.toBeNull();
    expect(right?.querySelector('[data-testid="com-box"]')).not.toBeNull();
    expect(container.textContent).not.toContain('NAV INFO');
  });
});
