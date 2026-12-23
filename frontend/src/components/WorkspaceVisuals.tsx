import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, FileText, ChevronRight } from 'lucide-react';
import { answerModes, LiveMascot, Mascot, type Mode, type Mood, back, ease, out, usePalette } from './Mascot';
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

export function HeroBackground({ mode, chat, thinking, generating = false, mood = 'idle' }: {
  mode: Mode; chat: boolean; thinking: boolean; generating?: boolean; mood?: Mood;
}) {
  const watching = usePetAttention();
  const action = thinking ? 'thinking' : generating ? 'writing' : watching && mood === 'idle' ? 'curious' : mood;
  const colors = usePalette(mode);
  const reduced = useReducedMotion();
  const transition = { duration: reduced ? 0 : .6, ease };
  return <>
    <motion.div id="hero" initial={false} animate={{ '--middle': chat ? '120px' : '360px', '--end': chat ? '300px' : '700px' }}
      transition={transition} style={{ background: `linear-gradient(180deg,${colors[3]} 0px,${colors[4]} var(--middle),rgba(255,255,255,0) var(--end)),#fff` }}>
      <Stars />
    </motion.div>
    <div id="mascotWrap" className="is-live" data-action={action}>
      <div className="pm-flight">
        <LiveMascot mode={mode} mood={action} draggable={false} />
      </div>
    </div>
  </>;
}

type Appearance = ReturnType<typeof useAppearance>;
export function ModeRail({mode,setMode}: Appearance) {
  return <motion.div id="rail" role="group" aria-label="Answer mode"
    initial={{x:110}} animate={{x:0}} exit={{x:110,transition:{duration:.35,ease}}}
    transition={{delay:.25,duration:.4,ease:out}}>
    <span className="pm-theme-label">Mode</span>
    {answerModes.map(({id:value,label,description}) => <button key={value} className="ritem"
      title={description} aria-pressed={mode === value} onClick={() => setMode(value)}>
      <span className="ra"><Mascot mode={value} size={34} /></span>
      {label}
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
    <span className="ftile" style={{background:['#ff5b5b','#3b9bff','#22b07d'][index]}}>{name.endsWith('.web.pdf') ? 'WEB' : name.endsWith('.image.pdf') ? 'IMG' : 'PDF'}</span>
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
          {project ? `${count === undefined ? 'Explore your sources in' : `${count} source${count === 1 ? ' is' : 's are'} indexed in`} ${project.name}. ${mode === 'summary' ? 'What would you like to summarize?' : mode === 'study' ? 'What would you like to review?' : 'Want to pick up where you left off?'}` : 'Create your first project to start asking questions about PDFs.'}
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

// Complete only the in-progress line for display. Never change saved or copied text.
function streamingPreview(content: string) {
  const start = content.lastIndexOf('\n') + 1;
  const prefix = content.slice(0, start);
  const line = content.slice(start);
  const fenced = (prefix.match(/^\s*```/gm)?.length ?? 0) % 2 === 1;
  if (/^\s*`{1,2}$/.test(line)) return prefix;
  if (fenced || line.trimStart().startsWith('```')) return content;
  if (/^\s*(?:#{1,6}|[-*]|\d+\.|---?)\s*$/.test(line)) return prefix;

  // Skip list prefixes and preserve literal stars in code or arithmetic.
  const body = line.replace(/^\s*(?:[-*]|\d+\.)\s+/, '');
  let marker = '';
  for (const token of body.matchAll(/\\.|`|\*\*?/g)) {
    const value = token[0];
    if (value.startsWith('\\')) continue;
    if (value === marker) {
      marker = '';
    } else if (!marker && (value === '`' || !/\s/.test(body[token.index + value.length] ?? ''))) {
      marker = value;
    } else if (marker === '**' && value === '*' && token.index === body.length - 1) {
      return content + '*';
    }
  }
  if (!marker) return content;
  return content.endsWith(marker) ? content.slice(0, -marker.length) : content + marker;
}

export function StreamingText({content, streaming}: {content:string; streaming?:boolean}) {
  return <div className="stream" aria-busy={!!streaming}>
    <MarkdownRenderer content={streaming ? streamingPreview(content) : content} />
  </div>;
}

export function CitationChip({source, index, onClick}: {source:Source; index:number; onClick:()=>void}) {
  const label = [source.citation, ...(source.aliases ?? [])].join(', ');
  return <motion.button className="cite" initial={{opacity:0}} animate={{opacity:1}}
    transition={{duration:.2,delay:index*.03}} onClick={onClick} aria-haspopup="dialog"
    title={`${source.filename} · Page ${source.page}`}
    aria-label={`[${label}] ${source.filename} · Page ${source.page}`}>
    <span className="n">{label}</span>
    <span className="truncate">{source.filename}</span>
    <span className="pm-page">p. {source.page}</span>
    <ChevronRight size={14} aria-hidden="true" />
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
      <h2 className="stitle">Source added!</h2>
      <p className="ssub">Open Documents to check indexing progress.</p>
      <div className="scard"><div className="r1"><FileText color="#2f86ff" /><strong className="truncate">{name}</strong></div><Progress item={item} /></div>
      <div className="sbtns"><button onClick={() => {close(); openDocuments();}}>View documents</button><button onClick={close}>Back to chat</button></div>
    </motion.div>
  </motion.section>;
}
