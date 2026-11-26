export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SUITS = ['♠', '♥', '♦', '♣'];
export const RANK_NAMES = ['', 'High Card', 'Pair', 'Colour', 'Sequence', 'Pure Sequence', 'Trail'];
export const WHEEL_COLORS = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#6366f1', '#84cc16'];
export type Look = { cardBack?: string; wheel: string[]; wheelCenter?: string; board?: string; sound: boolean; animation: boolean };

export function Card({ card, back, size = 'md' }: { card?: number | null; back?: string; size?: 'sm' | 'md' | 'lg' }) {
  if (card === undefined || card === null) return <span className={`pcard ${size} back`} style={back ? { backgroundImage: `url("${encodeURI(back)}")` } : undefined} aria-label="Face-down card" />;
  const r = RANKS[card % 13], s = Math.floor(card / 13) % 4;
  return (
    <span key={card} className={`pcard ${size} ${s === 1 || s === 2 ? 'red' : ''}`} aria-label={`${r} ${['spades', 'hearts', 'diamonds', 'clubs'][s]}`}>
      <b>{r}</b><i>{SUITS[s]}</i>
    </span>
  );
}

export function Wheel({ segments, rotation, look, spinning }: { segments: string[]; rotation: number; look: Look; spinning: boolean }) {
  const n = segments.length, a = (Math.PI * 2) / n;
  const pt = (i: number, r: number) => [100 + r * Math.sin(i * a), 100 - r * Math.cos(i * a)];
  return (
    <div className="wheel-wrap">
      <div className="pointer" />
      <svg viewBox="0 0 200 200" className="wheel" style={{ transform: `rotate(${rotation}deg)`, transition: spinning && look.animation ? 'transform 3.6s cubic-bezier(.12,.7,.1,1)' : 'none' }} role="img" aria-label="Spin wheel">
        <circle cx="100" cy="100" r="99" fill="#fbbf24" />
        {segments.map((s, i) => {
          const [x1, y1] = pt(i - 0.5, 93), [x2, y2] = pt(i + 0.5, 93), [tx, ty] = pt(i, n > 16 ? 80 : 70);
          return <g key={i}><path d={`M100 100 L${x1} ${y1} A93 93 0 0 1 ${x2} ${y2} Z`} fill={look.wheel[i % look.wheel.length]} stroke="#fff" strokeWidth=".7" />
            <text x={tx} y={ty} fill="#fff" fontSize={n > 16 ? 8 : 15} fontWeight="700" textAnchor="middle" dominantBaseline="central" transform={`rotate(${(i * 360) / n} ${tx} ${ty})`}>{s.slice(0, 6)}</text></g>;
        })}
        {Array.from({ length: 24 }, (_, i) => <circle key={i} cx={100 + 96 * Math.sin((i * Math.PI) / 12)} cy={100 - 96 * Math.cos((i * Math.PI) / 12)} r="1.7" fill="#fff" />)}
        <circle cx="100" cy="100" r="20" fill="#0b1020" stroke="#fbbf24" strokeWidth="3" />
        {look.wheelCenter && <image href={look.wheelCenter} x="84" y="84" width="32" height="32" preserveAspectRatio="xMidYMid meet" />}
      </svg>
    </div>
  );
}
/** Next rotation (degrees) that brings segment `index` under the top pointer, after several turns. */
export const rotationFor = (current: number, index: number, n: number, turns = 5) => {
  const target = (360 - (index * 360) / n) % 360;
  return current - (current % 360) + 360 * turns + target;
};
