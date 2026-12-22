import { LibraryContext } from './WorkspaceVisuals';
import { motion } from 'motion/react';
import { out } from './Mascot';
import React, { useState, useRef, useEffect } from 'react';
import { ArrowUp, Plus, Folder } from 'lucide-react';

interface ChatInputProps {
  onSendMessage: (text: string) => Promise<boolean>;
  onUpload: () => void;
  disabled?: boolean;
  projectName?: string;
  followUp?: boolean;
}

export function ChatInput({ onSendMessage, onUpload, projectName, followUp, disabled = false }: ChatInputProps) {
  const [text, setText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-resize textarea height as text content wraps
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
    }
  }, [text]);

  const handleSend = async () => {
    if (disabled) return;
    if (text.trim() && await onSendMessage(text.trim())) setText('');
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
  return <motion.div id="input" initial={{opacity:0,y:30}} animate={{opacity:1,y:0}} transition={{duration:.7,delay:1.2,ease:out}}>
    <textarea id="inputText" aria-label="Ask about your project PDFs" maxLength={4000} rows={1}
      ref={textareaRef} value={text} onChange={e => setText(e.target.value)} onKeyDown={handleKeyDown}
      disabled={disabled} placeholder={disabled ? 'Please wait…' : followUp ? 'Ask a follow-up…' : 'Ask ProjectMind anything about your PDFs…'} />
    {disabled && followUp && <span className="pm-placeholder">Ask a follow-up…</span>}
    <div className="irow">
      <button className="ibtn" onClick={onUpload} title="Upload a project PDF" disabled={disabled}><Plus size={20} /></button>
      {projectName && <span className="ichip"><Folder size={16} /><span className="truncate">{projectName}{rows && ` · ${rows.length} PDF${rows.length===1?'':'s'}`}</span></span>}
      <motion.button type="button" id="send" whileTap={{scale:.88}} transition={{duration:.12}} aria-label="Send message" onClick={handleSend}
        disabled={disabled || !text.trim()}><ArrowUp color="white" size={22} /></motion.button>
    </div>
  </motion.div>;
}
