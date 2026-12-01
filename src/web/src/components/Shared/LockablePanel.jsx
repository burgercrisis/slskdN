// <copyright file="LockablePanel.jsx" company="slskdN Team">
//     Copyright (c) slskdN Team. All rights reserved.
// </copyright>

import { useInterfaceLanguage } from '../../lib/interfaceLocale';
import { usePinnedPanel, usePinnedPanels } from '../../lib/pinnedPanels';
import React, { useEffect, useRef } from 'react';
import { Icon, Popup } from 'semantic-ui-react';

import './LockablePanel.css';

/**
 * Wraps a panel with a pin toggle. When pinned, the panel becomes sticky at the
 * top of the scroll container (below the nav), stacking below any other pinned
 * panels. Pin state is persisted per browser.
 */
const LockablePanel = ({ children, className = '', id }) => {
  const { t, languageFor, directionFor } = useInterfaceLanguage();
  const { pinned, toggle } = usePinnedPanel(id);
  const { register } = usePinnedPanels();
  const ref = useRef(null);

  useEffect(() => {
    if (!ref.current) return undefined;
    return register(id, ref.current);
  }, [id, register]);

  const labelSource = pinned ? 'Unlock panel' : 'Lock panel';
  const tooltipSource = pinned
    ? 'Unpin this panel so it scrolls with the page.'
    : 'Pin this panel to the top so it stays visible while scrolling.';

  // Capture the panel's current offset from the top of the scroll container
  // before pinning, so it does not jump when it becomes sticky.
  const handleToggle = () => {
    if (!pinned && ref.current) {
      const container = ref.current.closest('.app-content');
      if (container) {
        const top =
          ref.current.getBoundingClientRect().top -
          container.getBoundingClientRect().top;
        ref.current.style.setProperty('--pin-natural-top', `${Math.round(top)}px`);
      }
    }
    toggle();
  };

  return (
    <div
      className={`lockable-panel${pinned ? ' is-pinned' : ''}${className ? ` ${className}` : ''}`}
      data-lockable-panel={id}
      ref={ref}
    >
      <Popup
        content={t(tooltipSource)}
        position="top center"
        trigger={(
          <button
            aria-label={t(labelSource)}
            aria-pressed={pinned}
            className="lockable-panel__pin"
            dir={directionFor(labelSource)}
            lang={languageFor(labelSource)}
            onClick={handleToggle}
            title={t(labelSource)}
            type="button"
          >
            <Icon name={pinned ? 'lock' : 'lock open'} />
          </button>
        )}
      />
      {children}
    </div>
  );
};

export default LockablePanel;