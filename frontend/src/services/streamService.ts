import type { Mode } from '../components/Mascot';
import { request } from '../api/client';
import { Source } from '../types';

export async function submitStreamChat(question: string, projectId: string, chatId: string,
  turnId: string, mode: Mode, signal: AbortSignal, onText: (text: string) => void) {
  const response = await request('/stream-chat', {
    method: 'POST',
    signal: AbortSignal.any([signal, AbortSignal.timeout(300000)]),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, mode, project_id: projectId, chat_id: chatId, turn_id: turnId }),
  });
  if (!response.body || !response.headers.get('content-type')?.startsWith('application/x-ndjson')) {
    throw new Error('Invalid chat stream.');
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  let answer = '';
  let sources: Source[] = [];
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) throw new Error('Reply interrupted. Retry this turn.');
      buffer += value;
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.trim()) continue;
        const event = JSON.parse(line);
        if (event.type === 'error') throw new Error(event.message);
        if (event.type === 'text') {
          answer += event.text;
          onText(answer);
        }
        if (event.type === 'sources') sources = event.sources;
        if (event.type === 'complete' && event.id && event.content?.trim()) {
          return { id: String(event.id), content: String(event.content), sources };
        }
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
