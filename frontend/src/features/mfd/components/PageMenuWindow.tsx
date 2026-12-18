import React from 'react';
import { useStore } from '../../../avionics/core/store';
import { Confirm, PageMenu } from '../../../avionics/mfd/pageMenu';
import '../styles/PageMenu.css';

/**
 * An MFD page's Page Menu and its OK/CANCEL confirmation window, drawn over the page. The
 * behaviour is in avionics/mfd/pageMenu.
 */
export const PageMenuWindow: React.FC<{ menu: PageMenu; confirm: Confirm }> = ({
  menu,
  confirm,
}) => {
  const { index } = useStore(menu.store, (s) => s);
  const question = useStore(confirm.store, (s) => s);
  return (
    <>
      {index !== null && (
        <div className="page-menu">
          <div className="page-menu-title">Page Menu</div>
          {menu.options().map((option, i) => (
            <div
              key={option.label}
              className={[
                'page-menu-option',
                option.enabled ? '' : 'disabled',
                i === index ? 'focused' : '',
              ].join(' ')}
            >
              {option.label}
            </div>
          ))}
        </div>
      )}
      {question.message !== null && (
        <div className="confirm-window">
          <div className="confirm-message">{question.message}</div>
          <div className="confirm-buttons">
            <span className={question.ok ? 'focused' : ''}>{question.labels.ok}</span>
            <span className="confirm-or">or</span>
            <span className={question.ok ? '' : 'focused'}>{question.labels.cancel}</span>
          </div>
        </div>
      )}
    </>
  );
};
