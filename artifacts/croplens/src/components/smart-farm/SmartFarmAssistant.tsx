import { useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import { smartFarmClient } from '@/lib/smart-farm-client';

interface SmartFarmAssistantProps {
  farmContext: Record<string, any>;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

const FARMER_QUICK_QUESTIONS = [
  'Which crop suits my soil and water availability best this season?',
  'Should I irrigate today based on my crop stage and weather forecast?',
  'What should I do next in my current crop stage?',
  'How can I improve my soil fertility organically based on my soil test?',
  'How much fertilizer or compost is appropriate right now?',
  'How do I reduce cultivation costs and lower my break-even price?',
  'What weather risks should I prepare for this week?',
  'When should I plan harvesting and post-harvest storage?',
];

export function SmartFarmAssistant({ farmContext }: SmartFarmAssistantProps) {
  const { language, t } = useI18n();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendQuestion = async (rawQuestion: string) => {
    const q = rawQuestion.trim();
    if (!q || loading) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: q,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);
    setError(null);

    try {
      const res = await smartFarmClient.askAssistant({
        question: q,
        language,
        farmContext,
        history: nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          timestamp: res.generatedAt || new Date().toISOString(),
        },
      ]);
    } catch (err: any) {
      setError(err?.message || 'Unable to reach Krishi Smart Farm AI right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              {t('sf.ai.eyebrow' as never) || 'Module 15 · Dedicated Farm Decision Advisor'}
            </div>
            <h2 className="mt-0.5 flex items-center gap-2 text-xl font-bold text-stone-900">
              <Sparkles className="h-5 w-5 text-emerald-700" />
              KRISHI SMART FARM AI
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              Grounded in your live farm profile, crop calendar, soil report, Open-Meteo forecast, Sentinel-2 NDVI, inventory, and expenses. Responds in your selected app language.
            </p>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              className="inline-flex items-center gap-1 rounded-xl border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear Chat
            </button>
          )}
        </div>

        {/* Source Transparency Legend */}
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-xs text-stone-600">
          <span className="inline-flex items-center gap-1 font-semibold text-stone-800">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" /> Evidence Standard:
          </span>
          <span>Distinguishes Actual Measurements</span>
          <span>·</span>
          <span>User-Entered Farm Info</span>
          <span>·</span>
          <span>AI Agronomic Estimates</span>
          <span>·</span>
          <span>Never invents missing soil/sensor readings</span>
        </div>

        {/* 8 Quick Farmer Questions */}
        <div className="mt-4">
          <div className="text-xs font-semibold text-stone-500 mb-2">Common Farm Questions</div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {FARMER_QUICK_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => void sendQuestion(q)}
                className="rounded-xl border border-stone-200 bg-white px-3.5 py-2 text-left text-xs font-medium text-stone-700 transition-colors hover:border-emerald-600/50 hover:bg-emerald-50/40 disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Conversation Thread */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="max-h-[460px] min-h-[200px] space-y-3 overflow-y-auto pr-1">
          {messages.length === 0 ? (
            <div className="rounded-xl border border-stone-100 bg-stone-50 p-5 text-center text-sm text-stone-600">
              Ask any question about your crops, irrigation schedule, soil fertility, weather risks, or farm budget.
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-emerald-700 text-white'
                      : 'border border-stone-200 bg-stone-50 text-stone-800'
                  }`}
                >
                  {m.role === 'assistant' && (
                    <div className="mb-1 text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                      Krishi Smart Farm AI
                    </div>
                  )}
                  {m.text}
                </div>
              </div>
            ))
          )}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-stone-500">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-700" />
              Analyzing your farm records &amp; preparing grounded advice...
            </div>
          )}
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendQuestion(input);
          }}
          className="flex items-center gap-2 border-t border-stone-100 pt-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Krishi Smart Farm AI about your crops, soil, irrigation, or farm economics..."
            className="flex-1 rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            <Send className="h-4 w-4" /> Ask
          </button>
        </form>
      </section>
    </div>
  );
}
