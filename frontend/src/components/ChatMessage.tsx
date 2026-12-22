import { useState } from 'react';
import { Copy, Check, FileText } from 'lucide-react';
import { Message } from '../types';
import { StreamingText } from './WorkspaceVisuals';

interface ChatMessageProps {
  message: Message;
  streaming?: boolean;
  key?: string | number;
}

export function ChatMessage({ message, streaming }: ChatMessageProps) {
  const isUser = message.role === 'user';
  const [copied, setCopied] = useState(false);

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.warn("Could not copy message body", err);
    }
  };

  return (
    <div
      id={`msg-container-${message.id}`}
      className={isUser ? 'ububble' : 'pm-reply group'}
    >
      <div>
        <div>
          {isUser ? <p className="whitespace-pre-wrap select-text">{message.content}</p> :
            <StreamingText content={message.content} streaming={streaming} />}

          {/* Associated file attachments inside the content area */}
          {message.attachments && message.attachments.length > 0 && (
            <div className={`mt-3 pt-3 border-t border-neutral-800/40 flex flex-wrap gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}>
              {message.attachments.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#212121] border border-neutral-800 rounded-xl text-xs font-mono"
                >
                  <FileText className="size-3.5 text-pm-muted" />
                  <span className="text-pm-text-primary text-[11px] font-medium truncate max-w-[150px]" title={doc.name}>
                    {doc.name}
                  </span>
                  <span className="text-[9px] text-[#a3a3a3]">({doc.size})</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Actions Row for Assistant messages */}
        {!isUser && (
          <div
            className="pm-copy"
          >
            {/* Copy button */}
            <button
              onClick={handleCopyMessage}
              className="p-1 hover:text-[#ececec] hover:bg-neutral-800/40 rounded-lg transition-all cursor-pointer"
              title="Copy message"
            >
              {copied ? (
                <Check className="size-4 text-emerald-400" />
              ) : (
                <Copy className="size-4" />
              )}
            </button>

          </div>
        )}
      </div>
    </div>
  );
}
