import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { animate, motion, useReducedMotion } from 'motion/react';

export type Mode = 'ask' | 'summary' | 'study';
export const out = (k: number) => 1 - (1 - k) ** 3;
export const ease = (k: number) => k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
export const back = (k: number) => 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const toHsl = ([r, g, b]: number[]) => {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
};
const fromHsl = ([h, s, l]: number[]) => {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r, g, b].map(v => Math.round((v + m) * 255));
};
// Blend through hue so mode transitions stay vivid instead of turning gray.
const mix = (a: number[], b: number[], k: number) => {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const A = toHsl(a), B = toHsl(b);
  if (A[1] < .05) A[0] = B[0];
  if (B[1] < .05) B[0] = A[0];
  let dh = B[0] - A[0];
  if (dh > 180) dh -= 360;
  if (dh < -180) dh += 360;
  // Avoid sweeping through greens (80°–170°): take the other way around the wheel.
  const crossesGreen = (d: number) => {
    for (let s = 0; s <= 1; s += .05) {
      const h = (A[0] + d * s + 720) % 360;
      if (h > 80 && h < 170) return true;
    }
    return false;
  };
  if (crossesGreen(dh)) dh = dh > 0 ? dh - 360 : dh + 360;
  return fromHsl([(A[0] + dh * k + 360) % 360, lerp(A[1], B[1], k), lerp(A[2], B[2], k)]);
};
const CLOUD = [[100, 98, 60], [52, 104, 40], [148, 104, 40], [68, 62, 36], [132, 62, 36], [100, 46, 38], [62, 136, 33], [138, 136, 33], [100, 142, 42]];
const BODY = {
  ask: ['#ffffff', '#bfe6ff', '#5db7ff', '#49aeff', '#a6daff'],
  summary: ['#fffaf0', '#ffe0a8', '#ffa93d', '#ffa63a', '#ffd79a'],
  study: ['#ffffff', '#cdd0ff', '#6f7bff', '#5f6dff', '#aeb6ff'],
};

export function usePalette(mode: Mode) {
  const reduced = useReducedMotion();
  const [colors, setColors] = useState(() => BODY[mode].map(hex));
  useEffect(() => {
    const target = BODY[mode].map(hex);
    if (reduced || target.every((color, i) => String(color) === String(colors[i]))) {
      setColors(target);
      return;
    }
    const animation = animate(0, 1, {
      duration: .55, ease,
      onUpdate: value => setColors(target.map((color, i) => mix(colors[i], color, value))),
    });
    return () => animation.stop();
  }, [mode, reduced]);
  return colors.map(c => `rgb(${c.join(',')})`);
}

interface MascotProps {
  size?: number;
  mode?: Mode;
  mood?: 'idle' | 'thinking' | 'happy';
  className?: string;
  look?: { x: number; y: number };
}

export function Mascot({ size = 240, mode = 'ask', mood = 'idle', className = '', look }: MascotProps) {
  const id = useId();
  const colors = usePalette(mode);
  const happy = mood === 'happy' || mode === 'summary';
  return <svg aria-hidden="true" width={size} height={size * .9} viewBox="-20 -20 240 216"
    className={`pm-cloud ${mood} ${className}`}
    style={{filter: `drop-shadow(0 18px 30px color-mix(in srgb, ${colors[2]} 45%, transparent))`}}>
    <defs>
      <radialGradient id={`${id}-g`} gradientUnits="userSpaceOnUse" cx="82" cy="70" r="130">
        {[0, .42, 1].map((offset, i) => <stop key={i} offset={offset} stopColor={colors[i]} />)}
      </radialGradient>
      <filter id={`${id}-soft`} x="-30%" y="-30%" width="160%" height="160%">
        <feGaussianBlur stdDeviation="1.6" />
      </filter>
    </defs>
    <g fill={`url(#${id}-g)`} filter={`url(#${id}-soft)`}>
      {CLOUD.map(([x,y,r], i) => <circle key={i} cx={x} cy={y} r={r} />)}
    </g>
    <ellipse cx="74" cy="58" rx="22" ry="12" fill="#fff" opacity=".55" filter={`url(#${id}-soft)`} />
    {[80,120].map(x => <g key={x}>
      <g className="pm-eye" style={{ transformOrigin: `${x}px 98px` }} opacity={happy ? 0 : 1}>
        <ellipse cx={x} cy="98" rx="13" ry="15.5" fill="#fff" />
        <g className="pm-pupil" style={{ transform: look ? `translate(${look.x}px, ${look.y}px)` : 'translate(var(--lx, 0px), var(--ly, 0px))', transition: 'transform .12s ease-out' }}>
          <circle cx={x+1} cy="100" r="9.5" fill="#0b0d12" />
          <circle cx={x+4} cy="96" r="3" fill="#fff" />
        </g>
      </g>
      <path d={`M${x-12} 102 Q${x} 86 ${x+12} 102`} fill="none" stroke="#0b0d12" strokeWidth="6" strokeLinecap="round" opacity={happy ? 1 : 0} />
    </g>)}
    <g opacity={mode === 'study' ? 1 : 0} fill="none" stroke="#1b1f3a" strokeWidth="5">
      <circle cx="80" cy="98" r="19" /><circle cx="120" cy="98" r="19" /><path d="M99 96 Q100 92 101 96" />
    </g>
  </svg>;
}

/** Mascot whose eyes follow the pointer and that can be dragged; it springs back when released. */
export function LiveMascot({ size = 240, mode = 'ask', mood = 'idle', draggable = true, className = '' }: MascotProps & { draggable?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [held, setHeld] = useState(false);
  const [cheer, setCheer] = useState(false);
  useEffect(() => {
    if (reduced) return;
    let frame = 0;
    const move = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = ref.current?.getBoundingClientRect();
        if (!box) return;
        const dx = event.clientX - (box.left + box.width / 2);
        const dy = event.clientY - (box.top + box.height / 2);
        const distance = Math.hypot(dx, dy) || 1;
        const reach = Math.min(1, distance / 260);
        // Write CSS variables directly so pointer movement never re-renders React.
        ref.current?.style.setProperty('--lx', `${(dx / distance * 5 * reach).toFixed(2)}px`);
        ref.current?.style.setProperty('--ly', `${(dy / distance * 4 * reach).toFixed(2)}px`);
      });
    };
    window.addEventListener('pointermove', move);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
    };
  }, [reduced]);
  useEffect(() => {
    if (!cheer) return;
    const timer = setTimeout(() => setCheer(false), 1200);
    return () => clearTimeout(timer);
  }, [cheer]);
  const canDrag = draggable && !reduced;
  return <motion.div ref={ref} className={`pm-live ${canDrag ? 'is-draggable' : ''} ${className}`}
    drag={canDrag} dragSnapToOrigin dragElastic={0.55} dragMomentum={false}
    dragTransition={{ bounceStiffness: 260, bounceDamping: 11 }}
    whileDrag={{ scale: 1.1, rotate: -8 }} whileHover={canDrag ? { scale: 1.04 } : undefined}
    onDragStart={() => setHeld(true)} onDragEnd={() => { setHeld(false); setCheer(true); }}
    title={canDrag ? 'Drag me around' : undefined}>
    <Mascot size={size} mode={mode} mood={held || cheer ? 'happy' : mood} className={held ? '' : 'floating'} />
  </motion.div>;
}

/** Full-screen loading state: the mascot hops along a track; it can also be dragged while waiting. */
export function LoadingScreen({ message, children }: { message: string; children?: ReactNode }) {
  const reduced = useReducedMotion();
  return <main className="pm-loading">
    <div className="pm-loading-stage" aria-hidden="true">
      <motion.div className="pm-hopper"
        animate={reduced ? undefined : { x: [-110, 0, 110, 0, -110], y: [0, -46, 0, -46, 0], rotate: [-6, 0, 6, 0, -6] }}
        transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut', times: [0, .25, .5, .75, 1] }}>
        <LiveMascot size={150} mood="thinking" />
      </motion.div>
      <motion.i className="pm-hop-shadow"
        animate={reduced ? undefined : { x: [-110, 0, 110, 0, -110], scale: [1, .6, 1, .6, 1], opacity: [.35, .18, .35, .18, .35] }}
        transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut', times: [0, .25, .5, .75, 1] }} />
    </div>
    <h1>ProjectMind AI</h1>
    <p role="status" className="pm-loading-text">{message}</p>
    <div className="pm-loading-dots" aria-hidden="true"><i /><i /><i /></div>
    {children}
  </main>;
}
