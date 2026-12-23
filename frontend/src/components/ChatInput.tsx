import { LibraryContext } from './WorkspaceVisuals';
import { motion } from 'motion/react';
import { out, answerModes, type Mode } from './Mascot';
import React, { useState, useRef, useLayoutEffect } from 'react';
import { ArrowUp, Plus, Folder } from 'lucide-react';

interface ChatInputProps {
  onSendMessage: (text: string) => Promise<boolean>;
  onUpload: () => void;
  onPasteSource: (source: File | string) => void;
  disabled?: boolean;
  projectName?: string;
  followUp?: boolean;
  mode: Mode;
  setMode: (mode: Mode) => void;
}

const LINE = 24;
const MAX_HEIGHT = LINE * 2 + 12; // two lines plus vertical padding

export function ChatInput({ onSendMessage, onUpload, onPasteSource, projectName, followUp, mode, setMode, disabled = false }: ChatInputProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Grow with the text up to two lines, then scroll; shrinks back to one line once the text is sent.
  useLayoutEffect(() => {
    const field = textareaRef.current;
    if (!field) return;
    field.style.height = '36px';
    if (!field.value) return;
    field.style.height = `${Math.min(field.scrollHeight, MAX_HEIGHT)}px`;
  }, [text, sending]);

  const handleSend = async () => {
    if (disabled || sending || !text.trim()) return;
    setSending(true);
    try {
      if (await onSendMessage(text.trim())) setText('');
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (disabled) return;
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const {rows} = React.useContext(LibraryContext);
  return <motion.div id="input" className="pm-compose" initial={{opacity:0,y:30}} animate={{opacity:1,y:0}} transition={{duration:.35,delay:.1,ease:out}}>
    <button className="ibtn" onClick={onUpload} title="Add a file or website" aria-label="Add a file or website" disabled={disabled}><Plus size={18} /></button>
    <div className="pm-compose-field">
      <textarea id="inputText" aria-label="Ask about your project sources" maxLength={4000} rows={1}
        onPaste={event => {
          const file = event.clipboardData.files[0];
          const url = event.clipboardData.getData('text/plain').trim();
          if (file?.type.startsWith('image/') || (!text && /^https?:\/\/\S+$/i.test(url))) {
            event.preventDefault();
            onPasteSource(file ?? url);
          }
        }}
        ref={textareaRef} value={sending ? '' : text} onChange={e => setText(e.target.value)} onKeyDown={handleKeyDown}
        disabled={disabled || sending} placeholder={disabled ? 'Please wait…' : followUp ? 'Ask a follow-up…' : 'Ask ProjectMind about your sources…'} />
    </div>
    {projectName && <span className="ichip" title={projectName}><Folder size={14} /><span className="truncate">{projectName}{rows && ` · ${rows.length} source${rows.length===1?'':'s'}`}</span></span>}
    {followUp && <select aria-label="Answer mode" className={`pm-answer-mode ${mode}`} value={mode}
      disabled={disabled || sending} onChange={event => setMode(event.target.value as Mode)}>
      {answerModes.map(({id, label}) => <option key={id} value={id}>{label}</option>)}
    </select>}
    <motion.button type="button" id="send" whileTap={{scale:.88}} transition={{duration:.12}} aria-label="Send message" onClick={handleSend}
      disabled={disabled || sending || !text.trim()}><ArrowUp color="white" size={20} /></motion.button>
  </motion.div>;
}
