import api from './api';

/**
 * Get the current retry-on-peer-online status.
 * @returns {Promise<object>} The retry-on-peer-online status.
 */
export const getRetryOnPeerOnlineStatus = async () => {
  const response = await api.get('/transfers/downloads/retry-on-peer-online');
  return response.data;
};

/**
 * Enable retry-on-peer-online.
 * @returns {Promise<object>} The updated status.
 */
export const enableRetryOnPeerOnline = async () => {
  const response = await api.put('/transfers/downloads/retry-on-peer-online/enable');
  return response.data;
};

/**
 * Disable retry-on-peer-online.
 * @returns {Promise<object>} The updated status.
 */
export const disableRetryOnPeerOnline = async () => {
  const response = await api.put('/transfers/downloads/retry-on-peer-online/disable');
  return response.data;
};