import { useLanguage } from '../hooks/useLanguage';
import { API_ENDPOINTS } from '../config/api';
import { useState, useEffect, useRef, useMemo, useId } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { T } from '../config/motion';
import { useDialogA11y } from '../hooks/useDialogA11y';

// Monotonic ids for chat messages (generated in event handlers, never during render)
let messageSeq = 0;
const nextMessageId = (prefix) => {
  messageSeq += 1;
  return `${prefix}-${messageSeq}`;
};

// Lightweight, safe formatting helper for markdown-like AI responses
function FormattedMessage({ text }) {
  if (!text) return null;

  // Split into paragraphs / blocks
  const blocks = text.split(/\n\s*\n/);

  return (
    <div className="space-y-3 text-sm leading-relaxed text-text-primary">
      {blocks.map((block, bIdx) => {
        const trimmed = block.trim();
        if (!trimmed) return null;

        // Headings: ### Header or ## Header
        if (trimmed.startsWith('### ') || trimmed.startsWith('## ')) {
          const headingText = trimmed.replace(/^#{2,3}\s+/, '');
          return (
            <h4 key={bIdx} dir="auto" className="font-semibold text-accent-ink text-sm tracking-wide pt-1">
              {headingText}
            </h4>
          );
        }

        // Bullet lists (* or -)
        if (trimmed.startsWith('* ') || trimmed.startsWith('- ')) {
          const items = trimmed
            .split(/\n(?=\s*[*-]\s+)/)
            .map((line) => line.replace(/^\s*[*-]\s+/, '').trim())
            .filter(Boolean);
          return (
            <ul key={bIdx} className="space-y-1.5 pl-2">
              {items.map((item, iIdx) => (
                <li key={iIdx} dir="auto" className="flex items-start gap-2 text-text-primary/90">
                  <span className="text-accent-ink text-xs mt-1 shrink-0">●</span>
                  <span>{renderInlineFormatting(item)}</span>
                </li>
              ))}
            </ul>
          );
        }

        // Numbered lists (1. , 2. )
        if (/^\d+\.\s+/.test(trimmed)) {
          const items = trimmed
            .split(/\n(?=\s*\d+\.\s+)/)
            .map((line) => line.replace(/^\s*\d+\.\s+/, '').trim())
            .filter(Boolean);
          return (
            <ol key={bIdx} className="space-y-1.5 pl-2">
              {items.map((item, iIdx) => (
                <li key={iIdx} dir="auto" className="flex items-start gap-2 text-text-primary/90">
                  <span className="text-accent-ink font-mono text-xs mt-0.5 shrink-0">{iIdx + 1}.</span>
                  <span>{renderInlineFormatting(item)}</span>
                </li>
              ))}
            </ol>
          );
        }

        // Callout box (> or 💡 or 🔍)
        if (trimmed.startsWith('>') || trimmed.startsWith('💡') || trimmed.startsWith('🔍') || trimmed.startsWith('⚠️')) {
          const calloutText = trimmed.replace(/^>\s*/, '');
          return (
            <div key={bIdx} dir="auto" className="p-3 rounded-xl bg-accent/10 border border-accent/25 text-text-primary text-xs leading-relaxed my-2">
              {renderInlineFormatting(calloutText)}
            </div>
          );
        }

        // Standard paragraph
        return (
          <p key={bIdx} dir="auto" className="text-text-primary/90">
            {renderInlineFormatting(trimmed)}
          </p>
        );
      })}
    </div>
  );
}

// Inline formatting: **bold**, *italic*, `code`
function renderInlineFormatting(rawText) {
  if (!rawText) return '';

  // Tokenize by code snippets `code`, bold **text** and italic *text*
  const parts = rawText.split(/(`[^`]+`|\*\*[^*]+\*\*|\*(?![\s*])[^*\n]+?(?<!\s)\*)/g);

  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={idx} className="px-1.5 py-0.5 rounded bg-surface-raised text-accent-ink font-mono text-xs border border-border-dark">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-text-primary">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.length > 2 && part.startsWith('*') && part.endsWith('*')) {
      return (
        <em key={idx} className="italic text-text-primary">
          {part.slice(1, -1)}
        </em>
      );
    }
    return part;
  });
}

// The tutor's face: a small comic speech bubble
function TutorAvatar({ small = false }) {
  return (
    <span
      className={`${small ? 'w-5 h-5' : 'w-9 h-9'} shrink-0 rounded-full bg-[#FFD84D] border-2 border-[#1B1B1F] flex items-center justify-center text-[#1B1B1F]`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className={small ? 'w-3 h-3' : 'w-5 h-5'} fill="currentColor">
        <circle cx="8.5" cy="11" r="1.6" />
        <circle cx="15.5" cy="11" r="1.6" />
        <path d="M8.5 15.2c1.9 1.6 5.1 1.6 7 0" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      </svg>
    </span>
  );
}

const DEFAULT_SUGGESTIONS = [
  { labelKey: 'sugSimpler', icon: '💡', promptKey: 'sugSimplerPrompt' },
  { labelKey: 'sugExample', icon: '🌍', promptKey: 'sugExamplePrompt' },
  { labelKey: 'sugMisconceptions', icon: '⚠️', promptKey: 'sugMisconceptionsPrompt' },
  { labelKey: 'sugDepth', icon: '⚙️', promptKey: 'sugDepthPrompt' },
];

export default function PanelTutorDrawer({
  isOpen,
  onClose,
  onExited,
  topic,
  currentPanel,
  totalPanels = 3,
  sourceCitation,
  grounded = false,
  chatHistory,
  onChatHistoryChange,
}) {
  const { activeLang, t } = useLanguage();
  const panelNum = currentPanel?.panel_number || 1;
  const panelCaption = currentPanel?.caption || '';
  const panelImage = currentPanel?.image_url;
  const isRtl = activeLang?.code === 'ar' || activeLang?.code === 'ur';

  // Key messages by panel number so conversation persists when browsing between panels.
  // The parent may own the history so it survives the drawer being unmounted on close.
  const [localChatHistory, setLocalChatHistory] = useState({});
  const panelChatHistory = chatHistory ?? localChatHistory;
  const setPanelChatHistory = onChatHistoryChange ?? setLocalChatHistory;
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  // Last failed request: { panelNum, query, history, detail }
  const [failedRequest, setFailedRequest] = useState(null);

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const drawerRef = useRef(null);
  const titleId = useId();

  useDialogA11y(drawerRef, isOpen, onClose, inputRef);

  // Active messages for current panel (memoized with default initial greeting)
  const messages = useMemo(() => {
    const history = panelChatHistory[panelNum];
    if (history && history.length > 0) {
      return history;
    }
    return [{
      id: `welcome-${panelNum}`,
      role: 'assistant',
      content: `👋 **${t('tutorWelcome', { num: panelNum })}**\n\n${t('tutorFocusedOn', { caption: panelCaption })}\n\n${t('tutorIntro')}`,
      suggested_followups: [
        t('tutorFollowWhy'),
        t('tutorFollowExample'),
        t('tutorFollowAnalogy'),
      ],
      timestamp: null,
    }];
  }, [panelChatHistory, panelNum, panelCaption, t]);

  const activeError = failedRequest && failedRequest.panelNum === panelNum ? failedRequest : null;

  // Auto-scroll on new message
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, isLoading, isOpen, activeError]);

  // `retryRequest` re-sends a failed question without adding it to the chat a second time
  const handleSend = async (questionText, retryRequest = null) => {
    const query = (retryRequest?.query || questionText || input).trim();
    if (!query || isLoading) return;

    const requestPanelNum = retryRequest?.panelNum ?? panelNum;
    const requestCaption = retryRequest?.caption ?? panelCaption;
    let updatedMessages;

    if (retryRequest) {
      updatedMessages = retryRequest.history;
    } else {
      setInput('');
      const userMessage = {
        id: nextMessageId('user'),
        role: 'user',
        content: query,
        timestamp: null,
      };

      // Update state with user message immediately
      updatedMessages = [...messages, userMessage];
      setPanelChatHistory(prev => ({
        ...prev,
        [requestPanelNum]: updatedMessages,
      }));
    }

    setFailedRequest(null);
    setIsLoading(true);

    try {
      // Build conversation history for context
      const historyPayload = updatedMessages.slice(-6).map(m => ({
        role: m.role,
        content: m.content
      }));

      const res = await fetch(API_ENDPOINTS.ASK_PANEL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic,
          panel_number: requestPanelNum,
          panel_caption: requestCaption,
          question: query,
          conversation_history: historyPayload,
          target_language: activeLang?.name || 'English',
          target_code: activeLang?.code || 'en',
        }),
      });

      // On failure the backend answers 503 {"success": false, "error": "..."}
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        const error = new Error(data.error || data.detail || '');
        error.isServerError = true;
        throw error;
      }

      const tutorMessage = {
        id: nextMessageId('tutor'),
        role: 'assistant',
        content: data.answer || t('tutorEmptyAnswer'),
        suggested_followups: data.suggested_followups || [],
        timestamp: null,
      };

      setPanelChatHistory(prev => ({
        ...prev,
        [requestPanelNum]: [...updatedMessages, tutorMessage],
      }));
    } catch (err) {
      console.error('AskPanel error:', err);
      setFailedRequest({
        panelNum: requestPanelNum,
        caption: requestCaption,
        query,
        history: updatedMessages,
        detail: err?.isServerError ? err.message : '',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearHistory = () => {
    setFailedRequest(null);
    setPanelChatHistory(prev => ({
      ...prev,
      [panelNum]: [{
        id: nextMessageId(`welcome-${panelNum}`),
        role: 'assistant',
        content: `👋 **${t('tutorChatReset', { num: panelNum })}** ${t('tutorAskAnything', { caption: panelCaption })}`,
        suggested_followups: [
          t('sugSimpler'),
          t('sugExample'),
          t('sugMisconceptions'),
        ],
        timestamp: null,
      }]
    }));
  };

  return (
    <AnimatePresence onExitComplete={onExited}>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          {/* Backdrop Overlay */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={T.base}
            onClick={onClose}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm cursor-pointer"
          />

          {/* Slide-out Drawer Panel */}
          <motion.div
            ref={drawerRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={{ x: isRtl ? '-100%' : '100%' }}
            animate={{ x: 0 }}
            exit={{ x: isRtl ? '-100%' : '100%' }}
            transition={T.spring}
            className="relative z-10 w-full sm:w-[480px] md:w-[540px] max-w-full h-full bg-charcoal border-s border-border-dark shadow-2xl flex flex-col justify-between overflow-hidden outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            {/* ── Header: the panel being discussed ───────────────── */}
            <div className="shrink-0 border-b border-border-soft bg-surface/90 backdrop-blur-md p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <TutorAvatar />
                  <h3 id={titleId} className="font-semibold text-text-primary text-base truncate">{t('interactiveStepTutor')}</h3>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={handleClearHistory}
                    title={t('clearChatHistory')}
                    aria-label={t('clearChatHistory')}
                    className="p-2 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-raised transition-colors cursor-pointer"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
                    </svg>
                  </button>
                  <button
                    onClick={onClose}
                    className="p-2 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-raised transition-colors cursor-pointer"
                    title={t('close')}
                    aria-label={t('close')}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>

              <motion.div
                key={panelNum}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={T.base}
                className="flex items-center gap-3 rounded-2xl bg-charcoal/70 border border-border-soft p-2.5 pe-4"
              >
                {panelImage && (
                  <div className="w-14 h-14 rounded-xl overflow-hidden border-2 border-[#1B1B1F] shrink-0 bg-surface -rotate-2 shadow-card">
                    <img src={panelImage} alt={t('stepLabel', { num: panelNum })} className="w-full h-full object-cover" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="shrink-0 whitespace-nowrap text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-accent/20 text-accent-ink border border-accent/40">
                      {t('panelOf', { current: panelNum, total: totalPanels })}
                    </span>
                    {grounded && sourceCitation?.url && (
                      <a
                        href={sourceCitation.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-text-muted hover:text-accent-ink underline transition-colors"
                        title={sourceCitation.title || t('sourceLink')}
                      >
                        {t('sourceLink')} ↗
                      </a>
                    )}
                  </div>
                  <p dir="auto" className="mt-1 text-text-primary/90 font-fraunces text-sm leading-snug line-clamp-2">
                    {panelCaption}
                  </p>
                  <p className="text-xs text-text-muted truncate">{topic}</p>
                </div>
              </motion.div>
            </div>

            {/* ── Chat Messages Container ───────────────────────────── */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {messages.map((msg) => {
                const isAssistant = msg.role === 'assistant';

                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={T.base}
                    className={`flex flex-col ${isAssistant ? 'items-start' : 'items-end'}`}
                  >
                    {/* Message Bubble */}
                    <div
                      className={`max-w-[90%] sm:max-w-[85%] rounded-2xl p-4 shadow-sm ${
                        isAssistant
                          ? 'rounded-ss-md bg-surface border border-border-soft text-text-primary'
                          : 'rounded-se-md bg-accent/15 border border-accent/40 text-text-primary'
                      }`}
                    >
                      {/* Avatar & Label Header */}
                      <div className="flex items-center gap-2 mb-2">
                        {isAssistant ? (
                          <>
                            <TutorAvatar small />
                            <span className="text-xs font-semibold text-accent-ink tracking-wide">
                              {t('aiTutor')}
                            </span>
                          </>
                        ) : (
                          <span className="text-xs font-semibold text-accent-ink ms-auto">
                            {t('you')}
                          </span>
                        )}
                      </div>

                      {/* Content */}
                      <FormattedMessage text={msg.content} />
                    </div>

                    {/* Dynamic Follow-Up Suggestions (if provided by assistant) */}
                    {isAssistant && msg.suggested_followups && msg.suggested_followups.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5 max-w-[90%] ps-2">
                        {msg.suggested_followups.map((followup, fIdx) => (
                          <button
                            key={fIdx}
                            onClick={() => handleSend(followup)}
                            disabled={isLoading}
                            className="text-start text-xs px-2.5 py-1 rounded-full bg-surface-raised hover:bg-accent/15 border border-border-dark hover:border-accent/40 text-text-muted hover:text-accent-ink transition-all cursor-pointer shadow-sm flex items-center gap-1.5 group"
                          >
                            <svg viewBox="0 0 20 20" fill="currentColor" className="w-3 h-3 text-accent-ink shrink-0 rtl:-scale-x-100" aria-hidden="true"><path d="M3.5 10a.75.75 0 01.75-.75h9.69l-3.22-3.22a.75.75 0 111.06-1.06l4.5 4.5a.75.75 0 010 1.06l-4.5 4.5a.75.75 0 11-1.06-1.06l3.22-3.22H4.25A.75.75 0 013.5 10z" /></svg>
                            <span dir="auto">{followup}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </motion.div>
                );
              })}

              {/* Typing / Thinking Indicator */}
              {isLoading && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  role="status"
                  className="flex items-center gap-2 p-3.5 rounded-2xl rounded-ss-md bg-surface border border-border-soft w-fit shadow-sm"
                >
                  <TutorAvatar small />
                  <div className="flex items-center gap-1.5 px-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-1.5 h-1.5 rounded-full bg-accent animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-1.5 h-1.5 rounded-full bg-accent animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                  <span className="text-xs text-text-muted font-medium">{t('tutorThinking')}</span>
                </motion.div>
              )}

              {/* Inline error with retry (backend answers 503 when the tutor is unavailable) */}
              {activeError && !isLoading && (
                <motion.div
                  role="alert"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex flex-col gap-2 p-3.5 rounded-2xl bg-red-500/10 border border-red-400/30 text-xs text-text-primary max-w-[90%]"
                >
                  <span className="font-semibold text-red-300">⚠️ {t('tutorError')}</span>
                  {activeError.detail && (
                    <span dir="auto" className="text-text-muted break-words">{activeError.detail}</span>
                  )}
                  <button
                    onClick={() => handleSend(null, activeError)}
                    className="self-start px-3 py-1 rounded-full border border-red-400/40 hover:border-accent text-text-primary hover:text-accent-ink font-semibold transition-colors cursor-pointer"
                  >
                    {t('retry')}
                  </button>
                </motion.div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* ── Quick questions: one row that scrolls sideways ───── */}
            <div className="border-t border-border-soft bg-surface/95 pt-3">
              <p className="text-xs uppercase font-semibold text-text-muted tracking-wider mb-2 px-4 sm:px-5">
                {t('suggestedInquiries')}
              </p>
              <div className="flex gap-2 overflow-x-auto px-4 sm:px-5 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {DEFAULT_SUGGESTIONS.map((sug, sIdx) => (
                  <button
                    key={sIdx}
                    onClick={() => handleSend(t(sug.promptKey))}
                    disabled={isLoading}
                    className="shrink-0 whitespace-nowrap text-xs px-3 py-2 rounded-xl bg-surface-raised hover:bg-accent/15 border border-border-dark hover:border-accent/40 text-text-primary hover:text-accent-ink font-medium transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <span aria-hidden="true">{sug.icon}</span>
                    <span>{t(sug.labelKey)}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* ── Bottom Input Bar ──────────────────────────────────── */}
            <div className="p-3 sm:p-4 border-t border-border-soft bg-surface">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                className="flex items-end gap-2"
              >
                <textarea
                  ref={inputRef}
                  rows={1}
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    e.target.style.height = 'auto';
                    e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      handleSend();
                    }
                  }}
                  placeholder={t('typeQuestionPlaceholder')}
                  aria-label={t('typeQuestionPlaceholder')}
                  disabled={isLoading}
                  className="flex-1 resize-none ps-4 pe-4 py-3 rounded-2xl bg-surface-raised border border-border-dark focus:border-accent/60 text-text-primary placeholder:text-text-muted/60 text-sm leading-relaxed focus:outline-none transition-colors max-h-36"
                />

                <motion.button
                  type="submit"
                  disabled={!input.trim() || isLoading}
                  whileTap={{ scale: 0.92 }}
                  className="h-11 w-11 sm:w-auto sm:px-4 rounded-2xl bg-accent disabled:opacity-40 disabled:cursor-not-allowed text-on-accent font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer shadow-sm shrink-0"
                  title={t('sendQuestion')}
                  aria-label={t('send')}
                >
                  <span className="hidden sm:inline">{t('send')}</span>
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 rtl:-scale-x-100" aria-hidden="true">
                    <path d="M3.105 2.289a.75.75 0 00-.826.95l1.414 4.925A1.5 1.5 0 005.135 9.25h6.115a.75.75 0 010 1.5H5.135a1.5 1.5 0 00-1.442 1.086l-1.414 4.926a.75.75 0 00.826.95 28.896 28.896 0 0015.293-7.154.75.75 0 000-1.115A28.897 28.897 0 003.105 2.289z" />
                  </svg>
                </motion.button>
              </form>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
