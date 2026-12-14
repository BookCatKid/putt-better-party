/**
 * Plain-HTTP LAN pages are not secure contexts, so crypto.randomUUID() may
 * be absent even though crypto.getRandomValues() is available. Party session
 * instance IDs and the pinned client require UUIDs. Supply the same v4 format
 * using secure randomness; never substitute Math.random().
 *
 * Loaded as a classic script before the pinned client's module graph.
 */
(() => {
  if (typeof crypto === 'undefined' || typeof crypto.randomUUID === 'function') {
    return;
  }
  if (typeof crypto.getRandomValues !== 'function') {
    return;
  }

  Object.defineProperty(crypto, 'randomUUID', {
    configurable: true,
    value: () => {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
      return [
        hex.slice(0, 8),
        hex.slice(8, 12),
        hex.slice(12, 16),
        hex.slice(16, 20),
        hex.slice(20),
      ].join('-');
    },
  });
})();
