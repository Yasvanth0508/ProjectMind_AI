import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Pause, Play } from 'lucide-react';
import { animate, motion, useReducedMotion } from 'motion/react';

// Keep mascot playback independent from page transitions and viewport size.
const PetPaused = createContext(false);
export const usePetPaused = () => useContext(PetPaused);
const pauseKey = 'projectmind.mascotPaused';

export function MascotPlayback({ children }: { children: ReactNode }) {
  const [paused, setPaused] = useState(() => localStorage.getItem(pauseKey) === 'true');
  const label = paused ? 'Play mascot animations' : 'Pause mascot animations';
  return <PetPaused.Provider value={paused}>
    <div className={paused ? 'pet-paused' : 'pet-playing'} style={{display:'contents'}}>
      {children}
      <button className="pm-playback" aria-label={label} title={label} onClick={() => {
        localStorage.setItem(pauseKey, String(!paused));
        setPaused(!paused);
      }}>
        {paused ? <Play size={15} /> : <Pause size={15} />}
      </button>
    </div>
  </PetPaused.Provider>;
}

export const answerModes = [
  { id: 'ask', label: 'Ask', description: 'Get a direct answer in plain language, with just enough context.' },
  { id: 'summary', label: 'Summary', description: 'Start with the takeaway, then skim the key points, numbers and caveats.' },
  { id: 'study', label: 'Study', description: 'Learn step by step with a patient tutor and a question to check your understanding.' },
] as const;
export type Mode = typeof answerModes[number]['id'];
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

export type Mood = 'idle' | 'thinking' | 'happy' | 'wink' | 'surprised' | 'sad' | 'shy' | 'sleepy' | 'curious' | 'writing';

interface MascotProps {
  size?: number;
  mode?: Mode;
  mood?: Mood;
  className?: string;
  look?: { x: number; y: number };
}

const INK = '#0b0d12';

function Eye({ x, mood, look }: { x: number; mood: Mood; look?: { x: number; y: number } }) {
  const closedSmile = mood === 'happy' || (mood === 'wink' && x === 120);
  const closedRest = mood === 'shy' || mood === 'sleepy';
  if (closedSmile) {
    return <path d={`M${x - 12} 102 Q${x} 86 ${x + 12} 102`} fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" />;
  }
  if (closedRest) {
    return <path d={`M${x - 12} 97 Q${x} 108 ${x + 12} 97`} fill="none" stroke={INK} strokeWidth="5.5" strokeLinecap="round" />;
  }
  const big = mood === 'surprised' || mood === 'curious';
  const pupilShift = mood === 'thinking' ? 'translate(-2px, -5px)' : mood === 'sad' || mood === 'writing' ? 'translate(0px, 3px)' : undefined;
  return <g className="pm-eye" style={{ transformOrigin: `${x}px 98px` }}>
    <ellipse cx={x} cy="98" rx={big ? 14.5 : 13} ry={big ? 18 : 15.5} fill="#fff" />
    <g style={{ transform: pupilShift }}>
      <g className="pm-pupil" style={{
        transform: look ? `translate(${look.x}px, ${look.y}px)` : 'translate(var(--lx, 0px), var(--ly, 0px))',
        transition: 'transform .12s ease-out',
      }}>
        <circle cx={x} cy="98" r={big ? 11.5 : 10} fill={INK} />
        <circle cx={x - 3} cy="94" r="3.6" fill="#fff" />
        <circle cx={x + 4} cy="102" r="1.6" fill="#bfeaff" />
      </g>
    </g>
  </g>;
}

function Mouth({ mood }: { mood: Mood }) {
  switch (mood) {
    case 'happy':
    case 'wink':
      return <g>
        <path d="M87 121 Q100 143 113 121 Q100 127 87 121 Z" fill={INK} />
        <ellipse cx="100" cy="132" rx="6" ry="3.2" fill="#ff7d9c" />
      </g>;
    case 'surprised':
      return <ellipse cx="100" cy="131" rx="6" ry="7.5" fill={INK} />;
    case 'sad':
      return <path d="M90 134 Q100 124 110 134" fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />;
    case 'thinking':
      return <path d="M93 131 Q97 127 101 130 T109 128" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />;
    case 'shy':
      return <path d="M94 128 Q100 133 106 128" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />;
    case 'sleepy':
      return <ellipse cx="100" cy="130" rx="3.5" ry="4" fill={INK} />;
    default:
      return <path d="M91 121 Q100 131 109 121" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />;
  }
}

export function Mascot({ size = 240, mode = 'ask', mood = 'idle', className = '', look }: MascotProps) {
  const id = useId();
  const colors = usePalette(mode);
  const face = mood;
  const blush = face !== 'sad';
  const glass = `url(#${id}-glass)`;
  return <svg aria-hidden="true" width={size} height={size * .9} viewBox="-20 -20 240 216"
    className={`pm-cloud ${face} ${className}`}
    style={{filter: `drop-shadow(0 12px 14px color-mix(in srgb, ${colors[2]} 45%, transparent))`}}>
    <defs>
      <radialGradient id={`${id}-glass`} cx="40%" cy="32%" r="73%">
        <stop stopColor={colors[0]} />
        <stop offset=".44" stopColor={colors[1]} />
        <stop offset=".87" stopColor={colors[2]} />
        <stop offset="1" stopColor={colors[1]} />
      </radialGradient>
      <linearGradient id={`${id}-shine`} x2="0" y2="1">
        <stop stopColor="white" stopOpacity=".85" />
        <stop offset="1" stopColor="white" stopOpacity="0" />
      </linearGradient>
    </defs>
    <g stroke="white" strokeOpacity=".48" strokeWidth="2" fill={glass}>
      <path className="pm-sprout" d="M98 34 Q88 2 115 -6 C143 -14 129 17 107 19 L106 34Z" />
      <path d="M100 16 C149 16 178 54 185 107 C192 160 153 176 100 176 S8 160 15 107 C22 54 51 16 100 16Z" />
      <ellipse className="pm-paw" cx="22" cy="123" rx="16" ry="22" />
      <ellipse className="pm-paw" cx="178" cy="123" rx="16" ry="22" />
    </g>
    <path d="M36 90 C36 32 120 -4 159 61 C117 34 68 53 36 90Z" fill={`url(#${id}-shine)`} />
    <ellipse cx="63" cy="46" rx="15" ry="6" transform="rotate(-35 63 46)" fill="white" opacity=".85" />
    <circle cx="44" cy="65" r="4" fill="white" opacity=".75" />
    <path d="M49 152 Q100 178 151 152" fill="none" stroke="white" opacity=".28" strokeWidth="5" strokeLinecap="round" />
    <g className="pm-gaze">
    <g key={face} className="pm-face">
      {blush && <g fill="#ff8fb1" opacity=".45"><ellipse cx="60" cy="120" rx="11" ry="6.5" /><ellipse cx="140" cy="120" rx="11" ry="6.5" /></g>}
      {face === 'curious' && <path d="M68 73 Q78 65 89 72 M112 72 Q122 65 132 73" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />}
      {face === 'sad' && <g stroke={INK} strokeWidth="4" strokeLinecap="round"><path d="M68 78 L88 74" /><path d="M132 78 L112 74" /></g>}
      {face === 'thinking' && <path d="M110 74 Q121 66 132 72" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" />}
      <Eye x={80} mood={face} look={look} />
      <Eye x={120} mood={face} look={look} />
      <Mouth mood={face} />
      {face === 'thinking' && <g className="pm-thought" fill="#fff" stroke="#bcd6f5" strokeWidth="2">
        <circle cx="166" cy="38" r="5" /><circle cx="180" cy="20" r="7.5" /><circle cx="198" cy="-2" r="11" />
      </g>}
      {face === 'sleepy' && <g className="pm-zzz" fill="#5b6b86" fontWeight="800" fontFamily="Inter, sans-serif">
        <text x="160" y="40" fontSize="18">z</text><text x="176" y="20" fontSize="24">z</text>
      </g>}
    </g>
    </g>
  </svg>;
}

const IDLE_ACTIONS: Mood[] = ['wink', 'happy', 'surprised'];

/**
 * Interactive mascot: eyes follow the pointer, it can be dragged (surprised while held, happy on release),
 * reacts to clicks and keeps exploring even without input. CSS owns continuous body motion.
 * `mood` from the parent (thinking, happy after an answer, sad on errors) always takes priority over idle play.
 */
export function LiveMascot({ size = 240, mode = 'ask', mood = 'idle', draggable = true, showHint = true, className = '' }: MascotProps & { draggable?: boolean; showHint?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = usePetPaused();
  const [reaction, setReaction] = useState<Mood | null>(null);
  const [hovering, setHovering] = useState(false);
  const [held, setHeld] = useState(false);
  const reactionTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const dragged = useRef(false);

  function react(next: Mood, ms = 1100) {
    clearTimeout(reactionTimer.current);
    setReaction(next);
    reactionTimer.current = setTimeout(() => setReaction(null), ms);
  }
  useEffect(() => () => clearTimeout(reactionTimer.current), []);

  // Eyes follow the pointer; written as CSS variables so movement never re-renders React.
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

  // Small random idle actions: glance around, wink, smile.
  useEffect(() => {
    if (reduced || mood !== 'idle') return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        if (Math.random() < .5) {
          ref.current?.style.setProperty('--lx', `${(Math.random() * 10 - 5).toFixed(1)}px`);
          ref.current?.style.setProperty('--ly', `${(Math.random() * 6 - 3).toFixed(1)}px`);
        } else {
          react(IDLE_ACTIONS[Math.floor(Math.random() * IDLE_ACTIONS.length)], 900);
        }
        schedule();
      }, 4200 + Math.random() * 3500);
    };
    schedule();
    return () => clearTimeout(timer);
  }, [mood, reduced]);

  const canDrag = draggable && !reduced;
  const shown: Mood = held ? 'surprised' : (mood === 'idle' ? hovering ? 'curious' : reaction ?? mood : mood);
  return <motion.div ref={ref} className={`pm-live ${canDrag ? 'is-draggable' : ''} ${className}`}
    drag={canDrag} dragSnapToOrigin dragElastic={0.55} dragMomentum={false}
    dragTransition={{ bounceStiffness: 260, bounceDamping: 11 }}
    onHoverStart={() => setHovering(true)} onHoverEnd={() => setHovering(false)}
    whileDrag={{ scale: 1.1, rotate: -8 }} whileHover={reduced ? undefined : { scale: 1.015 }} whileTap={{ scale: .94 }}
    onDragStart={() => { dragged.current = true; setHeld(true); }}
    onDragEnd={() => { setHeld(false); react('happy', 1400); }}
    onTap={() => {
      if (dragged.current) {
        dragged.current = false;
        return;
      }
      react(Math.random() < .5 ? 'wink' : 'happy', 1000);
    }}
    title={canDrag && showHint ? 'Drag me or give me a poke' : undefined}>
    <Mascot size={size} mode={mode} mood={shown} className="floating"
      look={mood === 'idle' ? undefined : {x:0, y:0}} />
  </motion.div>;
}

/** Full-screen loading state: the mascot hops along a track; it can also be dragged while waiting. */
export function LoadingScreen({ message, children }: { message: string; children?: ReactNode }) {
  const reduced = usePetPaused();
  return <main className="pm-loading">
    <div className="pm-loading-stage" aria-hidden="true">
      <motion.div className="pm-hopper"
        animate={reduced ? undefined : { x: [-110, 0, 110, 0, -110], y: [0, -46, 0, -46, 0], rotate: [-6, 0, 6, 0, -6] }}
        transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut', times: [0, .25, .5, .75, 1] }}>
        <LiveMascot size={150} mood="thinking" />
      </motion.div>
      <motion.i className="pm-hop-shadow"
        animate={reduced ? undefined : { x: [-110, 0, 110, 0, -110], scale: [1, .6, 1, .6, 1], opacity: [.35, .18, .35, .18, .35] }}
        transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut', times: [0, .25, .5, .75, 1] }} />
    </div>
    <h1>ProjectMind AI</h1>
    <p role="status" className="pm-loading-text">{message}</p>
    <div className="pm-loading-dots" aria-hidden="true"><i /><i /><i /></div>
    {children}
  </main>;
}
