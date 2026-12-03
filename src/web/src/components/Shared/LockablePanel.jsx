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
 *
 * Props:
 * - `showPin` (default true): set false to hide the built-in pin button so a
 *   single external control can drive several panels at once.
 * - `pinned` / `onToggle`: optional overrides so an external control can own the
 *   pin state instead of the per-id context state.
 */
const LockablePanel = ({
  children,
  className = '',
  id,
  showPin = true,
  pinned: pinnedProp,
  onToggle,
}) => {
  const { t, languageFor, directionFor } = useInterfaceLanguage();
  const { pinned: contextPinned, toggle } = usePinnedPanel(id);
  const { register } = usePinnedPanels();
  const ref = useRef(null);

  const pinned = pinnedProp ?? contextPinned;
  const handleToggle = onToggle ?? toggle;

  useEffect(() => {
    if (!ref.current) return undefined;
    return register(id, ref.current);
  }, [id, register]);

  const labelSource = pinned ? 'Unlock panel' : 'Lock panel';
  const tooltipSource = pinned
    ? 'Unpin this panel so it returns to its place in the page.'
    : 'Pin this panel to the top bar; the rest of the page flows below it.';

  return (
    <div
      className={`lockable-panel${pinned ? ' is-pinned' : ''}${className ? ` ${className}` : ''}`}
      data-lockable-panel={id}
      ref={ref}
    >
      {showPin && (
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
      )}
      {children}
    </div>
  );
};

export default LockablePanel;