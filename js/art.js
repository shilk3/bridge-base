// Artwork shared by the game and the handbook.
// Department buildings, drawn around 0,0 inside a deck of radius 36.
export const ART = [
  '<path d="M-20 6Q-20 -8 0 -8Q20 -8 20 6Z" fill="#0b3038"/><path d="M8 -7Q19 -6 20 5L8 4Z" fill="#9fe3ef"/><path d="M-20 0L-31 -5L-31 3Z" fill="#0b3038"/><path d="M-26 -14H26M0 -14V-8M-14 12H16" stroke="#0b3038" stroke-width="4"/>',
  '<path d="M-10 20L0 -2L10 20Z" fill="#0b3038"/><path d="M-22 -14A24 24 0 0 0 14 12Z" fill="#fdfdf9" stroke="#0b3038" stroke-width="4"/><path d="M-4 -1L10 -16" stroke="#0b3038" stroke-width="4"/><circle cx="11" cy="-17" r="4" fill="#f0602b"/>',
  '<path d="M-7 -20H7V-6L20 17Q21 21 17 21H-17Q-21 21 -20 17L-7 -6Z" fill="#fdfdf9" stroke="#0b3038" stroke-width="4"/><path d="M-13 7H13L18 19H-18Z" fill="#7c3fb5"/><circle cx="3" cy="1" r="3" fill="#7c3fb5"/>',
  '<path d="M-22 2H0V20H-22Z" fill="#d5461a"/><path d="M2 2H23V20H2Z" fill="#17827f"/><path d="M-11 -18H12V0H-11Z" fill="#0b3038"/><path d="M-15 5V17M-8 5V17M9 5V17M16 5V17M-4 -15V-3M4 -15V-3" stroke="#fff" stroke-width="2" opacity=".6"/>',
  '<path d="M-20 -6L0 -20L20 -6V20H-20Z" fill="#d3e2df" stroke="#0b3038" stroke-width="3"/><path d="M0 -8V14M-11 3H11" stroke="#c2183f" stroke-width="8"/>',
];
export const icon = d => `<svg class="bd${d}" viewBox="-34 -34 68 68" aria-hidden="true">${ART[d]}</svg>`;
export const oct = r => { const k = r * 0.42; return `M${-k} ${-r}H${k}L${r} ${-k}V${k}L${k} ${r}H${-k}L${-r} ${k}V${-k}Z`; };
