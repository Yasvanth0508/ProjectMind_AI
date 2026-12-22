import React, { useState } from 'react';
import { Copy, Check, ThumbsUp, ThumbsDown, FileText, Share, RotateCw, MoreHorizontal } from 'lucide-react';
import { Message, UserProfile } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ChatMessageProps {
  message: Message;
  user: UserProfile;
  key?: string | number;
}

export function ChatMessage({ message, user }: ChatMessageProps) {
  const isUser = message.role === 'user';
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<'liked' | 'disliked' | null>(null);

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
      className={`group flex flex-col w-full py-6 transition-colors font-sans ${
        isUser ? 'items-end' : 'items-start'
      }`}
    >
      {/* Bubble / Content Container */}
      <div className={`flex flex-col w-full ${isUser ? 'items-end max-w-[70%]' : 'items-start w-full'}`}>
        
        {/* Text/Content Area */}
        <div 
          className={`text-[15px] leading-relaxed transition-all duration-150 ${
            isUser 
              ? 'w-fit max-w-full bg-[#2f2f2f] text-neutral-100 rounded-3xl px-5 py-2.5 shadow-sm text-left font-sans' 
              : 'w-full bg-transparent text-[#ececec] font-sans'
          }`}
        >
          {isUser ? (
            <p className="whitespace-pre-wrap select-text selection:bg-[#4f4f4f] font-normal">{message.content}</p>
          ) : (
            <div className="w-full text-[#ececec]">
              <MarkdownRenderer content={message.content} />
            </div>
          )}

          {/* Associated file attachments inside the content area */}
          {message.attachments && message.attachments.length > 0 && (
            <div className={`mt-3 pt-3 border-t border-neutral-800/40 flex flex-wrap gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}>
              {message.attachments.map((doc) => (
                <div 
                  key={doc.id}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-[#212121] border border-neutral-800 rounded-xl text-xs font-mono"
                >
                  <FileText className="size-3.5 text-neutral-400" />
                  <span className="text-neutral-200 text-[11px] font-medium truncate max-w-[150px]" title={doc.name}>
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
            className="flex items-center gap-3.5 mt-3 select-none text-[#a3a3a3] opacity-60 hover:opacity-100 transition-opacity"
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

            {/* Like */}
            <button
              onClick={() => setFeedback(feedback === 'liked' ? null : 'liked')}
              className={`p-1 rounded-lg transition-colors cursor-pointer ${feedback === 'liked' ? 'text-[#ececec] bg-neutral-800' : 'hover:text-[#ececec] hover:bg-neutral-800/40'}`}
              title="Good response"
            >
              <ThumbsUp className="size-4" />
            </button>

            {/* Dislike */}
            <button
              onClick={() => setFeedback(feedback === 'disliked' ? null : 'disliked')}
              className={`p-1 rounded-lg transition-colors cursor-pointer ${feedback === 'disliked' ? 'text-rose-400 bg-neutral-800' : 'hover:text-[#ececec] hover:bg-neutral-800/40'}`}
              title="Bad response"
            >
              <ThumbsDown className="size-4" />
            </button>

            {/* Share */}
            <button
              className="p-1 hover:text-[#ececec] hover:bg-neutral-800/40 rounded-lg transition-all cursor-pointer"
              title="Share"
            >
              <Share className="size-4" />
            </button>

            {/* Regenerate */}
            <button
              className="p-1 hover:text-[#ececec] hover:bg-neutral-800/40 rounded-lg transition-all cursor-pointer"
              title="Regenerate"
            >
              <RotateCw className="size-4" />
            </button>

            {/* More */}
            <button
              className="p-1 hover:text-[#ececec] hover:bg-neutral-800/40 rounded-lg transition-all cursor-pointer"
              title="More options"
            >
              <MoreHorizontal className="size-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
