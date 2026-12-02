# Task Plan — Phase 2 (Frontend)

Scope: lib, chip, wiring. No backend changes.

## 2.1 New lib

File: `src/web/src/lib/downloadRetryOnPeerOnline.js` (mirror `autoReplace.js`):
```js
import api from './api';

export const getRetryOnPeerOnlineStatus = async () => {
  const response = await api.get('/transfers/downloads/retry-on-peer-online');
  return response.data;
};

export const enableRetryOnPeerOnline = async () => {
  const response = await api.put('/transfers/downloads/retry-on-peer-online/enable');
  return response.data;
};

export const disableRetryOnPeerOnline = async () => {
  const response = await api.put('/transfers/downloads/retry-on-peer-online/disable');
  return response.data;
};
```

## 2.2 Chip

File: `src/web/src/components/Transfers/TransfersHeader.jsx`.

- Add prop `retryOnPeerOnlineEnabled = false` and `onRetryOnPeerOnlineChange`.
- Add a `Popup` + chip button next to the Auto-Replace chip, download direction only:
```jsx
<Popup
  content={interfaceText("Automatically re-queue a peer's failed downloads when that peer comes back online. Separate from the periodic auto-retry of failed downloads.")}
  position="bottom right"
  trigger={
    <button
      aria-pressed={retryOnPeerOnlineEnabled}
      className={`transfer-chip${retryOnPeerOnlineEnabled ? ' is-active' : ''}`}
      disabled={!server.isConnected}
      hidden={direction === 'upload'}
      onClick={() => onRetryOnPeerOnlineChange?.(!retryOnPeerOnlineEnabled)}
      type="button"
    >
      {localizedText('Retry on Login')}
    </button>
  }
  {...interfaceTextProps("Automatically re-queue a peer's failed downloads when that peer comes back online. Separate from the periodic auto-retry of failed downloads.")}
/>
```

## 2.3 Wiring

File: `src/web/src/components/Transfers/TransferManager.jsx`.

- Import `* as retryOnPeerOnlineLibrary from '../../lib/downloadRetryOnPeerOnline';`
- Add `const [retryOnPeerOnlineEnabled, setRetryOnPeerOnlineEnabled] = useState(false);`
- In the existing mount effect (near lines 449-454) also fetch
  `retryOnPeerOnlineLibrary.getRetryOnPeerOnlineStatus()` and set state.
- Add handler (mirror `handleAutoReplaceChange`):
```js
const handleRetryOnPeerOnlineChange = async (enabled) => {
  try {
    const status = enabled
      ? await retryOnPeerOnlineLibrary.enableRetryOnPeerOnline()
      : await retryOnPeerOnlineLibrary.disableRetryOnPeerOnline();
    setRetryOnPeerOnlineEnabled(status?.enabled ?? enabled);
    toast.info(enabled
      ? interfaceText('Retry on login enabled. A peer returning online will re-queue its failed downloads.')
      : interfaceText('Retry on login disabled.'));
  } catch (error) {
    console.error('Failed to toggle retry-on-login:', error);
    toast.error(interfaceText('Failed to toggle retry on login'));
  }
};
```
- Pass to header:
```jsx
<TransfersHeader
  ...
  retryOnPeerOnlineEnabled={retryOnPeerOnlineEnabled}
  onRetryOnPeerOnlineChange={handleRetryOnPeerOnlineChange}
/>
```

## Phase 2 verification

- `pnpm --dir src/web test` (existing tests pass).
- Manual: chip appears on Downloads, not Uploads; click round-trips; refresh persists.