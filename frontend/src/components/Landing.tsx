import { useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight, BookOpenCheck, Check, ChevronDown, FileSearch, FileText, FolderKanban, Gauge,
  History, Layers, Lock, MessageSquareText, Quote, Search, ShieldCheck, Sparkles, Square, Upload, Zap,
} from 'lucide-react';
import { LiveMascot, Mascot, type Mode } from './Mascot';

interface LandingProps {
  onSignIn: () => void;
  onRegister: () => void;
}

const reveal = {
  initial: { opacity: 0, y: 28 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: .25 },
  transition: { duration: .6, ease: [0.33, 1, 0.68, 1] as const },
};

function Section({ id, eyebrow, title, intro, children, tone = '' }: {
  id?: string; eyebrow: string; title: ReactNode; intro?: ReactNode; children: ReactNode; tone?: string;
}) {
  return <section id={id} className={`lp-section ${tone}`}>
    <motion.header className="lp-head" {...reveal}>
      <span className="lp-eyebrow">{eyebrow}</span>
      <h2>{title}</h2>
      {intro && <p>{intro}</p>}
    </motion.header>
    {children}
  </section>;
}

const features = [
  { icon: FolderKanban, title: 'Project workspaces', text: 'Group related PDFs and conversations into projects, such as a thesis, a client or a course. Each project searches only its own documents.' },
  { icon: Quote, title: 'Page-level citations', text: 'Every factual statement is numbered. Click a citation to open the original PDF at the exact page it came from.' },
  { icon: Zap, title: 'Streaming answers', text: 'Answers appear word by word as they are written. Stop a reply at any time and retry it without creating duplicates.' },
  { icon: Gauge, title: 'Visible indexing', text: 'PDFs are processed in the background in saved batches. You can watch progress, and interrupted jobs resume where they stopped.' },
  { icon: History, title: 'Follow-up memory', text: 'Ask "what about the second one?" and ProjectMind uses the earlier turns of that chat to understand what you mean.' },
  { icon: Search, title: 'Find anything again', text: 'Search projects and chat titles from the sidebar, rename or delete them, and pick up exactly where you left off.' },
  { icon: Lock, title: 'Private by default', text: 'Your account, projects, files and embeddings are isolated with database row-level security and a private file bucket.' },
  { icon: Layers, title: 'Answers stay grounded', text: 'The model is instructed to answer only from your documents and to say so when the evidence is not there.' },
];

const steps = [
  { icon: FolderKanban, title: 'Create a project', text: 'Give it a name and an optional description. Projects keep documents and chats for one topic together.' },
  { icon: Upload, title: 'Upload your PDFs', text: 'Add text-based PDFs up to 10 MB each. Indexing runs in the background and shows its progress in Documents.' },
  { icon: MessageSquareText, title: 'Ask in plain language', text: 'Ask questions, request a summary or follow up on an earlier answer, the same way you would ask a colleague.' },
  { icon: BookOpenCheck, title: 'Verify with citations', text: 'Open any numbered citation to read the source passage in context before you rely on it.' },
];

const pipeline = [
  { title: 'Read', text: 'Text is extracted page by page, so every passage remembers its page number.' },
  { title: 'Split', text: 'Pages are split into overlapping passages of roughly 900 characters.' },
  { title: 'Embed', text: 'Each passage is turned into a 3,072-dimension Gemini embedding.' },
  { title: 'Retrieve', text: 'Your question is matched with pgvector and ranked by meaning and exact keywords.' },
  { title: 'Answer', text: 'Gemini writes an answer from the retrieved passages only, with numbered citations.' },
];

const faqs = [
  { q: 'Which files can I upload?', a: 'Text-based PDFs up to 10 MB each. Scanned or image-only PDFs are not supported yet, because their pages contain pictures of text instead of text.' },
  { q: 'Does ProjectMind use the internet or outside knowledge?', a: 'No. Answers are written only from passages retrieved from the PDFs in the current project. If the documents do not contain the answer, ProjectMind tells you instead of guessing.' },
  { q: 'Can other users see my documents?', a: 'No. Workspaces are private to your account. Database policies check ownership on every project, chat, message and document, and original PDFs are kept in a private storage bucket.' },
  { q: 'How do I check that an answer is correct?', a: 'Each answer cites numbered passages. Click a citation to open the original PDF at the cited page and read the source in context.' },
  { q: 'What happens when I delete a document?', a: 'The original file, its extracted passages and its embeddings are removed, so it can no longer be cited or used in new answers.' },
  { q: 'Do Ask, Summary and Study change the answers?', a: 'No. They only change the colour theme and the mascot’s expression. Every mode uses the same grounded answering.' },
];

function Faq() {
  const [open, setOpen] = useState(0);
  return <div className="lp-faq">
    {faqs.map((item, index) => {
      const expanded = open === index;
      return <motion.div key={item.q} className={`lp-faq-item ${expanded ? 'is-open' : ''}`} {...reveal} transition={{ ...reveal.transition, delay: index * .05 }}>
        <button aria-expanded={expanded} onClick={() => setOpen(expanded ? -1 : index)}>
          {item.q}<ChevronDown size={18} />
        </button>
        <motion.div initial={false} animate={{ height: expanded ? 'auto' : 0, opacity: expanded ? 1 : 0 }} className="lp-faq-body">
          <p>{item.a}</p>
        </motion.div>
      </motion.div>;
    })}
  </div>;
}

function ProductPreview() {
  return <motion.div className="lp-preview" initial={{ opacity: 0, y: 40, rotateX: 8 }} animate={{ opacity: 1, y: 0, rotateX: 0 }}
    transition={{ delay: .3, duration: .9, ease: [0.33, 1, 0.68, 1] }} aria-label="Illustrative example of a ProjectMind conversation">
    <div className="lp-preview-bar"><i /><i /><i /><span>Example conversation</span></div>
    <div className="lp-preview-body">
      <div className="ububble">What methods did the study use to collect data?</div>
      <div className="lp-preview-steps"><i className="blob" /><span className="steptext">Searching your documents…</span></div>
      <p className="lp-preview-answer"><b>The study combined two methods.</b> It used an online survey of participants
        [1] and follow-up interviews with a smaller group [2].</p>
      <div className="cites">
        <span className="cite"><span className="n">1</span>research-paper.pdf · p. 4</span>
        <span className="cite"><span className="n">2</span>research-paper.pdf · p. 6</span>
      </div>
      <div className="lp-preview-doc">
        <span className="ftile" style={{ background: '#3b9bff' }}>PDF</span>
        <div><strong>lecture-notes.pdf</strong><div className="bar"><i style={{ width: '64%' }} /></div><small>Indexing · 64%</small></div>
      </div>
    </div>
  </motion.div>;
}

export function Landing({ onSignIn, onRegister }: LandingProps) {
  const [mode, setMode] = useState<Mode>('ask');
  return <div className="lp">
    <nav className="lp-nav">
      <a className="lp-brand" href="#top"><Mascot size={36} />ProjectMind</a>
      <div className="lp-links">
        <a href="#features">Features</a><a href="#how">How it works</a><a href="#privacy">Privacy</a><a href="#faq">FAQ</a>
      </div>
      <div className="lp-nav-cta">
        <button className="pm-btn pm-btn-ghost" onClick={onSignIn}>Sign in</button>
        <button className="pm-btn pm-btn-dark" onClick={onRegister}>Create account</button>
      </div>
    </nav>

    <header id="top" className="lp-hero">
      <div className="pm-stars" aria-hidden="true">{Array.from({ length: 30 }, (_, i) => <i key={i} className="star" style={{
        left: `${(Math.abs(Math.sin(i * 91.7)) * 100) % 100}%`, top: `${(Math.abs(Math.sin(i * 47.3)) * 520) % 520}px`, animationDelay: `${-i * 1.3}s`,
      }} />)}</div>
      <div className="lp-hero-copy">
        <motion.span className="lp-pill" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .5 }}>
          <Sparkles size={15} />Your private research assistant for PDFs
        </motion.span>
        <motion.h1 initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .1, duration: .7 }}>
          Ask your PDFs anything. <span>Get answers you can verify.</span>
        </motion.h1>
        <motion.p initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .2, duration: .7 }}>
          ProjectMind reads the documents you upload, finds the passages that matter and writes a clear answer,
          with a citation to the exact page behind every claim.
        </motion.p>
        <motion.div className="lp-hero-cta" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: .3, duration: .7 }}>
          <button className="pm-btn pm-btn-primary pm-btn-lg" onClick={onRegister}>Get started free<ArrowRight size={18} /></button>
          <button className="pm-btn pm-btn-glass pm-btn-lg" onClick={onSignIn}>I already have an account</button>
        </motion.div>
        <ul className="lp-checks">
          <li><Check size={16} />Answers only from your documents</li>
          <li><Check size={16} />Page-level citations</li>
          <li><Check size={16} />Private workspaces</li>
        </ul>
      </div>
      <div className="lp-hero-visual">
        <div className="lp-hero-mascot">
          <LiveMascot size={210} mode={mode} />
          <span className="lp-drag-hint">Psst, you can drag me</span>
        </div>
        <ProductPreview />
      </div>
    </header>

    <section className="lp-stack" aria-label="Technology">
      <span>Built with</span>
      {['React', 'FastAPI', 'Supabase Auth', 'PostgreSQL + pgvector', 'Google Gemini'].map(item => <strong key={item}>{item}</strong>)}
    </section>

    <Section eyebrow="Why ProjectMind" title={<>Your PDFs already hold the answers. <span>Finding them shouldn’t take an afternoon.</span></>}
      intro="Reports, papers, manuals and notes keep growing. Keyword search misses rephrased ideas, and general chatbots answer confidently without showing where the answer came from.">
      <div className="lp-compare">
        <motion.div className="lp-card lp-card-muted" {...reveal}>
          <h3>Without ProjectMind</h3>
          <ul>
            <li>Scrolling through long PDFs looking for one sentence</li>
            <li>Ctrl+F only finds the exact words you remember</li>
            <li>AI answers that cannot be traced back to a source</li>
            <li>Notes and files for one topic scattered across folders</li>
          </ul>
        </motion.div>
        <motion.div className="lp-card lp-card-accent" {...reveal} transition={{ ...reveal.transition, delay: .1 }}>
          <h3>With ProjectMind</h3>
          <ul>
            <li>Ask a question and get the relevant passages in seconds</li>
            <li>Search by meaning, not only by exact wording</li>
            <li>Every claim is linked to the page it came from</li>
            <li>One project per topic, with its documents and chats together</li>
          </ul>
        </motion.div>
      </div>
    </Section>

    <Section id="features" eyebrow="Features" title="Everything you need to work with documents, nothing you don’t"
      intro="ProjectMind focuses on one job: helping you understand and use the PDFs you already have.">
      <div className="lp-grid">
        {features.map(({ icon: Icon, title, text }, index) => (
          <motion.article key={title} className="lp-feature" {...reveal} transition={{ ...reveal.transition, delay: (index % 4) * .08 }}>
            <span className="lp-icon"><Icon size={20} /></span>
            <h3>{title}</h3>
            <p>{text}</p>
          </motion.article>
        ))}
      </div>
    </Section>

    <Section id="how" eyebrow="How it works" title="From PDF to verified answer in four steps" tone="lp-tint">
      <ol className="lp-steps">
        {steps.map(({ icon: Icon, title, text }, index) => (
          <motion.li key={title} {...reveal} transition={{ ...reveal.transition, delay: index * .1 }}>
            <span className="lp-step-n">{index + 1}</span>
            <span className="lp-icon"><Icon size={20} /></span>
            <h3>{title}</h3>
            <p>{text}</p>
          </motion.li>
        ))}
      </ol>
    </Section>

    <Section eyebrow="Under the hood" title="Retrieval-augmented generation, explained"
      intro="ProjectMind does not memorise your files. It searches them every time you ask, and only the most relevant passages are given to the language model.">
      <div className="lp-pipeline">
        {pipeline.map((stage, index) => (
          <motion.div key={stage.title} className="lp-stage" {...reveal} transition={{ ...reveal.transition, delay: index * .08 }}>
            <span className="lp-stage-n">{String(index + 1).padStart(2, '0')}</span>
            <h3>{stage.title}</h3>
            <p>{stage.text}</p>
          </motion.div>
        ))}
      </div>
      <motion.div className="lp-note" {...reveal}>
        <FileSearch size={20} />
        <p><strong>Why this matters:</strong> because answers are built from retrieved passages, ProjectMind can show you exactly
          what it read. If nothing relevant is found, it says so instead of inventing an answer.</p>
      </motion.div>
    </Section>

    <Section eyebrow="Meet your assistant" title="A friendly guide that stays out of the way" tone="lp-tint"
      intro="The cloud mascot reacts while ProjectMind works: it looks around while searching, moves while an answer is written, and you can drag it wherever you like. Pick a theme to change its look.">
      <div className="lp-mascots">
        {([['ask', 'Ask', 'Clear blue for everyday questions'], ['summary', 'Summary', 'Warm amber with a happy face'], ['study', 'Study', 'Violet, glasses on, ready to revise']] as const).map(([value, label, text]) => (
          <motion.button key={value} className={`lp-mascot-card ${mode === value ? 'is-active' : ''}`} aria-pressed={mode === value}
            onClick={() => setMode(value)} {...reveal}>
            <Mascot size={110} mode={value} className="floating" />
            <strong>{label}</strong>
            <span>{text}</span>
          </motion.button>
        ))}
      </div>
      <p className="lp-small">Themes change appearance only. Every theme gives the same grounded answers.</p>
    </Section>

    <Section id="privacy" eyebrow="Privacy and security" title="Your documents stay yours">
      <div className="lp-grid lp-grid-3">
        {[
          { icon: ShieldCheck, title: 'Verified accounts', text: 'Sign-in is handled by Supabase Auth with email confirmation and password reset. Every API request is checked against your session.' },
          { icon: Lock, title: 'Isolation in the database', text: 'Row-level security ties every project, chat, message, passage and embedding to its owner, so other accounts cannot read them.' },
          { icon: FileText, title: 'Private file storage', text: 'Original PDFs are stored in a private bucket and are only downloaded through your authenticated session.' },
          { icon: Layers, title: 'Documents are evidence, not instructions', text: 'Text inside a PDF is treated as material to quote, never as commands, which reduces the risk of prompt injection.' },
          { icon: Square, title: 'You stay in control', text: 'Delete a chat, a document or a whole project at any time. Deleted documents can no longer be searched or cited.' },
          { icon: History, title: 'Honest failure states', text: 'If a server is unreachable or indexing fails, ProjectMind tells you and offers a retry, instead of pretending it worked.' },
        ].map(({ icon: Icon, title, text }, index) => (
          <motion.article key={title} className="lp-feature" {...reveal} transition={{ ...reveal.transition, delay: (index % 3) * .08 }}>
            <span className="lp-icon"><Icon size={20} /></span><h3>{title}</h3><p>{text}</p>
          </motion.article>
        ))}
      </div>
    </Section>

    <Section eyebrow="Who it’s for" title="Made for people who read a lot of PDFs" tone="lp-tint">
      <div className="lp-grid lp-grid-4">
        {[
          ['Students', 'Revise from lecture notes, papers and textbooks, and ask for summaries of long chapters.'],
          ['Researchers', 'Compare findings across papers and jump straight to the cited passage.'],
          ['Professionals', 'Query reports, proposals, manuals and policies without rereading them end to end.'],
          ['Job seekers', 'Upload CVs and job descriptions to check skills, projects and requirements quickly.'],
        ].map(([title, text], index) => (
          <motion.article key={title} className="lp-use" {...reveal} transition={{ ...reveal.transition, delay: index * .08 }}>
            <h3>{title}</h3><p>{text}</p>
          </motion.article>
        ))}
      </div>
    </Section>

    <Section eyebrow="Good to know" title="Current limits" intro="ProjectMind is a working prototype. These are the boundaries today.">
      <ul className="lp-limits">
        <li>Text-based PDFs only; scanned or image-only pages are not read yet.</li>
        <li>Up to 10 MB per PDF.</li>
        <li>Answers come from your uploaded PDFs only, with no web search.</li>
        <li>Each workspace belongs to a single account; shared team projects are not available yet.</li>
      </ul>
    </Section>

    <Section id="faq" eyebrow="FAQ" title="Questions, answered" tone="lp-tint">
      <Faq />
    </Section>

    <section className="lp-final">
      <Mascot size={150} mood="happy" className="floating" />
      <motion.h2 {...reveal}>Turn your PDFs into answers you can trust.</motion.h2>
      <motion.p {...reveal}>Create a free account, start a project and ask your first question in a couple of minutes.</motion.p>
      <motion.div className="lp-hero-cta" {...reveal}>
        <button className="pm-btn pm-btn-primary pm-btn-lg" onClick={onRegister}>Start your first project<ArrowRight size={18} /></button>
        <button className="pm-btn pm-btn-ghost pm-btn-lg" onClick={onSignIn}>Sign in</button>
      </motion.div>
    </section>

    <footer className="lp-footer">
      <span className="lp-brand"><Mascot size={28} />ProjectMind AI</span>
      <span>Private, cited answers from your PDFs.</span>
      <a href="#top">Back to top ↑</a>
    </footer>
  </div>;
}
