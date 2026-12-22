import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, FileText } from 'lucide-react';
import { LiveMascot, Mascot, type Mode, type Mood, back, ease, out, usePalette } from './Mascot';
import { MarkdownRenderer } from './MarkdownRenderer';
import type { LibraryItem } from '../api/uploadApi';
import type { Project, Source } from '../types';

export const LibraryContext = createContext<{
  rows?: LibraryItem[];
  publish: (projectId: string, items: LibraryItem[]) => void;
}>({publish: () => {}});

export function useAppearance() {
  const [mode, setMode] = useState<Mode>(() => {
    const value = localStorage.getItem('projectmind.appearance');
    return value === 'summary' || value === 'study' ? value : 'ask';
  });
  useEffect(() => { localStorage.setItem('projectmind.appearance', mode); }, [mode]);
  return { mode, setMode };
}

const stars = Array.from({ length: 18 }, (_, i) => {
  const x = Math.sin(i * 91.7) * 10000;
  const y = Math.sin(i * 47.3) * 10000;
  return { left: `${(x - Math.floor(x)) * 100}%`, top: (y - Math.floor(y)) * 380 + 50,
    animationDelay: `${-i * 1.7 / 1.3}s`, transform: `scale(${.6 + i % 3 * .35})` };
});

function Stars() {
  return <div className="pm-stars" aria-hidden="true">
    {stars.map((star,i) => <i key={i} className="star" style={star} />)}
  </div>;
}

// Only choose destinations between flights. Browser transforms do the frame work,
// so a roaming pet never causes a re-render of the chat or its message list.
function usePetFlight(chat: boolean, mood: Mood) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  useLayoutEffect(() => {
    const pet = ref.current!;
    const main = pet.closest('main')!;
    const scroll = main.querySelector<HTMLElement>('.pm-scroll')!;
    let flight: Animation | undefined;
    let side = Math.random() < .5 ? -1 : 1;
    let leg = 0;
    const stop = () => {
      if (!flight) return;
      pet.style.transform = getComputedStyle(pet).transform;
      flight.onfinish = null;
      flight.cancel();
    };
    const navigate = () => {
      stop();
      const width = main.clientWidth;
      const desk = main.querySelector<HTMLElement>('#dash');
      const ceiling = 60;
      const floor = chat ? scroll.offsetTop + 19 : Math.max(120, (desk?.offsetTop ?? 196) - scroll.scrollTop);
      const radius = Math.min(chat ? 44 : 119, (floor - ceiling) * .47, width * .24);
      const center = (ceiling + floor) / 2;
      const extent = Math.max(0, width / 2 - radius - 18);
      const point = (x: number, y: number, r = radius) =>
        `translate3d(${x}px,${y}px,0) scale(${r / 124})`;
      const home = point(0, center);
      const previous = pet.style.transform;
      pet.style.transform = home;
      if (reduced) return;
      const working = mood === 'thinking' || mood === 'writing';
      const next = (from: string) => {
        const range = working ? Math.min(175, extent) : extent;
        const target = side * range * (.35 + Math.random() * .64);
        const lift = (floor - ceiling - radius * 2) / 2;
        const across = point(target, center + (Math.random() * 2 - 1) * lift);
        const path = [from, across];
        let duration = working ? 790 : 1050 + Math.random() * 740;
        // Enter the empty gutter from above, and retrace it before crossing text.
        const margin = (width - 780) / 2;
        if (!working && mood === 'idle' && margin > 114 && ++leg % 3 === 0) {
          const edge = (chat ? side : -1) * (width / 2 - margin / 2);
          const small = Math.min(radius, margin * .39);
          const gate = point(edge, center, small);
          path.splice(1, 1, gate, point(edge, main.clientHeight * (.45 + Math.random() * .24), small), gate);
          duration = 2850;
        } else if (mood === 'curious' || mood === 'sad' || mood === 'happy') {
          path[1] = point(side * Math.min(54, extent), center);
          duration = 850;
        }
        side *= -1;
        flight = pet.animate(path.map(transform => ({transform, easing:'ease-in-out'})), {duration, fill:'forwards'});
        flight.onfinish = () => {
          flight?.cancel();
          next(path[path.length - 1]);
        };
      };
      // Keep the current position during mood changes. Return vertically from
      // a side excursion before crossing a conversation.
      const start = new DOMMatrix(previous || undefined);
      if (previous && start.m42 > center + 20 && Math.abs(start.m41) > 390) {
        const gate = point(start.m41, center, Math.min(radius, start.a * 124));
        flight = pet.animate([{transform:previous}, {transform:gate}], {duration:360, easing:'ease-out'});
        flight.onfinish = () => next(gate);
      } else {
        next(previous || home);
      }
    };
    let initial = true;
    const observer = new ResizeObserver(() => {
      if (!initial) navigate();
      initial = false;
    });
    observer.observe(main);
    observer.observe(scroll);
    if (!chat) scroll.addEventListener('scroll', navigate, {passive:true});
    navigate();
    return () => {
      observer.disconnect();
      scroll.removeEventListener('scroll', navigate);
      stop();
    };
  }, [chat, mood, reduced]);
  return ref;
}

function usePetAttention() {
  const [watching, setWatching] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const listen = (event: Event) => {
      if (!(event.target instanceof HTMLTextAreaElement) || event.target.id !== 'inputText') return;
      clearTimeout(timer);
      setWatching(Boolean(event.target.value));
      timer = setTimeout(() => setWatching(false), 1600);
    };
    document.addEventListener('input', listen);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('input', listen);
    };
  }, []);
  return watching;
}

function Celebration() {
  const [direction] = useState(() => Math.random() < .5 ? 'left' : 'right');
  return <div aria-hidden="true" className={`pm-sparks ${direction}`}>
    {Array.from({length:8}, (_, i) => <i key={i} style={{rotate:`${i * 45}deg`}}>✦</i>)}
  </div>;
}

export function HeroBackground({ mode, chat, thinking, generating = false, mood = 'idle' }: {
  mode: Mode; chat: boolean; thinking: boolean; generating?: boolean; mood?: Mood;
}) {
  const watching = usePetAttention();
  const action = thinking ? 'thinking' : generating ? 'writing' : watching && mood === 'idle' ? 'curious' : mood;
  const flight = usePetFlight(chat, action);
  const colors = usePalette(mode);
  const reduced = useReducedMotion();
  const transition = { duration: reduced ? 0 : .6, ease };
  return <>
    <motion.div id="hero" initial={false} animate={{ '--middle': chat ? '120px' : '360px', '--end': chat ? '300px' : '700px' }}
      transition={transition} style={{ background: `linear-gradient(180deg,${colors[3]} 0px,${colors[4]} var(--middle),rgba(255,255,255,0) var(--end)),#fff` }}>
      <Stars />
    </motion.div>
    <div id="mascotWrap" ref={flight} className="is-live" data-action={action}>
      <div className="pm-flight">
        {generating && <div className="pm-orbit" aria-hidden="true"><i /><i /><i /></div>}
        {action === 'happy' && <Celebration />}
        <LiveMascot mode={mode} mood={action} draggable={!chat} />
      </div>
    </div>
  </>;
}

type Appearance = ReturnType<typeof useAppearance>;
export function ModeRail({mode,setMode}: Appearance) {
  return <motion.div id="rail" role="group" aria-label="Appearance only — does not change answers"
    initial={{x:110}} animate={{x:0}} exit={{x:110,transition:{duration:.35,ease}}}
    transition={{delay:.25,duration:.4,ease:out}}>
    <span className="pm-theme-label">Theme</span>
    {(['ask','summary','study'] as const).map(value => <button key={value} className="ritem"
      title={`${value} appearance only`} aria-pressed={mode === value} onClick={() => setMode(value)}>
      <span className="ra"><Mascot mode={value} size={34} /></span>
      {value[0].toUpperCase() + value.slice(1)}
    </button>)}
  </motion.div>;
}

function Progress({item}: {item?: LibraryItem}) {
  const pct = item?.status === 'ready' ? 100 : item?.total_chunks ? Math.floor(100*item.stored_chunks/item.total_chunks) : null;
  return <>
    <div className="meta">
      {item?.status === 'ready' && <span className="gdot" />}
      {item?.byte_size ? `${Math.ceil(item.byte_size/1024)} KB · ` : ''}
      {!item ? 'Uploaded' : item.status === 'ready' ? 'Ready' : item.status === 'failed' ? 'Indexing failed' : `Indexing${pct === null ? '…' : ` · ${pct}%`}`}
    </div>
    {pct !== null && item?.status === 'pending' && <div className="bar"><i style={{width:`${pct}%`}} /></div>}
  </>;
}

export function DocumentCard({name, item, index}: {name:string; item?:LibraryItem; index:number}) {
  return <motion.button className="card" title={name} onClick={openDocuments}
    initial={{opacity:0,y:26,scale:.96}} animate={{opacity:1,y:0,scale:1}}
    transition={{duration:.6,delay:.15+index*.06,ease:out}}>
    <span className="ftile" style={{background:['#ff5b5b','#3b9bff','#22b07d'][index]}}>PDF</span>
    <div className="name">{name}</div><Progress item={item} />
  </motion.button>;
}

function openDocuments() {
  document.getElementById('pm-documents')?.click();
}

export function DashboardHome({name,project,mode,children}: {
  name:string; project?:Project; mode:Mode; children:ReactNode;
}) {
  const { rows } = useContext(LibraryContext);
  const docs = rows?.map(item => ({name:item.filename,id:item.id,item})) ??
    project?.documents.map(doc => ({name:doc.name,id:doc.id,item:undefined})) ?? [];
  const count = rows?.filter(item => item.status==='ready').length;
  return <motion.section id="dash" exit={{opacity:0,y:24,transition:{duration:.35,ease}}}>
    <motion.h1 id="greet" initial={{opacity:0,y:24}} animate={{opacity:1,y:0}} transition={{duration:.4,delay:.05,ease:out}}>
      {name ? `Hi, ${name}` : 'Welcome'}
    </motion.h1>
    <motion.div id="subtitle" initial={{opacity:0,y:24}} animate={{opacity:1,y:0}} transition={{delay:.1,duration:.4,ease:out}}>
      <AnimatePresence mode="wait">
        <motion.span key={mode} initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} transition={{duration:.275}}>
          {project ? `${count === undefined ? 'Explore your PDFs in' : `${count} PDF${count === 1 ? ' is' : 's are'} indexed in`} ${project.name}. ${mode === 'summary' ? 'What would you like to summarize?' : mode === 'study' ? 'What would you like to review?' : 'Want to pick up where you left off?'}` : 'Create your first project to start asking questions about PDFs.'}
        </motion.span>
      </AnimatePresence>
    </motion.div>
    {docs.length > 0 && <>
      <div className="cards-label">CONTINUE WHERE YOU LEFT OFF</div>
      <div className="cards">{docs.slice(0,3).map((doc,i) => <DocumentCard key={doc.id} {...doc} index={i} />)}</div>
    </>}
    {children}
  </motion.section>;
}

export function ThinkingIndicator() {
  return <motion.div role="status" className="pm-generating" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
    transition={{ duration: .3, ease: out }}>
    <span className="pm-gen-mascot" aria-hidden="true"><Mascot size={40} mood="thinking" className="pm-hop" /></span>
    <span className="steptext">Searching your documents…</span>
    <span className="pm-gen-bars" aria-hidden="true"><i /><i /><i /><i /></span>
  </motion.div>;
}

export function WritingBadge() {
  return <span className="pm-writing" aria-hidden="true"><Mascot size={22} mood="thinking" className="pm-hop" />Writing answer<span className="pm-loading-dots"><i /><i /><i /></span></span>;
}

export function StreamingText({content, streaming}: {content:string; streaming?:boolean}) {
  return <div className="stream">{streaming ? <div className="whitespace-pre-wrap select-text">
    {content.slice(0,-14)}<span className="tail">{content.slice(-14)}</span><i className="sblob" />
  </div> : <MarkdownRenderer content={content} />}</div>;
}

export function CitationChip({source, index, onClick}: {source:Source; index:number; onClick:()=>void}) {
  const label = [source.citation, ...(source.aliases ?? [])].join(', ');
  return <motion.button className="cite" initial={{scale:.8,y:10,opacity:0}} animate={{scale:1,y:0,opacity:1}}
    transition={{duration:.4,delay:index*.08,ease:back}} onClick={onClick}
    aria-label={`[${label}] ${source.filename} · Page ${source.page}`}>
    <span className="n" style={{width:'auto',minWidth:18,paddingInline:4}}>{label}</span>{source.filename} · p. {source.page}
  </motion.button>;
}

export function SuccessSheet({name, close, item}: { name:string; close:()=>void; item?:LibraryItem }) {
  const reduced = useReducedMotion();
  return <motion.section id="sheet" role="status" initial={{y:'105%'}} animate={{y:0}} transition={{duration:.75,ease:out}}>
    <Stars /><div className="grab" />
    <motion.div id="sheetMascot" initial={{y:-260}} animate={{y:[-260,300,300,92],scale:[1,1,1,.78]}}
      transition={{delay:.3,duration:1.2,times:[0,.47,.65,1],ease:[back,out,ease]}}>
      <Mascot size={230} mood="happy" className="floating" />
    </motion.div>
    <motion.div id="sheetContent" initial={{opacity:0,y:20}} animate={{opacity:1,y:0}} transition={{delay:reduced?0:1.2,duration:.45,ease:out}}>
      <div className="check"><Check size={21} color="#2f86ff" /></div>
      <h2 className="stitle">PDF uploaded!</h2>
      <p className="ssub">Open Documents to check indexing progress.</p>
      <div className="scard"><div className="r1"><FileText color="#2f86ff" /><strong className="truncate">{name}</strong></div><Progress item={item} /></div>
      <div className="sbtns"><button onClick={() => {close(); openDocuments();}}>View documents</button><button onClick={close}>Back to chat</button></div>
    </motion.div>
  </motion.section>;
}
