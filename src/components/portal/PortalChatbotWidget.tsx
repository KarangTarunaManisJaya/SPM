import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bot,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';

interface SuggestedAction {
  label: string;
  tab: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  time: string;
  sources?: string[];
  checkedSteps?: string[];
  suggestedActions?: SuggestedAction[];
  followUpSuggestions?: string[];
}

interface PortalChatbotWidgetProps {
  memberName: string;
  departmentName: string;
  currentTab?: string;
  onNavigateTab?: (tab: string) => void;
}

const QUICK_QUESTIONS = [
  'Tolong cek status iuran & pengaduan saya saat ini',
  'Kalau lembur atau tunjangan shift tidak sesuai, langkah solusinya apa?',
  'Bagaimana cara klaim santunan rawat inap / dana solidaritas?',
  'Apakah ada voting aktif atau agenda kegiatan terdekat?',
];

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function buildWelcomeMessage(memberName: string, departmentName: string): ChatMessage {
  const firstName = memberName.trim().split(/\s+/)[0] || memberName;
  return {
    id: 'welcome',
    role: 'model',
    time: nowTimeLabel(),
    text: `Halo ${firstName}! Saya Sahabat SPM (${departmentName}).\n\nCeritakan saja kendala kerja, pertanyaan soal PKB/AD-ART, iuran, santunan, atau layanan portal—saya akan cek langsung data sistem Anda dan bantu carikan solusi langkah demi langkah.`,
    sources: ['Terhubung ke Data Live Portal SPM'],
  };
}

function renderInlineBold(text: string): React.ReactNode {
  const segments = text.split(/(\*\*[^*]+\*\*)/g);
  return segments.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function renderFormattedReply(text: string): React.ReactNode {
  const lines = text.split('\n');
  const elements: React.ReactNode[] = [];
  let listItems: { ordered: boolean; content: string; num?: string }[] = [];
  let listKey = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    const isOrdered = listItems[0].ordered;
    const itemsCopy = [...listItems];
    listItems = [];
    listKey += 1;

    if (isOrdered) {
      elements.push(
        <ol key={`ol-${listKey}`} className="my-1.5 list-decimal space-y-1 pl-4">
          {itemsCopy.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInlineBold(item.content)}
            </li>
          ))}
        </ol>
      );
    } else {
      elements.push(
        <ul key={`ul-${listKey}`} className="my-1.5 list-disc space-y-1 pl-4">
          {itemsCopy.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInlineBold(item.content)}
            </li>
          ))}
        </ul>
      );
    }
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      return;
    }

    const orderedMatch = line.match(/^(\d+)\.\s+(.*)$/);
    if (orderedMatch) {
      if (listItems.length > 0 && !listItems[0].ordered) flushList();
      listItems.push({ ordered: true, num: orderedMatch[1], content: orderedMatch[2] });
      return;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      if (listItems.length > 0 && listItems[0].ordered) flushList();
      listItems.push({ ordered: false, content: bulletMatch[1] });
      return;
    }

    flushList();
    elements.push(
      <p key={`p-${idx}`} className="leading-relaxed not-first:mt-1.5">
        {renderInlineBold(line)}
      </p>
    );
  });

  flushList();
  return elements;
}

export const PortalChatbotWidget: React.FC<PortalChatbotWidgetProps> = ({
  memberName,
  departmentName,
  currentTab,
  onNavigateTab,
}) => {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    buildWelcomeMessage(memberName, departmentName),
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState('Memahami pertanyaan Anda...');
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
  }, [messages, loading, loadingStatus, open]);

  const sendMessage = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || loading) return;

    setError('');
    const userMsgId = `u-${Date.now()}`;
    const userMsg: ChatMessage = {
      id: userMsgId,
      role: 'user',
      text: trimmed,
      time: nowTimeLabel(),
    };

    const historyPayload = messages
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);
    setLoadingStatus('Memahami pertanyaan & memeriksa sistem...');

    try {
      const res = await api.askPortalChatbotStream(
        {
          message: trimmed,
          history: historyPayload,
          currentTab,
        },
        (step) => setLoadingStatus(step)
      );
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'model',
          text: res.reply,
          time: nowTimeLabel(),
          sources: res.sources,
          checkedSteps: res.checkedSteps,
          suggestedActions: res.suggestedActions,
          followUpSuggestions: res.followUpSuggestions,
        },
      ]);
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== userMsgId));
      setInput((curr) => curr || trimmed);
      setError(err instanceof Error ? err.message : 'Gagal memperoleh jawaban dari Sahabat SPM.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(input);
    }
  };

  const handleReset = () => {
    setError('');
    setMessages([buildWelcomeMessage(memberName, departmentName)]);
  };

  return (
    <div className="no-print fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {open && (
        <div className="mb-3 flex h-[560px] max-h-[82vh] w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl sm:w-[420px]">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-4 py-3 text-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-800 text-white">
                <Bot className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold">Sahabat AI · SPM Farmasi</h2>
                <p className="truncate text-[11px] text-slate-300">
                  Konsultasi Cerdas · Sinkron Data Live Sistem
                </p>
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
          <div className="flex-1 space-y-3.5 overflow-y-auto bg-slate-50/80 p-4">
            {messages.map((msg, idx) => {
              const isLatestModel =
                msg.role === 'model' && idx === messages.length - 1 && !loading;
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-xs ${
                      msg.role === 'user'
                        ? 'bg-blue-900 text-white whitespace-pre-line leading-relaxed'
                        : 'border border-slate-200 bg-white text-slate-700 shadow-2xs'
                    }`}
                  >
                    {msg.role === 'user' ? msg.text : renderFormattedReply(msg.text)}
                  </div>

                  {msg.role === 'model' && (
                    <div className="mt-1.5 max-w-[90%] space-y-2">
                      {msg.suggestedActions && msg.suggestedActions.length > 0 && onNavigateTab && (
                        <div className="flex flex-wrap gap-1.5">
                          {msg.suggestedActions.map((act) => (
                            <button
                              key={`${msg.id}-${act.tab}-${act.label}`}
                              type="button"
                              onClick={() => onNavigateTab(act.tab)}
                              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-900 transition-colors hover:bg-blue-100"
                            >
                              <span>{act.label}</span>
                              <ArrowUpRight className="h-3 w-3" />
                            </button>
                          ))}
                        </div>
                      )}

                      {isLatestModel &&
                        msg.followUpSuggestions &&
                        msg.followUpSuggestions.length > 0 && (
                          <div className="space-y-1 pt-0.5">
                            <p className="text-[10px] font-semibold text-slate-400">
                              Lanjutkan obrolan:
                            </p>
                            <div className="flex flex-col gap-1">
                              {msg.followUpSuggestions.map((q) => (
                                <button
                                  key={q}
                                  type="button"
                                  onClick={() => sendMessage(q)}
                                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-900"
                                >
                                  {q}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                      <p className="px-0.5 text-[10px] text-slate-400">
                        {msg.time}
                        {msg.sources && msg.sources.length > 0
                          ? ` · ${msg.sources.join(' · ')}`
                          : ''}
                      </p>
                    </div>
                  )}

                  {msg.role === 'user' && (
                    <p className="mt-1 px-1 text-[10px] text-slate-400">{msg.time}</p>
                  )}
                </div>
              );
            })}

            {messages.length === 1 && !loading && (
              <div className="space-y-1.5 pt-1">
                <p className="text-[11px] font-semibold text-slate-500">
                  Topik yang sering ditanyakan anggota:
                </p>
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
                <div className="max-w-[90%] rounded-xl border border-blue-200 bg-white px-3.5 py-2.5 text-xs text-slate-700 shadow-2xs">
                  <div className="flex items-center gap-2 font-medium text-blue-900">
                    <Sparkles className="h-3.5 w-3.5 shrink-0 animate-pulse" />
                    <span>{loadingStatus}</span>
                  </div>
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
            <div className="flex items-end gap-2">
              <textarea
                rows={1}
                value={input}
                disabled={loading}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ceritakan kendala atau tanya apa saja..."
                className="max-h-24 min-h-[38px] flex-1 resize-none rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-blue-900 focus:outline-hidden disabled:bg-slate-50"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label="Kirim pertanyaan"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-900 text-white transition-colors hover:bg-blue-950 disabled:bg-slate-300"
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
        <span>{open ? 'Tutup Asisten' : 'Sahabat AI SPM'}</span>
      </button>
    </div>
  );
};
