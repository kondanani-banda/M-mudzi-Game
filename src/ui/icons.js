// Inline SVG icons, so the HUD needs no image or font downloads.
const svg = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const leaf = (x, y, r, c) => `<path transform="translate(${x} ${y}) rotate(${r})" fill="${c}" d="M0 0C2-6 8-7 11-5 9 1 4 3 0 0Z"/>`;

export const ICONS = {
  calendar: svg('<rect x="3" y="5" width="18" height="16" rx="2" fill="#e8b84b"/><path d="M3 10h18" stroke="#5a3b12" stroke-width="2"/><path d="M8 3v4M16 3v4" stroke="#e8d3a0" stroke-width="2"/><path d="M7 14h3v3H7zm7 0h3v3h-3z" fill="#5a3b12"/>'),
  people: svg('<g fill="#e8c9a0"><circle cx="12" cy="7" r="3.5"/><path d="M6 20c0-9 12-9 12 0z"/><circle cx="4.5" cy="10" r="2.3"/><path d="M1 19c0-7 6-7 6-3v3z"/><circle cx="19.5" cy="10" r="2.3"/><path d="M23 19c0-7-6-7-6-3v3z"/></g>'),
  money: svg('<g fill="#e9b93f" stroke="#8a6414"><ellipse cx="9" cy="17" rx="7" ry="3"/><ellipse cx="9" cy="14" rx="7" ry="3"/><ellipse cx="9" cy="11" rx="7" ry="3"/><ellipse cx="16" cy="8" rx="6" ry="3"/></g>'),
  maize: svg(`<ellipse cx="13" cy="9" rx="4" ry="8" transform="rotate(40 13 9)" fill="#f0c53a"/><path d="M10 9l7 5M11 6l7 5M9 12l6 5" stroke="#b98a14"/>${leaf(5, 21, -75, '#6aa336')}${leaf(5, 21, -15, '#4f8a2c')}`),
  water: svg('<path d="M12 2C9 8 5 11 5 16a7 6.5 0 0 0 14 0c0-5-4-8-7-14z" fill="#4aa3e0"/><path d="M9 15c0 3 2 4 3 4" stroke="#cfeaff" stroke-width="2" fill="none"/>'),
  sprout: svg(`<path d="M12 21V10" stroke="#7bb342" stroke-width="2"/>${leaf(12, 12, -10, '#8bc34a')}${leaf(12, 14, 190, '#6aa336')}<path d="M5 21h14" stroke="#a0643c" stroke-width="3"/>`),
  bag: svg('<path d="M7 4h10l-1 3c4 3 5 8 3 14H5C3 15 4 10 8 7z" fill="#7cb45a"/><path d="M12 10v7m-3-4c2 0 3 1 3 3 0-2 1-3 3-3" stroke="#22421a" stroke-width="1.6" fill="none"/>'),
  house: svg('<path d="M3 11l9-8 9 8z" fill="#c9a15c"/><path d="M5 11h14v10H5z" fill="#b5653f"/><path d="M10 14h4v7h-4z" fill="#3a2416"/>'),
  farm: svg(`<path d="M3 20h18" stroke="#a0643c" stroke-width="4"/><path d="M12 18V9" stroke="#7bb342" stroke-width="2"/>${leaf(12, 11, -15, '#8bc34a')}${leaf(12, 13, 195, '#6aa336')}`),
  shop: svg('<path d="M3 9l2-5h14l2 5z" fill="#e3a21f"/><path d="M5 9h14v12H5z" fill="#d8cdb0"/><path d="M5 9h3v3H5zm6 0h3v3h-3zm6 0h2v3h-2z" fill="#c0392b"/><path d="M8 15h8v3H8z" fill="#6b4a2c"/>'),
  clinic: svg('<rect x="3" y="6" width="18" height="15" rx="2" fill="#eee9dc"/><path d="M9 3h6v3H9z" fill="#c9c4b4"/><path d="M10 9h4v3h3v4h-3v3h-4v-3H7v-4h3z" fill="#d03a2e"/>'),
  tobacco: svg(`<path d="M12 22V6" stroke="#6b8f2e" stroke-width="2"/>${leaf(12, 9, -35, '#7fae36')}${leaf(12, 12, 215, '#6b9a2c')}${leaf(12, 17, -10, '#8bbb40')}${leaf(12, 19, 190, '#6b9a2c')}`),
  nuts: svg('<g fill="#d9a066" stroke="#8a5a2c"><path d="M5 15c-3-4 2-8 5-5 2-4 8-2 6 3s-8 7-11 2z"/><ellipse cx="16" cy="16" rx="5" ry="4" transform="rotate(-25 16 16)"/></g>'),
  fish: svg('<path d="M3 12c4-7 12-7 16 0-4 7-12 7-16 0z" fill="#6fb1d8"/><path d="M18 12l5-5v10z" fill="#4f8fb8"/><circle cx="7" cy="11" r="1.3" fill="#10222e"/>'),
  bike: svg('<g fill="none" stroke="#e3a84a" stroke-width="1.7"><circle cx="5.5" cy="16" r="4"/><circle cx="18.5" cy="16" r="4"/><path d="M5.5 16l4-7h6l3 7M9.5 9l3 7 3-7M8 8h3M14 6h3"/></g>'),
  fisp: svg('<path d="M3 9l12-4 6 3-12 5z" fill="#8bc34a"/><path d="M3 9v6l6 4v-6zM9 13v6l12-6V8z" fill="#5d8f35"/><ellipse cx="12" cy="9" rx="3" ry="1.5" fill="#dcedc8"/>'),
  community: svg('<g><circle cx="12" cy="7" r="3.5" fill="#e3a84a"/><path d="M6 21c0-10 12-10 12 0z" fill="#e3a84a"/><circle cx="4.5" cy="9" r="2.6" fill="#5da0d0"/><path d="M0 20c0-8 7-8 7-3v3z" fill="#5da0d0"/><circle cx="19.5" cy="9" r="2.6" fill="#5da0d0"/><path d="M24 20c0-8-7-8-7-3v3z" fill="#5da0d0"/></g>'),
  irrigation: svg('<path d="M2 8q3-3 5 0t5 0 5 0 5 0M2 14q3-3 5 0t5 0 5 0 5 0M2 20q3-3 5 0t5 0 5 0 5 0" fill="none" stroke="#4aa3e0" stroke-width="2.2"/>'),
  solar: svg('<circle cx="6" cy="6" r="3.5" fill="#f0b82e"/><path d="M8 10h14l-3 9H4z" fill="#2f5f9e"/><path d="M11 10l-3 9M16 10l-3 9M6 14.5h15" stroke="#bcd4f0"/>'),
  kiln: svg('<path d="M5 21V11l3-4V3h3v4l3 4v10z" fill="#b5533a"/><path d="M14 21v-8h7v8z" fill="#9a4430"/><path d="M7 21v-4a2.5 2.5 0 0 1 5 0v4z" fill="#f08a2c"/>'),
  micro: svg('<path d="M8 4h8l-2 4c8 4 8 13-2 13S2 12 10 8z" fill="#d8b668"/><path d="M12 11v8M10 13h3a1.5 1.5 0 0 1 0 3h-2" stroke="#4d3710" stroke-width="1.5" fill="none"/>'),
  fire: svg('<path d="M12 2c1 5 7 7 7 13a7 7 0 0 1-14 0c0-3 2-5 3-7 0 2 1 3 2 3 2-2 1-6 2-9z" fill="#f0662c"/><path d="M12 13c3 3 4 8 0 8s-3-4 0-8z" fill="#ffd25a"/>'),
  rain: svg('<path d="M6 13a4 4 0 0 1 1-8 6 6 0 0 1 11 2 3 3 0 0 1-1 6z" fill="#cfd9e2"/><path d="M8 16l-2 5M13 16l-2 5M18 16l-2 5" stroke="#4aa3e0" stroke-width="2"/>'),
  health: svg('<path d="M12 21C-4 11 4 -1 12 7c8-8 16 4 0 14z" fill="#e0574a"/><path d="M5 12h4l2-3 2 6 2-3h4" stroke="#fff" fill="none" stroke-width="1.5"/>'),
  food: svg('<path d="M3 11h18c0 7-4 9-9 9s-9-2-9-9z" fill="#c9844a"/><ellipse cx="12" cy="11" rx="9" ry="3" fill="#f4ecd8"/><path d="M9 3q-2 2 0 4M14 2q-2 3 0 5" stroke="#ddd" fill="none" stroke-width="1.5"/>'),
  build: svg('<path d="M14 4l6 6-3 3-6-6z" fill="#b9bfc0"/><path d="M11 9l4 4-9 9-4-4z" fill="#a9743f"/>'),
  tech: svg('<circle cx="12" cy="12" r="6" fill="none" stroke="#e3a84a" stroke-width="4"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5M4 4l4 4M16 16l4 4M4 20l4-4M16 8l4-4" stroke="#e3a84a" stroke-width="2.5"/>'),
  star: svg('<path d="M12 2l3 7 7 .5-5.5 4.8 1.8 7.2L12 17.6l-6.3 3.9 1.8-7.2L2 9.500 9 9z" fill="#f0c53a"/>'),
  bug: svg('<ellipse cx="12" cy="13" rx="5" ry="7" fill="#8fae45"/><circle cx="12" cy="5" r="3" fill="#5d7a2e"/><path d="M7 10l-5-2M7 14H2M8 18l-4 3M17 10l5-2M17 14h5M16 18l4 3" stroke="#c8d88a" stroke-width="1.6"/>'),
  info: svg('<circle cx="12" cy="12" r="9" fill="#5da0d0"/><path d="M12 10v7M12 7v.5" stroke="#fff" stroke-width="2.6"/>'),
  chat: svg('<path d="M3 4h18v13H10l-5 4v-4H3z" fill="#e8dcc4"/><path d="M7 9h10M7 13h7" stroke="#4a3a28" stroke-width="1.6"/>'),
  gear: svg('<path d="M10 2h4l.6 3 2.6 1.5 2.9-1 2 3.5-2.3 2v3l2.3 2-2 3.500-2.900-1-2.6 1.5-.6 3h-4l-.6-3-2.6-1.5-2.9 1-2-3.500 2.300-2v-3l-2.3-2 2-3.500 2.900 1L9.400 5z" fill="#d8ccb4"/><circle cx="12" cy="12" r="3.500" fill="#3a2d20"/>'),
  pause: svg('<path d="M6 5h4v14H6zM14 5h4v14h-4z" fill="currentColor"/>'),
  play: svg('<path d="M7 4l13 8-13 8z" fill="currentColor"/>'),
  fast: svg('<path d="M2 5l10 7-10 7zM12 5l10 7-10 7z" fill="currentColor"/>'),
  faster: svg('<path d="M0 6l8 6-8 6zM8 6l8 6-8 6zM16 6l8 6-8 6z" fill="currentColor"/>'),
  hourglass: svg('<path d="M5 2h14v3l-5 7 5 7v3H5v-3l5-7-5-7z" fill="#e3c88e" stroke="#8a6a35" stroke-width="1.3"/><path d="M7 5h10l-5 6zM7 19h10l-5-6z" fill="#d99a4a"/>'),
  chart: svg('<rect x="2" y="3" width="20" height="18" rx="2" fill="#efe4cc"/><path d="M5 16l4-5 3 3 6-8" fill="none" stroke="#c96a2b" stroke-width="2"/><path d="M5 19h14" stroke="#8a7252" stroke-width="1.5"/>'),
  soundOn: svg('<path d="M3 9h4l6-5v16l-6-5H3z" fill="#e8d3a0"/><path d="M16 8a5 5 0 0 1 0 8M19 5a9 9 0 0 1 0 14" fill="none" stroke="#8fdc5a" stroke-width="2"/>'),
  soundOff: svg('<path d="M3 9h4l6-5v16l-6-5H3z" fill="#e8d3a0"/><path d="M16 9l6 6M22 9l-6 6" stroke="#ff7a66" stroke-width="2"/>'),
};

export const FLAG = `<svg class="flag" viewBox="0 0 30 20" role="img" aria-label="Flag of Malawi">
<path fill="#111" d="M0 0h30v7H0z"/><path fill="#ce1126" d="M0 7h30v6H0z"/><path fill="#339e35" d="M0 13h30v7H0z"/>
<path fill="#ce1126" d="M10 6.500a5 5 0 0 1 10 0z"/>
<path stroke="#ce1126" stroke-width=".6" d="M15 6V0M15 6l-3-5M15 6l3-5M15 6L9.500 3M15 6l5.500-3"/></svg>`;
