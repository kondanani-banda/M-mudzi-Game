// Unified SF Symbols–style inline SVG icons (no external icon or font downloads).
const svg = (body, cls = '') => `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const fillSvg = (body) => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  calendar: svg('<rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/><circle cx="8.5" cy="14" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="14" r="1" fill="currentColor" stroke="none"/><circle cx="15.5" cy="14" r="1" fill="currentColor" stroke="none"/>'),
  people: svg('<circle cx="9.5" cy="8" r="3.2"/><path d="M3.5 19.5c0-3.2 2.7-5.5 6-5.5s6 2.3 6 5.5"/><circle cx="16.8" cy="9.2" r="2.3"/><path d="M16.5 14.3c2.4.2 4.3 2 4.3 4.7"/>'),
  money: svg('<rect x="2.5" y="5.5" width="19" height="13" rx="2.5"/><circle cx="12" cy="12" r="2.8"/><path d="M6 12h.01M18 12h.01"/>'),
  maize: svg('<path d="M12 3c2.8 0 4.5 3.6 4.5 8.2 0 4.4-1.8 8.3-4.5 8.3s-4.5-3.9-4.5-8.3C7.5 6.6 9.2 3 12 3z" stroke="var(--ic-yellow, #ffd60a)"/><path d="M8.6 8h6.8M8 12h8M8.8 16h6.4" stroke="var(--ic-yellow, #ffd60a)" stroke-opacity="0.7"/><path d="M7.5 19.5c-1.5-2-2.2-4.6-2-7M16.5 19.5c1.5-2 2.2-4.6 2-7" stroke="var(--ic-green, #30d158)"/>'),
  water: svg('<path d="M12 2.8C8.6 7.5 5.5 10.9 5.5 14.5a6.5 6.5 0 0 0 13 0c0-3.6-3.1-7-6.5-11.7z" stroke="var(--ic-cyan, #64d2ff)"/><path d="M9.5 15.2a2.8 2.8 0 0 0 2.7 2.5" stroke="var(--ic-cyan, #64d2ff)" stroke-opacity="0.75"/>'),
  sprout: svg('<path d="M12 20.5V11" stroke="var(--ic-green, #30d158)"/><path d="M12 11c0-3.8 2.8-6.5 6.5-6.5 0 3.7-2.7 6.5-6.5 6.5z" stroke="var(--ic-green, #30d158)"/><path d="M12 13.5c0-3.1-2.4-5.5-5.5-5.5 0 3.1 2.4 5.5 5.5 5.5z" stroke="var(--ic-green, #30d158)"/><path d="M5 20.5h14" stroke-opacity="0.6"/>'),
  bag: svg('<path d="M7.5 7.5L6.5 19a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2l-1-11.5h-9z"/><path d="M9.2 7.5V6a2.8 2.8 0 0 1 5.6 0v1.5"/>'),
  house: svg('<path d="M3.5 10.5L12 3.5l8.5 7"/><path d="M5.5 9.2v9.8a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V9.2"/><path d="M9.8 20.5v-5.2a1 1 0 0 1 1-1h2.4a1 1 0 0 1 1 1v5.2"/>'),
  farm: svg('<path d="M3 19.5c3-2.5 6-2.5 9 0s6 2.5 9 0" stroke="var(--ic-brown, #a2845e)"/><path d="M12 17V9" stroke="var(--ic-green, #30d158)"/><path d="M12 9.5c0-3.2 2.4-5.5 5.5-5.5 0 3.1-2.3 5.5-5.5 5.5z" stroke="var(--ic-green, #30d158)"/><path d="M12 12c0-2.6-2-4.6-4.6-4.6 0 2.6 2 4.6 4.6 4.6z" stroke="var(--ic-green, #30d158)"/>'),
  shop: svg('<path d="M4 9.5L5.5 4h13L20 9.5"/><path d="M4 9.5a2.67 2.67 0 0 0 5.33 0 2.67 2.67 0 0 0 5.34 0 2.67 2.67 0 0 0 5.33 0"/><path d="M5.5 11.8v7.7a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-7.7"/><path d="M9.5 20.5v-5h5v5"/>'),
  clinic: svg('<rect x="3.5" y="6" width="17" height="14.5" rx="2.5"/><path d="M9 6V4.5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1V6"/><path d="M12 10v6.5M8.75 13.25h6.5" stroke="var(--ic-red, #ff453a)" stroke-width="2"/>'),
  tobacco: svg('<path d="M12 20.5V5.5" stroke="var(--ic-green, #30d158)"/><path d="M12 7.5c2.2-2.6 5.2-3.2 6.8-1.6-1 2.6-3.8 4.1-6.8 3.6z" stroke="var(--ic-green, #30d158)"/><path d="M12 12c-2.2-2.6-5.2-3.2-6.8-1.6 1 2.6 3.8 4.1 6.8 3.6z" stroke="var(--ic-green, #30d158)"/><path d="M12 16c2.2-2.4 5-3 6.5-1.5-1 2.4-3.7 3.8-6.5 3.3z" stroke="var(--ic-green, #30d158)"/>'),
  nuts: svg('<path d="M8.5 15.5a3.5 3.5 0 1 1 2.2-6.2l4-4a3.5 3.5 0 1 1 5 5l-4 4a3.5 3.5 0 0 1-7.2 1.2z" stroke="var(--ic-orange, #ff9f0a)"/>'),
  fish: svg('<path d="M3.5 12c3.2-4.8 8.8-5.8 13.5-2.3l3.5-2.7v10l-3.5-2.7C12.3 17.8 6.7 16.8 3.5 12z" stroke="var(--ic-cyan, #64d2ff)"/><circle cx="8" cy="11.2" r="0.9" fill="var(--ic-cyan, #64d2ff)" stroke="none"/>'),
  bike: svg('<circle cx="6" cy="16.5" r="3.5"/><circle cx="18" cy="16.5" r="3.5"/><path d="M6 16.5l4-7.5h5.5l2.5 7.5M10 9l2.2 7.5H6M14.5 9l1-2.5H18M8.5 9h2.8"/>'),
  fisp: svg('<path d="M12 3l8 4.2v9.6L12 21l-8-4.2V7.2L12 3z" stroke="var(--ic-green, #30d158)"/><path d="M4 7.2L12 11.5l8-4.3M12 11.5V21" stroke="var(--ic-green, #30d158)"/>'),
  community: svg('<circle cx="12" cy="7.5" r="3"/><path d="M6.5 19.5c0-3 2.5-5 5.5-5s5.5 2 5.5 5"/><circle cx="5.2" cy="10" r="2.1"/><path d="M2 19.2c0-2.1 1.5-3.7 3.5-4"/><circle cx="18.8" cy="10" r="2.1"/><path d="M22 19.2c0-2.1-1.5-3.7-3.5-4"/>'),
  irrigation: svg('<path d="M3 8c2.2-2.2 4.4-2.2 6.6 0s4.4 2.2 6.6 0S19.8 6.6 21 8" stroke="var(--ic-cyan, #64d2ff)"/><path d="M3 13c2.2-2.2 4.4-2.2 6.6 0s4.4 2.2 6.6 0 3.6-1.4 4.8 0" stroke="var(--ic-cyan, #64d2ff)"/><path d="M3 18c2.2-2.2 4.4-2.2 6.6 0s4.4 2.2 6.6 0 3.6-1.4 4.8 0" stroke="var(--ic-cyan, #64d2ff)"/>'),
  solar: svg('<circle cx="12" cy="12" r="4" stroke="var(--ic-yellow, #ffd60a)"/><path d="M12 2.5v2.2M12 19.3v2.2M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6" stroke="var(--ic-yellow, #ffd60a)"/>'),
  kiln: svg('<path d="M4 20.5h16M5.5 20.5v-8l4-3.5 3.5 3v8.5M13 20.5v-13h4.5v13"/><path d="M8.5 20.5v-3a1.5 1.5 0 0 1 3 0v3" stroke="var(--ic-orange, #ff9f0a)"/>'),
  micro: svg('<rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M3 10h18M7 14.5h4"/>'),
  fire: svg('<path d="M12 2.8c2.2 3.1 6.2 6.1 6.2 10.6a6.2 6.2 0 1 1-12.4 0c0-2.4 1.3-4.6 2.8-6.4.1 1.7 1.1 2.7 2.2 2.7.1-2.5.4-4.7 1.2-6.9z" stroke="var(--ic-orange, #ff9f0a)"/><path d="M12 20.2a2.6 2.6 0 0 0 2.6-2.6c0-1.6-1.3-2.9-2.6-4.2-1.3 1.3-2.6 2.6-2.6 4.2a2.6 2.6 0 0 0 2.6 2.6z" stroke="var(--ic-yellow, #ffd60a)"/>'),
  rain: svg('<path d="M7 15.5h9.5a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 6.5 9.2 3.2 3.2 0 0 0 7 15.5z"/><path d="M8.5 18.5l-1 2.5M12.5 18.5l-1 2.5M16.5 18.5l-1 2.5" stroke="var(--ic-cyan, #64d2ff)"/>'),
  health: svg('<path d="M12 20.2s-7.5-4.7-7.5-10.3a4.3 4.3 0 0 1 7.5-2.8 4.3 4.3 0 0 1 7.5 2.8c0 5.6-7.5 10.3-7.5 10.3z" stroke="var(--ic-red, #ff453a)"/><path d="M8 11.8h2l1.2-2.4 1.8 4.8 1.2-2.4H16" stroke="var(--ic-red, #ff453a)"/>'),
  food: svg('<path d="M4 11.5h16a8 7.5 0 0 1-16 0z"/><path d="M3 11.5h18M9 7.5c0-1.2.8-1.8.8-3M14.5 7.5c0-1.2.8-1.8.8-3" stroke-opacity="0.7"/>'),
  build: svg('<path d="M14.5 5l4.5 4.5-2.3 2.3L12.2 7.3 14.5 5z"/><path d="M12.2 7.3l4.5 4.5-9.2 9.2a1.5 1.5 0 0 1-2.1 0l-2.4-2.4a1.5 1.5 0 0 1 0-2.1l9.2-9.2z"/>'),
  tech: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'),
  star: svg('<path d="M12 3.2l2.6 5.4 5.9.8-4.3 4.2 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.2 5.9-.8L12 3.2z" stroke="var(--ic-yellow, #ffd60a)"/>'),
  bug: svg('<rect x="8" y="8" width="8" height="11" rx="4" stroke="var(--ic-orange, #ff9f0a)"/><path d="M12 8V5M9.5 5.5L8 4M14.5 5.5L16 4M8 12H4.5M16 12h3.5M8.3 15.5L5 17.5M15.7 15.5l3.3 2" stroke="var(--ic-orange, #ff9f0a)"/>'),
  info: svg('<circle cx="12" cy="12" r="9" stroke="var(--ic-cyan, #64d2ff)"/><path d="M12 11v5.2M12 7.8h.01" stroke="var(--ic-cyan, #64d2ff)"/>'),
  chat: svg('<path d="M5 4.5h14a2.5 2.5 0 0 1 2.5 2.5v8.5A2.5 2.5 0 0 1 19 18h-7l-4.5 3.5V18H5a2.5 2.5 0 0 1-2.5-2.5V7A2.5 2.5 0 0 1 5 4.5z"/><path d="M7.5 9.5h9M7.5 13h5.5"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>'),
  pause: fillSvg('<rect x="6" y="4.5" width="4.2" height="15" rx="1.4"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.4"/>'),
  play: fillSvg('<path d="M6.8 4.8a1.2 1.2 0 0 1 1.84-1.02l10.6 7.2a1.2 1.2 0 0 1 0 2.04l-10.6 7.2A1.2 1.2 0 0 1 6.8 19.2V4.8z"/>'),
  fast: fillSvg('<path d="M2.6 5.6a1 1 0 0 1 1.56-.83l7.3 5.4a1 1 0 0 1 0 1.66l-7.3 5.4A1 1 0 0 1 2.6 16.4V5.6zM12.6 5.6a1 1 0 0 1 1.56-.83l7.3 5.4a1 1 0 0 1 0 1.66l-7.3 5.4A1 1 0 0 1 12.6 16.4V5.6z"/>'),
  faster: fillSvg('<path d="M1.2 6.8a.9.9 0 0 1 1.4-.75l6.1 4.45a.9.9 0 0 1 0 1.5l-6.1 4.45a.9.9 0 0 1-1.4-.75V6.8zM9 6.8a.9.9 0 0 1 1.4-.75l6.1 4.45a.9.9 0 0 1 0 1.5l-6.1 4.45a.9.9 0 0 1-1.4-.75V6.8zM16.8 6.8a.9.9 0 0 1 1.4-.75l4.4 3.25a.9.9 0 0 1 0 1.4l-4.4 3.25a.9.9 0 0 1-1.4-.75V6.8z"/>'),
  hourglass: svg('<path d="M6.5 3h11M6.5 21h11M7.8 3c0 4.5 4.2 5.7 4.2 9s-4.2 4.5-4.2 9M16.2 3c0 4.5-4.2 5.7-4.2 9s4.2 4.5 4.2 9"/>'),
  chart: svg('<rect x="3" y="3.5" width="18" height="17" rx="3"/><path d="M7 15.5l3.5-4 3 2.5L17 9" stroke="var(--ic-green, #30d158)"/>'),
  soundOn: svg('<path d="M4 9.5h3.5l5-4v13l-5-4H4z"/><path d="M16 9a4.5 4.5 0 0 1 0 6M18.6 6.4a8 8 0 0 1 0 11.2" stroke="var(--ic-green, #30d158)"/>'),
  soundOff: svg('<path d="M4 9.5h3.5l5-4v13l-5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5" stroke="var(--ic-red, #ff453a)"/>'),
  fullscreenEnter: svg('<path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/>'),
  fullscreenExit: svg('<path d="M9 4v3.5A1.5 1.5 0 0 1 7.5 9H4M20 9h-3.5A1.5 1.5 0 0 1 15 7.5V4M15 20v-3.5a1.5 1.5 0 0 1 1.5-1.5H20M4 15h3.5A1.5 1.5 0 0 1 9 16.5V20"/>'),
  music: svg('<path d="M9 18V5l10-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'),
  sky: svg('<path d="M12 3.5v2M5.5 7.5l1.4 1.4M18.5 7.5l-1.4 1.4M3.5 14h17"/><path d="M7.5 14a4.5 4.5 0 0 1 9 0" stroke="var(--ic-yellow, #ffd60a)"/>'),
  news: svg('<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M7 9h6M7 12.5h10M7 16h7M15.5 8.5h1.5"/>'),
  heart: svg('<path d="M12 20s-7-4.5-7-9.8a4 4 0 0 1 7-2.6 4 4 0 0 1 7 2.6c0 5.3-7 9.8-7 9.8z" stroke="var(--ic-red, #ff453a)"/>'),
  gift: svg('<rect x="3.5" y="9" width="17" height="11" rx="1.5"/><path d="M3 9h18M12 9v11" stroke="var(--ic-orange, #ff9f0a)"/><path d="M12 9c-1.5-3-5-3-5-1s3.5 2 5 1zM12 9c1.5-3 5-3 5-1s-3.5 2-5 1z" stroke="var(--ic-orange, #ff9f0a)"/>'),
};

export const FLAG = `<svg class="flag" viewBox="0 0 30 20" role="img" aria-label="Flag of Malawi">
<path fill="#111" d="M0 0h30v7H0z"/><path fill="#ce1126" d="M0 7h30v6H0z"/><path fill="#339e35" d="M0 13h30v7H0z"/>
<path fill="#ce1126" d="M10 6.500a5 5 0 0 1 10 0z"/>
<path stroke="#ce1126" stroke-width=".6" d="M15 6V0M15 6l-3-5M15 6l3-5M15 6L9.500 3M15 6l5.500-3"/></svg>`;
