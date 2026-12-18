import React from 'react';
import './styles/BezelButton.css';

interface BezelButtonProps {
  id?: string;
  label?: string | React.ReactNode;
  onClick?: () => void;
  /** Press and release, for keys with a press-and-hold function. */
  onPointerDown?: () => void;
  onPointerUp?: () => void;
  className?: string;
  variant?: 'small' | 'large' | 'softkey';
}

export const BezelButton: React.FC<BezelButtonProps> = ({
  id,
  label,
  onClick,
  onPointerDown,
  onPointerUp,
  className = '',
  variant,
}) => {
  let baseClass = 'bezel-button';
  if (variant === 'small') baseClass = 'bezel-button small';
  if (variant === 'softkey') baseClass = 'soft-key-button';

  return (
    <div
      className={`${baseClass} ${className}`}
      data-control-id={id}
      onClick={() => onClick?.()}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
    >
      <span className="button-label">{label}</span>
    </div>
  );
};
