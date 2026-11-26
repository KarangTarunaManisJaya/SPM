import React, { useEffect, useRef, useState } from 'react';
import { Bot, MessageSquare, RotateCcw, Send, X } from 'lucide-react';
import { api } from '../../lib/api';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  sources?: string[];
}

interface PortalChatbotWidgetProps {
  memberName: string;
  departmentName: string;
}

const QUICK_QUESTIONS = [
  'Apa pokok isi AD/ART SPM Farmasi?',
  'Bagaimana prosedur klaim santunan & cek iuran?',
  'Aturan upah lembur hari libur nasional & PKB?',
  'Cara mengajukan pengaduan atau konsultasi advokasi?',
];

function buildWelcomeMessage(memberName: string, departmentName: string): ChatMessage {
  return {
    id: 'welcome',
    role: 'model',
    text: `Halo ${memberName} (${departmentName}). Saya Asisten Pengetahuan SPM Farmasi. Tanyakan seputar AD/ART, prosedur klaim santunan & iuran anggota, atau peraturan ketenagakerjaan berdasarkan basis data resmi organisasi.`,
    sources: ['Basis Data Pengetahuan SPM'],
  };
}

export const PortalChatbotWidget: React.FC<PortalChatbotWidgetProps> = ({
  memberName,
  departmentName,
}) => {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    buildWelcomeMessage(memberName, departmentName),
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) => (m.id === 'welcome' ? buildWelcomeMessage(memberName, departmentName) : m))
    );
  }, [memberName, departmentName]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, open]);

  const sendMessage = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    setError('');
    const userMsgId = `u-${Date.now()}`;
    const userMsg: ChatMessage = {
      id: userMsgId,
      role: 'user',
      text: trimmed,
    };

    const historyPayload = messages
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await api.askPortalChatbot({
        message: trimmed,
        history: historyPayload,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'model',
          text: res.reply,
          sources: res.sources,
        },
      ]);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== userMsgId));
      setInput((curr) => curr || trimmed);
      setError(err instanceof Error ? err.message : 'Gagal memperoleh jawaban dari Asisten SPM.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleReset = () => {
    setError('');
    setMessages([buildWelcomeMessage(memberName, departmentName)]);
  };

  return (
    <div className="no-print fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {open && (
        <div className="mb-3 flex h-[540px] max-h-[80vh] w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl sm:w-[400px]">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-4 py-3 text-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-800 text-white">
                <Bot className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold">Asisten Pengetahuan SPM</h2>
                <p className="truncate text-[11px] text-slate-300">AD/ART · Klaim Iuran · Ketenagakerjaan</p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleReset}
                title="Mulai percakapan baru"
                className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                title="Tutup Asisten"
                className="rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50/70 p-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                    msg.role === 'user'
                      ? 'bg-blue-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-800 shadow-2xs'
                  }`}
                >
                  {msg.text}
                </div>
                {msg.role === 'model' && msg.sources && msg.sources.length > 0 && (
                  <p className="mt-1 px-1 text-[10px] text-slate-400">
                    Sumber: {msg.sources.join(' · ')}
                  </p>
                )}
              </div>
            ))}

            {messages.length === 1 && !loading && (
              <div className="space-y-1.5 pt-1">
                <p className="text-[11px] font-semibold text-slate-500">Pertanyaan Cepat:</p>
                <div className="flex flex-col gap-1.5">
                  {QUICK_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => sendMessage(q)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs font-medium text-blue-900 transition-colors hover:border-blue-300 hover:bg-blue-50"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {loading && (
              <div className="flex items-start">
                <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-500">
                  Menelusuri basis data AD/ART & ketenagakerjaan SPM...
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            <div ref={endRef} />
          </div>

          {/* Input */}
          <form onSubmit={handleSubmit} className="border-t border-slate-200 bg-white p-3">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={input}
                disabled={loading}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Tulis pertanyaan seputar AD/ART, iuran, atau PKB..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-900 focus:outline-hidden disabled:bg-slate-50"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Kirim pertanyaan"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-900 text-white transition-colors hover:bg-blue-950 disabled:bg-slate-300"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Launcher */}
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="inline-flex items-center gap-2 rounded-xl bg-blue-900 px-4 py-3 text-xs font-semibold text-white shadow-lg transition-colors hover:bg-blue-950"
        aria-label={open ? 'Tutup Chatbot Asisten SPM' : 'Buka Chatbot Asisten SPM'}
      >
        {open ? <X className="h-4 w-4" /> : <MessageSquare className="h-4 w-4" />}
        <span>{open ? 'Tutup Asisten' : 'Asisten AI SPM'}</span>
      </button>
    </div>
  );
};
