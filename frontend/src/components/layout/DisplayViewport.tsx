import React from 'react';
import './styles/DisplayViewport.css';
import { DisplayId } from '../../avionics/core/bezel';
import { useDisplayBrightness } from '../../avionics/hooks';

interface DisplayViewportProps {
  children: React.ReactNode;
  type: DisplayId;
}

export const DisplayViewport: React.FC<DisplayViewportProps> = ({ children, type }) => {
  const { level } = useDisplayBrightness(type);
  const dimAmount = 1 - level / 100;

  return (
    <div className="display-viewport">
      {children}
      <div className="display-dimmer" style={{ backgroundColor: `rgba(0, 0, 0, ${dimAmount})` }} />
    </div>
  );
};
