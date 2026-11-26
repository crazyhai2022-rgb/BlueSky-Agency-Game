// Small original line icons.
const P: Record<string, string> = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10', lobby: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  spin: 'M12 2a10 10 0 1 0 .01 0M12 2v20M2 12h20M5 5l14 14M19 5L5 19', dragon_tiger: 'M4 5h8v14H4zM14 7l6 1.5-3 12-3-.8', ludo: 'M4 4h16v16H4zM8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01',
  teen_patti: 'M7 6h10v14H7zM4.5 8L3 9l2.5 9M19.5 8L21 9l-2.5 9M12 10l2 3-2 3-2-3z', tictactoe: 'M9 3v18M15 3v18M3 9h18M3 15h18', memory: 'M4 4h7v9H4zM13 11h7v9h-7zM16 4v4M14 6h4M7.5 16v4M5.5 18h4',
  cards: 'M7 6h10v14H7zM4.5 8L3 9l2.5 9', live: 'M12 10a2 2 0 1 0 .01 0M7 7a7 7 0 0 0 0 10M17 7a7 7 0 0 1 0 10M4 4a11 11 0 0 0 0 16M20 4a11 11 0 0 1 0 16',
  history: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l4 2', profile: 'M12 3a4.5 4.5 0 1 0 .01 0M4 21c1-5 15-5 16 0', notifications: 'M6 9a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 21h4',
  support: 'M4 14v-2a8 8 0 0 1 16 0v2M4 13h3v6H4zM17 13h3v6h-3zM18 19c0 2-3 2-5 2', privacy: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z', terms: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7',
  logout: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9', menu: 'M4 6h16M4 12h16M4 18h16', search: 'M11 4a7 7 0 1 0 .01 0M16 16l5 5', app: 'M12 3v12M7 10l5 5 5-5M4 20h16', admin: 'M12 8a4 4 0 1 0 .01 0M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  sound: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12', mute: 'M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6', sun: 'M12 8a4 4 0 1 0 .01 0M12 2v3M12 19v3M2 12h3M19 12h3', moon: 'M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10z',
};
export const Icon = ({ name, size = 20 }: { name: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[name] ?? P.lobby} /></svg>
);
