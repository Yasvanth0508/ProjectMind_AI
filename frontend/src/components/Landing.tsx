import { useState } from 'react';
import type { Mood } from './Mascot';
import { motion } from 'motion/react';
import { ArrowRight, ArrowUp, BookOpenCheck, ChevronDown, FileSearch, FolderKanban, Gauge, History, Lock, MessageSquareText, Quote, ShieldCheck, Upload, Zap } from 'lucide-react';
import { answerModes, LiveMascot, Mascot } from './Mascot';

interface LandingProps {
  onSignIn: () => void;
  onRegister: () => void;
}

const rise = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-60px' },
  transition: { duration: .45, ease: [0.33, 1, 0.68, 1] as const },
};

const steps = [
  { icon: FolderKanban, title: 'Create a project', text: 'Keep the sources and conversations for one topic together.' },
  { icon: Upload, title: 'Add sources', text: 'Upload a PDF, paste a screenshot or import a public HTTPS page.' },
  { icon: MessageSquareText, title: 'Ask and verify', text: 'Get a written answer and open each citation at its page.' },
];

const features = [
  { icon: Quote, title: 'Page-level citations', text: 'Every claim links to the exact page it came from.' },
  { icon: FileSearch, title: 'Search by meaning', text: 'Finds passages even when the wording differs from your question.' },
  { icon: Zap, title: 'Streaming answers', text: 'Read as it writes. Stop or retry at any time.' },
  { icon: History, title: 'Follow-up memory', text: 'Each chat remembers its earlier turns.' },
  { icon: Gauge, title: 'Visible indexing', text: 'See progress per source and resume interrupted jobs.' },
  { icon: Lock, title: 'Private workspaces', text: 'Your files and chats are isolated to your account.' },
];

const privacy = [
  { title: 'Verified accounts', text: 'Supabase Auth with email confirmation. Every API request is checked against your session.' },
  { title: 'Row-level security', text: 'Projects, chats, passages and embeddings are tied to their owner in the database.' },
  { title: 'Private storage', text: 'PDFs and imported snapshots live in a private bucket and are deleted with their index.' },
];

const faqs = [
  ['Which files can I upload?', 'Text PDFs up to 10 MB, or PNG, JPEG and WebP images up to 4 MB. Images go to Gemini for transcription. Hosting limits may be lower.'],
  ['Does it use the internet?', 'You can import a public HTTPS page. Answers use saved sources, not live searches. Sign-in pages and sites that require JavaScript may not work.'],
  ['How do I check an answer?', 'Click a citation to read the supporting passage. Open the PDF or saved snapshot for context.'],
  ['Can other people see my documents?', 'No. Each workspace belongs to one account and is protected by database policies.'],
  ['What happens when I delete a source?', 'The file, its passages and its embeddings are removed and can no longer be cited.'],
];

function Faq() {
  const [open, setOpen] = useState(0);
  return <div className="lp-faq">
    {faqs.map(([question, answer], index) => {
      const expanded = open === index;
      return <div key={question} className={`lp-faq-item ${expanded ? 'is-open' : ''}`}>
        <button aria-expanded={expanded} onClick={() => setOpen(expanded ? -1 : index)}>
          {question}<ChevronDown size={18} />
        </button>
        <div className="lp-faq-body" hidden={!expanded}><p>{answer}</p></div>
      </div>;
    })}
  </div>;
}

function SectionHead({ eyebrow, title, text }: { eyebrow: string; title: string; text?: string }) {
  return <motion.header className="lp-head" {...rise}>
    <span className="lp-eyebrow">{eyebrow}</span>
    <h2>{title}</h2>
    {text && <p>{text}</p>}
  </motion.header>;
}

export function Landing({ onSignIn, onRegister }: LandingProps) {
  const [excited, setExcited] = useState<Mood | null>(null);
  return <div className="lp">
    <nav className="lp-nav">
      <a className="lp-brand" href="#top"><Mascot size={30} />ProjectMind</a>
      <div className="lp-links">
        <a href="#how">How it works</a><a href="#features">Features</a><a href="#privacy">Privacy</a><a href="#faq">FAQ</a>
      </div>
      <div className="lp-nav-cta">
        <button className="lp-link-btn" onClick={onSignIn}>Sign in</button>
        <button className="pm-btn pm-btn-dark" onClick={onRegister}>Create account</button>
      </div>
    </nav>

    <header id="top" className="lp-hero">
      <div className="lp-aurora" aria-hidden="true"><i /><i /><i /><i /></div>
      <div className="lp-hero-copy">
        <motion.span className="lp-eyebrow" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .4 }}>
          Research assistant
        </motion.span>
        <motion.h1 initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .5, delay: .05 }}>
          Ask your sources.<br /><span>Get cited answers.</span>
        </motion.h1>
        <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .5, delay: .1 }}>
          Bring PDFs, images and web pages together. Ask questions and check the passages behind each answer.
        </motion.p>
        <motion.div className="lp-hero-cta" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .5, delay: .15 }}>
          <button className="pm-btn pm-btn-primary pm-btn-lg" onClick={onRegister}
            onMouseEnter={() => setExcited('happy')} onMouseLeave={() => setExcited(null)}>Get started free<ArrowRight size={18} /></button>
          <button className="pm-btn pm-btn-ghost pm-btn-lg" onClick={onSignIn}
            onMouseEnter={() => setExcited('wink')} onMouseLeave={() => setExcited(null)}>I have an account</button>
        </motion.div>
      </div>
      <div className="lp-hero-art">
        <div className="lp-halo" aria-hidden="true" />
        <div className="lp-orbit-ring" aria-hidden="true"><i /><i /><i /></div>
        <motion.div className="lp-crew lp-crew-main" initial={{ opacity: 0, scale: .6 }} animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: .7, ease: [0.34, 1.56, 0.64, 1] }}>
          <LiveMascot showHint={false} size={460} mode="ask" mood={excited ?? 'idle'} />
        </motion.div>
        <motion.div className="lp-crew lp-crew-summary" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: .6, delay: .25 }}>
          <LiveMascot showHint={false} size={170} mode="summary" mood={excited ? 'happy' : 'idle'} />
        </motion.div>
        <motion.div className="lp-crew lp-crew-study" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: .6, delay: .4 }}>
          <LiveMascot showHint={false} size={170} mode="study" mood={excited ? 'surprised' : 'thinking'} />
        </motion.div>
      </div>
      <a className="lp-scroll" href="#how" aria-label="Scroll to how it works"><ChevronDown size={20} /></a>
    </header>

    <section id="how" className="lp-section">
      <SectionHead eyebrow="How it works" title="Three steps from source to answer" />
      <ol className="lp-steps">
        {steps.map(({ icon: Icon, title, text }, index) => (
          <motion.li key={title} {...rise} transition={{ ...rise.transition, delay: index * .06 }}>
            <span className="lp-step-n">0{index + 1}</span>
            <Icon size={22} className="lp-step-icon" />
            <h3>{title}</h3>
            <p>{text}</p>
          </motion.li>
        ))}
      </ol>
    </section>

    <section className="lp-section" id="modes">
      <SectionHead eyebrow="Answer modes" title="One question, three ways to answer"
        text="Choose a character before you ask, or switch modes beside the send button. All three use your project’s sources and cite the passages they rely on." />
      <div className="lp-modes">
        {answerModes.map(({id, label, description}) => <article key={id} className={id}>
          <Mascot mode={id} size={68} mood={id === 'study' ? 'thinking' : id === 'summary' ? 'happy' : 'idle'} />
          <h3>{label}</h3><p>{description}</p>
        </article>)}
      </div>
    </section>

    <section id="features" className="lp-section lp-split">
      <SectionHead eyebrow="Features" title="Built for reading less and understanding more"
        text="ProjectMind does one job well: turning your saved sources into answers you can trust." />
      <div className="lp-features">
        {features.map(({ icon: Icon, title, text }, index) => (
          <motion.div key={title} className="lp-feature" {...rise} transition={{ ...rise.transition, delay: (index % 2) * .05 }}>
            <Icon size={20} />
            <div><h3>{title}</h3><p>{text}</p></div>
          </motion.div>
        ))}
      </div>
    </section>

    <section id="privacy" className="lp-section lp-split">
      <SectionHead eyebrow="Privacy" title="Your documents stay yours" />
      <div className="lp-privacy">
        {privacy.map(({ title, text }, index) => (
          <motion.div key={title} {...rise} transition={{ ...rise.transition, delay: index * .05 }}>
            <ShieldCheck size={20} /><div><h3>{title}</h3><p>{text}</p></div>
          </motion.div>
        ))}
      </div>
    </section>

    <section id="faq" className="lp-section lp-split">
      <SectionHead eyebrow="FAQ" title="Common questions" />
      <Faq />
    </section>

    <section className="lp-final">
      <BookOpenCheck size={28} />
      <h2>Start with one project and one source.</h2>
      <p>It takes a couple of minutes to get your first cited answer.</p>
      <div className="lp-hero-cta">
        <button className="pm-btn pm-btn-primary pm-btn-lg" onClick={onRegister}>Start your first project<ArrowRight size={18} /></button>
      </div>
    </section>

    <footer className="lp-footer">
      <div className="lp-footer-grid">
        <div className="lp-footer-intro">
          <a className="lp-brand" href="#top"><Mascot size={36} />ProjectMind</a>
          <p>Ask questions across your sources and trace each answer back to the source.</p>
        </div>
        <nav aria-label="Explore ProjectMind">
          <h3>Explore</h3>
          <a href="#how">How it works</a>
          <a href="#modes">Answer modes</a>
          <a href="#features">Features</a>
        </nav>
        <nav aria-label="Help and privacy">
          <h3>Resources</h3>
          <a href="#faq">FAQ</a>
          <a href="#privacy">Privacy</a>
        </nav>
        <div className="lp-footer-account">
          <h3>Account</h3>
          <button onClick={onSignIn}>Sign in</button>
          <button onClick={onRegister}>Create account</button>
        </div>
      </div>
      <div className="lp-footer-base">
        <small>© {new Date().getFullYear()} ProjectMind</small>
        <a href="#top">Back to top <ArrowUp size={15} aria-hidden="true" /></a>
      </div>
    </footer>
  </div>;
}
