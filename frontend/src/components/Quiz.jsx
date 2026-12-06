import { API_ENDPOINTS } from '../config/api';
import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { T } from '../config/motion';
import { useLanguage } from '../hooks/useLanguage';
import StatusScreen from './ui/StatusScreen';

// Each question card turns in like a page, hinged on its leading edge
const cardVariants = {
  initial: { opacity: 0, rotateY: -28, x: 30 },
  animate: { opacity: 1, rotateY: 0, x: 0, transition: T.slow },
  exit:    { opacity: 0, rotateY: 22, x: -30, transition: T.exit },
};
const shake = { x: [0, -9, 9, -6, 6, -2, 0], transition: { duration: 0.45 } };
const pop = { scale: [1, 1.04, 1], transition: T.pop };

const QUIZ_UI_TEXT = {
  en: {
    backToComic: 'Back to comic',
    question: 'Question',
    of: 'of',
    yourScore: 'Your score',
    perfect: "Perfect — you've got this.",
    solid: 'Solid grasp, one gap to close.',
    review: 'Worth another pass through the comic.',
    nextQuestion: 'Next question →',
    seeResults: 'See results',
    explainAnother: 'Explain another topic',
    preparingQuiz: 'Preparing your quiz...',
    translatingQuiz: 'Translating quiz...',
    couldntGenerate: "Couldn't generate a quiz right now.",
    noQuestions: 'No quiz questions available for this topic.',
    retry: "Try again",
    retake: "Retake quiz",
    correct: "Correct!",
    notQuite: "Not quite",
    yourAnswers: "Your answers",
    keyHint: "Tip: press 1–4 to answer, Enter to continue",
    correctAnswer: "Answer",
  },
  es: {
    backToComic: 'Volver al cómic',
    question: 'Pregunta',
    of: 'de',
    yourScore: 'Tu puntuación',
    perfect: '¡Perfecto! Dominas este tema.',
    solid: 'Buen entendimiento, casi perfecto.',
    review: 'Vale la pena repasar el cómic.',
    nextQuestion: 'Siguiente pregunta →',
    seeResults: 'Ver resultados',
    explainAnother: 'Explicar otro tema',
    preparingQuiz: 'Preparando tu cuestionario...',
    translatingQuiz: 'Traduciendo cuestionario...',
    couldntGenerate: 'No se pudo generar el cuestionario.',
    noQuestions: 'No hay preguntas disponibles para este tema.',
    retry: "Intentar de nuevo",
    retake: "Repetir cuestionario",
    correct: "¡Correcto!",
    notQuite: "Casi",
    yourAnswers: "Tus respuestas",
    keyHint: "Consejo: pulsa 1–4 para responder y Enter para seguir",
    correctAnswer: "Respuesta",
  },
  fr: {
    backToComic: 'Retour à la BD',
    question: 'Question',
    of: 'sur',
    yourScore: 'Votre score',
    perfect: 'Parfait — vous maîtrisez le sujet.',
    solid: 'Très bonne compréhension.',
    review: 'Une relecture de la BD serait utile.',
    nextQuestion: 'Question suivante →',
    seeResults: 'Voir les résultats',
    explainAnother: 'Expliquer un autre sujet',
    preparingQuiz: 'Préparation du quiz...',
    translatingQuiz: 'Traduction du quiz...',
    couldntGenerate: 'Impossible de générer le quiz.',
    noQuestions: 'Aucune question disponible pour ce sujet.',
    retry: "Réessayer",
    retake: "Refaire le quiz",
    correct: "Correct !",
    notQuite: "Pas tout à fait",
    yourAnswers: "Vos réponses",
    keyHint: "Astuce : 1–4 pour répondre, Entrée pour continuer",
    correctAnswer: "Réponse",
  },
  de: {
    backToComic: 'Zurück zum Comic',
    question: 'Frage',
    of: 'von',
    yourScore: 'Dein Punktestand',
    perfect: 'Perfekt — du hast es voll verstanden.',
    solid: 'Solides Verständnis, fast perfekt.',
    review: 'Lies den Comic am besten noch einmal.',
    nextQuestion: 'Nächste Frage →',
    seeResults: 'Ergebnisse anzeigen',
    explainAnother: 'Anderes Thema erklären',
    preparingQuiz: 'Quiz wird vorbereitet...',
    translatingQuiz: 'Quiz wird übersetzt...',
    couldntGenerate: 'Quiz konnte nicht erstellt werden.',
    noQuestions: 'Keine Fragen verfügbar.',
    retry: "Erneut versuchen",
    retake: "Quiz wiederholen",
    correct: "Richtig!",
    notQuite: "Nicht ganz",
    yourAnswers: "Deine Antworten",
    keyHint: "Tipp: 1–4 zum Antworten, Enter zum Weitermachen",
    correctAnswer: "Antwort",
  },
  hi: {
    backToComic: 'कॉमिक पर वापस जाएं',
    question: 'प्रश्न',
    of: 'का',
    yourScore: 'आपका स्कोर',
    perfect: 'बिल्कुल सही — आपने इसे समझ लिया!',
    solid: 'अच्छी पकड़, बस थोड़ा सा अभ्यास और।',
    review: 'कॉमिक को एक बार फिर देखना उपयोगी होगा।',
    nextQuestion: 'अगला प्रश्न →',
    seeResults: 'परिणाम देखें',
    explainAnother: 'दूसरे विषय को समझें',
    preparingQuiz: 'आपकी क्विज़ तैयार की जा रही है...',
    translatingQuiz: 'क्विज़ का अनुवाद किया जा रहा है...',
    couldntGenerate: 'क्विज़ तैयार नहीं हो सकी।',
    noQuestions: 'इस विषय के लिए प्रश्न उपलब्ध नहीं हैं।',
    retry: "फिर से कोशिश करें",
    retake: "क्विज़ दोबारा दें",
    correct: "सही!",
    notQuite: "पूरी तरह नहीं",
    yourAnswers: "आपके उत्तर",
    keyHint: "सुझाव: उत्तर के लिए 1–4, आगे बढ़ने के लिए Enter दबाएँ",
    correctAnswer: "उत्तर",
  },
  ur: {
    backToComic: 'کامک پر واپس جائیں',
    question: 'سوال',
    of: 'از',
    yourScore: 'آپ کا اسکور',
    perfect: 'بہترین — آپ نے یہ سیکھ لیا۔',
    solid: 'بہترین گرفت، تھوڑا سا مزید مطالعہ۔',
    review: 'کامک کو دوبارہ پڑھنا مفید ہوگا۔',
    nextQuestion: 'اگلا سوال ←',
    seeResults: 'نتائج دیکھیں',
    explainAnother: 'کوئی اور موضوع سمجھائیں',
    preparingQuiz: 'کوئز تیار کیا جا رہا ہے...',
    translatingQuiz: 'کوئز کا ترجمہ کیا جا رہا ہے...',
    couldntGenerate: 'کوئز تیار نہیں ہو سکا۔',
    noQuestions: 'اس موضوع کے لیے کوئی سوال دستیاب نہیں۔',
    retry: "دوبارہ کوشش کریں",
    retake: "کوئز دوبارہ دیں",
    correct: "درست!",
    notQuite: "مکمل درست نہیں",
    yourAnswers: "آپ کے جوابات",
    keyHint: "مشورہ: جواب کے لیے 1–4، آگے بڑھنے کے لیے Enter دبائیں",
    correctAnswer: "جواب",
  },
  ar: {
    backToComic: 'العودة إلى القصة',
    question: 'السؤال',
    of: 'من',
    yourScore: 'درجتك',
    perfect: 'ممتاز — لقد استوعبت المفهوم تماماً.',
    solid: 'فهم قوي، خطوة بسيطة للإتقان.',
    review: 'من المفيد مراجعة القصة مرة أخرى.',
    nextQuestion: 'السؤال التالي ←',
    seeResults: 'عرض النتيجة',
    explainAnother: 'شرح موضوع آخر',
    preparingQuiz: 'جاري إعداد الاختبار...',
    translatingQuiz: 'جاري ترجمة الاختبار...',
    couldntGenerate: 'تعذر إنشاء الاختبار حالياً.',
    noQuestions: 'لا توجد أسئلة متاحة لهذا الموضوع.',
    retry: "حاول مرة أخرى",
    retake: "أعد الاختبار",
    correct: "صحيح!",
    notQuite: "ليس تماماً",
    yourAnswers: "إجاباتك",
    keyHint: "تلميح: اضغط 1–4 للإجابة وEnter للمتابعة",
    correctAnswer: "الإجابة",
  },
  ja: {
    backToComic: 'マンガに戻る',
    question: '質問',
    of: '/',
    yourScore: 'あなたのスコア',
    perfect: '完璧です！完全に理解しました。',
    solid: '素晴らしい理解度です。',
    review: 'もう一度マンガを読んでみましょう。',
    nextQuestion: '次の質問 →',
    seeResults: '結果を見る',
    explainAnother: '別のトピックを解説する',
    preparingQuiz: 'クイズを準備中...',
    translatingQuiz: 'クイズを翻訳中...',
    couldntGenerate: 'クイズを生成できませんでした。',
    noQuestions: '利用可能なクイズがありません。',
    retry: "もう一度試す",
    retake: "クイズをやり直す",
    correct: "正解！",
    notQuite: "惜しい",
    yourAnswers: "あなたの回答",
    keyHint: "ヒント：1〜4で回答、Enterで次へ",
    correctAnswer: "答え",
  },
  zh: {
    backToComic: '返回漫画',
    question: '题目',
    of: '/',
    yourScore: '你的得分',
    perfect: '太棒了——你已经完全掌握了。',
    solid: '理解扎实，只差一点就完美了。',
    review: '建议再次阅读漫画加深理解。',
    nextQuestion: '下一题 →',
    seeResults: '查看结果',
    explainAnother: '解释另一个主题',
    preparingQuiz: '正在准备测验...',
    translatingQuiz: '正在翻译测验...',
    couldntGenerate: '暂时无法生成测验。',
    noQuestions: '暂无可用测验题目。',
    retry: "重试",
    retake: "重新测验",
    correct: "正确！",
    notQuite: "不太对",
    yourAnswers: "你的答案",
    keyHint: "提示：按 1–4 作答，按 Enter 继续",
    correctAnswer: "答案",
  },
  pt: {
    backToComic: 'Voltar aos quadrinhos',
    question: 'Pergunta',
    of: 'de',
    yourScore: 'Sua pontuação',
    perfect: 'Perfeito — você dominou este conceito.',
    solid: 'Ótima compreensão, quase lá.',
    review: 'Vale a pena reler os quadrinhos.',
    nextQuestion: 'Próxima pergunta →',
    seeResults: 'Ver resultados',
    explainAnother: 'Explicar outro tópico',
    preparingQuiz: 'Preparando seu quiz...',
    translatingQuiz: 'Traduzindo o quiz...',
    couldntGenerate: 'Não foi possível gerar o quiz agora.',
    noQuestions: 'Nenhuma pergunta disponível para este tema.',
    retry: "Tentar novamente",
    retake: "Refazer quiz",
    correct: "Correto!",
    notQuite: "Quase",
    yourAnswers: "Suas respostas",
    keyHint: "Dica: pressione 1–4 para responder e Enter para continuar",
    correctAnswer: "Resposta",
  },
};

function getReactionLine(score, total, langCode) {
  const dict = QUIZ_UI_TEXT[langCode] || QUIZ_UI_TEXT.en;
  const ratio = score / total;
  if (ratio === 1)   return dict.perfect;
  if (ratio >= 0.66) return dict.solid;
  return dict.review;
}

export default function Quiz({
  topic,
  activeLang: propActiveLang,
  onBackToComic,
  onReset
}) {
  const context = useLanguage();
  const activeLang = propActiveLang || context.activeLang;

  const [status, setStatus]               = useState('loading');   // 'loading' | 'ready' | 'error'
  const [questions, setQuestions]         = useState([]);
  const [currentIndex, setCurrentIndex]   = useState(0);
  const [answers, setAnswers]             = useState([]);   // chosen option per question
  const [quizComplete, setQuizComplete]   = useState(false);
  const [reloadKey, setReloadKey]         = useState(0);    // bump to retry a failed load
  const [localTranslating, setLocalTranslating] = useState(false);

  const quizCacheRef = useRef({}); // { [langCode]: questions } for the current topic
  const cacheTopicRef = useRef(topic);

  const t = QUIZ_UI_TEXT[activeLang?.code] || QUIZ_UI_TEXT.en;

  const langCode = activeLang?.code || 'en';
  const langName = activeLang?.name || 'English';

  // Load the quiz in the active language: cache hit → instant; quiz already loaded in another
  // language → /translate-quiz; nothing loaded yet → /generate-quiz directly in this language.
  // Every run cancels the previous request, so fast switching (en→es→en) or switching while the
  // first quiz is still loading can never leave stale state or a stuck "translating" flag.
  useEffect(() => {
    if (cacheTopicRef.current !== topic) {
      cacheTopicRef.current = topic;
      quizCacheRef.current = {};
    }

    const cache = quizCacheRef.current;
    if (cache[langCode]) {
      setQuestions(cache[langCode]);
      setLocalTranslating(false);
      setStatus('ready');
      return undefined;
    }

    const controller = new AbortController();
    let isCancelled = false;
    const baseQuestions = cache.en || Object.values(cache)[0];

    const fetchInitialQuiz = async () => {
      setLocalTranslating(false);
      setStatus('loading');
      try {
        const res = await fetch(API_ENDPOINTS.GENERATE_QUIZ, {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            topic,
            target_language: langName,
            target_code: langCode,
          }),
        });
        if (!res.ok) throw new Error('Bad response');
        const data = await res.json();
        if (!data.questions || !Array.isArray(data.questions) || data.questions.length === 0) {
          throw new Error('No questions generated');
        }

        if (!isCancelled) {
          quizCacheRef.current[langCode] = data.questions;
          setQuestions(data.questions);
          setStatus('ready');
        }
      } catch {
        if (!isCancelled) {
          setStatus('error');
        }
      }
    };

    const translateExistingQuiz = async () => {
      setLocalTranslating(true);
      try {
        const res = await fetch(API_ENDPOINTS.TRANSLATE_QUIZ, {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            questions: baseQuestions,
            target_language: langName,
            target_code: langCode,
          }),
        });

        if (!res.ok) throw new Error('Translation failed');
        const data = await res.json();
        if (data.translated_questions && Array.isArray(data.translated_questions)) {
          if (!isCancelled) {
            quizCacheRef.current[langCode] = data.translated_questions;
            setQuestions(data.translated_questions);
          }
        }
      } catch (err) {
        if (!isCancelled) {
          console.error('Failed to translate quiz:', err);
        }
      } finally {
        if (!isCancelled) {
          setLocalTranslating(false);
        }
      }
    };

    if (baseQuestions) {
      translateExistingQuiz();
    } else {
      fetchInitialQuiz();
    }

    return () => {
      isCancelled = true;
      controller.abort();
    };
  }, [topic, langCode, langName, reloadKey]);

  const currentQ = questions[currentIndex];
  const selectedAnswer = answers[currentIndex] ?? null;
  const answered = selectedAnswer !== null;
  const score = answers.reduce((n, a, i) => n + (questions[i] && a === questions[i].correct_index ? 1 : 0), 0);
  const isLast = currentIndex === questions.length - 1;

  const leaveToHome = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    onReset();
  };

  const handleSelect = (idx) => {
    if (answered || !currentQ || localTranslating) return;
    setAnswers((prev) => {
      const next = [...prev];
      next[currentIndex] = idx;
      return next;
    });
  };

  const handleNext = () => {
    if (!answered) return;
    if (isLast) {
      setQuizComplete(true);
      return;
    }
    setCurrentIndex((prev) => prev + 1);
  };

  const handleRetake = () => {
    setAnswers([]);
    setCurrentIndex(0);
    setQuizComplete(false);
  };

  // Keyboard: 1-4 or A-D answers, Enter moves on
  const keyRef = useRef({});
  useEffect(() => {
    keyRef.current = { handleSelect, handleNext, ready: status === 'ready' && !quizComplete && !!currentQ, count: currentQ?.options.length || 0 };
  });
  useEffect(() => {
    const onKey = (e) => {
      const k = keyRef.current;
      if (!k.ready || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, [contenteditable="true"]')) return;
      const key = e.key.toLowerCase();
      const idx = '1234'.indexOf(key) >= 0 ? '1234'.indexOf(key) : 'abcd'.indexOf(key);
      if (idx >= 0 && idx < k.count) {
        e.preventDefault();
        k.handleSelect(idx);
      } else if (key === 'enter' && !(e.target instanceof HTMLButtonElement)) {
        k.handleNext();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const backIcon = (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 rtl:-scale-x-100" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
    </svg>
  );

  // ── LOADING: a sketch of the quiz card ────────────────────────────────────────
  if (status === 'loading') {
    return (
      <div className="w-full max-w-2xl mx-auto flex flex-col gap-6 py-4" aria-busy="true">
        <button
          onClick={onBackToComic}
          className="self-start text-xs text-text-muted hover:text-text-primary transition-colors cursor-pointer flex items-center gap-1.5"
        >
          {backIcon}
          {t.backToComic}
        </button>
        <div className="relative rounded-3xl bg-surface border border-border-soft shadow-card p-6 sm:p-10 overflow-hidden">
          <div className="absolute inset-0 shimmer opacity-40" aria-hidden="true" />
          <p role="status" className="font-fraunces text-xl text-text-primary mb-8 flex items-center gap-3">
            <motion.span
              className="w-2.5 h-2.5 rounded-full bg-accent"
              animate={{ scale: [1, 1.6, 1], opacity: [1, 0.4, 1] }}
              transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
              aria-hidden="true"
            />
            {t.preparingQuiz}
          </p>
          <div className="space-y-3" aria-hidden="true">
            <div className="h-5 rounded-full bg-surface-raised w-11/12" />
            <div className="h-5 rounded-full bg-surface-raised w-2/3" />
          </div>
          <div className="mt-8 space-y-3" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-14 rounded-xl border border-border-soft bg-charcoal/60" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ── ERROR ────────────────────────────────────────────────────────────────────
  if (status === 'error') {
    return (
      <StatusScreen
        kind="error"
        title={t.couldntGenerate}
        secondary={{ label: t.backToComic, icon: backIcon, onClick: onBackToComic }}
        primary={{ label: t.retry, onClick: () => setReloadKey((k) => k + 1) }}
      />
    );
  }

  // ── RESULTS ──────────────────────────────────────────────────────────────────
  if (quizComplete) {
    const total = questions.length;
    const ratio = total ? score / total : 0;
    const R = 54;
    const C = 2 * Math.PI * R;
    return (
      <motion.div
        key="results"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={T.slow}
        className="w-full max-w-2xl mx-auto flex flex-col items-center text-center gap-6 py-8"
      >
        <p className="text-text-muted text-xs tracking-[0.2em] uppercase font-semibold">{t.yourScore}</p>

        {/* Score ring */}
        <div className="relative w-44 h-44">
          {ratio === 1 && <Burst />}
          <svg viewBox="0 0 128 128" className="w-full h-full -rotate-90" aria-hidden="true">
            <circle cx="64" cy="64" r={R} fill="none" stroke="currentColor" strokeWidth="10" className="text-surface-raised" />
            <motion.circle
              cx="64" cy="64" r={R} fill="none" strokeWidth="10" strokeLinecap="round"
              stroke={ratio === 1 ? '#4ADE80' : '#E8A33D'}
              strokeDasharray={C}
              initial={{ strokeDashoffset: C }}
              animate={{ strokeDashoffset: C * (1 - ratio) }}
              transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1], delay: 0.2 }}
            />
          </svg>
          <p className="absolute inset-0 flex items-center justify-center font-fraunces text-5xl text-text-primary">
            {score}
            <span className="text-2xl text-text-muted font-light ms-1">/ {total}</span>
          </p>
        </div>

        <p className="font-fraunces text-xl sm:text-2xl text-text-primary max-w-sm">
          {getReactionLine(score, total, activeLang?.code)}
        </p>

        {/* Review */}
        <div className="w-full mt-2 text-start">
          <p className="text-xs uppercase tracking-wider font-semibold text-text-muted mb-3">{t.yourAnswers}</p>
          <ol className="flex flex-col gap-2">
            {questions.map((q, i) => {
              const right = answers[i] === q.correct_index;
              return (
                <motion.li
                  key={i}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ ...T.base, delay: 0.5 + i * 0.08 }}
                  className="flex items-start gap-3 rounded-xl bg-surface border border-border-soft px-4 py-3"
                >
                  <span className={`mt-0.5 shrink-0 w-6 h-6 rounded-full flex items-center justify-center ${right ? 'bg-green-500/15 text-green-400' : 'bg-red-400/15 text-red-400'}`}>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={3} aria-hidden="true">
                      {right ? <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /> : <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />}
                    </svg>
                    <span className="sr-only">{right ? t.correct : t.notQuite}</span>
                  </span>
                  <span className="flex-1 min-w-0">
                    <span dir="auto" className="block text-sm text-text-primary">{q.question}</span>
                    <span className="block text-xs text-text-muted mt-1">
                      {t.correctAnswer}: <span className="text-text-primary/90">{q.options[q.correct_index]}</span>
                    </span>
                  </span>
                </motion.li>
              );
            })}
          </ol>
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-3 mt-4 w-full sm:w-auto">
          <motion.button
            onClick={onBackToComic}
            whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl border border-border-dark bg-surface text-text-primary text-sm font-medium hover:border-text-muted transition-colors cursor-pointer"
          >
            {backIcon}
            {t.backToComic}
          </motion.button>
          {score < total && (
            <motion.button
              onClick={handleRetake}
              whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl border border-border-dark bg-surface text-text-primary text-sm font-medium hover:border-text-muted transition-colors cursor-pointer"
            >
              {t.retake}
            </motion.button>
          )}
          <motion.button
            onClick={leaveToHome}
            whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-accent text-on-accent text-sm font-semibold shadow-glow cursor-pointer"
          >
            {t.explainAnother}
          </motion.button>
        </div>
      </motion.div>
    );
  }

  // ── EMPTY ────────────────────────────────────────────────────────────────────
  if (!currentQ || questions.length === 0) {
    return (
      <StatusScreen
        kind="search"
        title={t.noQuestions}
        secondary={{ label: t.backToComic, icon: backIcon, onClick: onBackToComic }}
        primary={{ label: t.explainAnother, onClick: leaveToHome }}
      />
    );
  }

  // ── QUESTIONS ────────────────────────────────────────────────────────────────
  const isRight = answered && selectedAnswer === currentQ.correct_index;

  const optionClass = (idx) => {
    if (!answered) {
      return 'border-border-dark text-text-primary hover:border-accent/60 hover:bg-surface-raised hover:-translate-y-0.5 cursor-pointer';
    }
    if (idx === currentQ.correct_index) return 'border-green-500/70 bg-green-500/10 text-green-300';
    if (idx === selectedAnswer) return 'border-red-400/70 bg-red-400/10 text-red-300';
    return 'border-border-soft text-text-muted opacity-60';
  };

  return (
    <div className="w-full max-w-2xl mx-auto flex flex-col gap-6 py-4 min-h-[min(760px,78vh)]">
      {/* Top row: back, and one dot per question */}
      <div className="flex items-center justify-between gap-4">
        <button
          onClick={onBackToComic}
          className="text-xs text-text-muted hover:text-text-primary transition-colors cursor-pointer flex items-center gap-1.5"
        >
          {backIcon}
          {t.backToComic}
        </button>
        <div className="flex items-center gap-2" aria-hidden="true">
          {questions.map((q, i) => {
            const a = answers[i];
            const color = a === undefined || a === null
              ? (i === currentIndex ? 'bg-accent' : 'bg-border-dark')
              : (a === q.correct_index ? 'bg-green-400' : 'bg-red-400');
            return (
              <motion.span
                key={i}
                className={`h-2 rounded-full ${color}`}
                animate={{ width: i === currentIndex ? 24 : 8 }}
                transition={T.base}
              />
            );
          })}
        </div>
      </div>

      {localTranslating && (
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          role="status"
          className="flex items-center justify-center gap-2 py-2 px-4 rounded-xl bg-accent/10 border border-accent/30 text-accent-ink text-xs font-medium"
        >
          <span className="w-3 h-3 rounded-full border-2 border-accent border-t-transparent animate-spin" aria-hidden="true" />
          <span>{t.translatingQuiz}</span>
        </motion.div>
      )}

      {/* Question card */}
      <div style={{ perspective: 1400 }}>
        <AnimatePresence mode="wait">
          <motion.div
            key={currentIndex}
            variants={cardVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            style={{ transformOrigin: 'left center' }}
            className="relative rounded-3xl bg-surface border border-border-soft shadow-card px-5 pt-10 pb-6 sm:px-10 sm:pt-12 sm:pb-8"
          >
            {/* Comic caption box with the question number */}
            <span className="absolute -top-3.5 start-6 sm:start-10 px-3 py-1 bg-[#FFD84D] text-[#1B1B1F] border-2 border-[#1B1B1F] text-xs font-bold uppercase tracking-wider shadow-[3px_3px_0_#1B1B1F] -rotate-2">
              {t.question} {currentIndex + 1} {t.of} {questions.length}
            </span>

            <h2 dir="auto" className="font-fraunces text-2xl md:text-[1.75rem] text-text-primary leading-[1.4]">
              {currentQ.question}
            </h2>

            <div className="mt-7 flex flex-col gap-3" role="group" aria-label={currentQ.question}>
              {currentQ.options.map((option, idx) => {
                const chosen = idx === selectedAnswer;
                return (
                  <motion.button
                    key={idx}
                    onClick={() => handleSelect(idx)}
                    disabled={answered || localTranslating}
                    aria-pressed={chosen}
                    animate={answered && chosen ? (isRight ? pop : shake) : undefined}
                    className={`w-full flex items-center gap-4 text-start px-4 sm:px-5 py-4 rounded-xl border bg-charcoal transition-[border-color,background-color,transform,opacity] duration-200 text-base ${optionClass(idx)}`}
                  >
                    <span className={`shrink-0 w-7 h-7 rounded-lg border flex items-center justify-center text-xs font-bold ${answered && idx === currentQ.correct_index ? 'bg-green-500 border-green-500 text-on-accent' : answered && chosen ? 'bg-red-400 border-red-400 text-on-accent' : 'border-current opacity-70'}`}>
                      {answered && idx === currentQ.correct_index ? (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={3} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                      ) : answered && chosen ? (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={3} aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                      ) : (
                        ['A', 'B', 'C', 'D'][idx]
                      )}
                    </span>
                    <span dir="auto" className="flex-1">{option}</span>
                  </motion.button>
                );
              })}
            </div>

            {/* Explanation */}
            <AnimatePresence>
              {answered && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={T.base}
                  className="overflow-hidden"
                >
                  <div
                    role="status"
                    className={`mt-6 rounded-xl border border-s-4 px-5 py-4 ${isRight ? 'bg-green-500/5 border-green-500/25 border-s-green-400' : 'bg-accent/5 border-accent/25 border-s-accent'}`}
                  >
                    <p className={`text-sm font-semibold mb-1 ${isRight ? 'text-green-300' : 'text-accent-ink'}`}>
                      {isRight ? t.correct : t.notQuite}
                    </p>
                    <p dir="auto" className="text-text-primary/90 text-base leading-relaxed">{currentQ.explanation}</p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Next / results, and a keyboard hint */}
      <div className="flex items-center justify-between gap-4 min-h-12">
        <p className="hidden md:block text-xs text-text-muted/70">{t.keyHint}</p>
        <AnimatePresence>
          {answered && (
            <motion.button
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={T.base}
              onClick={handleNext}
              disabled={localTranslating}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.97 }}
              className="ms-auto bg-accent text-on-accent font-semibold text-sm px-8 py-3.5 rounded-xl shadow-glow cursor-pointer"
            >
              {isLast ? t.seeResults : t.nextQuestion}
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

// A few comic stars that burst out of the score ring on a perfect score
function Burst() {
  const stars = [0, 1, 2, 3, 4, 5, 6, 7];
  return (
    <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
      {stars.map((i) => {
        const a = (i / stars.length) * Math.PI * 2;
        return (
          <motion.svg
            key={i}
            viewBox="0 0 24 24"
            className="absolute left-1/2 top-1/2 w-5 h-5 -ml-2.5 -mt-2.5"
            fill={i % 2 ? '#FFD84D' : '#E8A33D'}
            initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
            animate={{ x: Math.cos(a) * 110, y: Math.sin(a) * 110, scale: [0, 1.2, 0.8], opacity: [1, 1, 0] }}
            transition={{ duration: 1.2, delay: 1 + i * 0.03, ease: 'easeOut' }}
          >
            <path d="M12 2l2.6 6.9L22 9.3l-5.6 4.6L18.2 21 12 17l-6.2 4 1.8-7.1L2 9.3l7.4-.4z" />
          </motion.svg>
        );
      })}
    </div>
  );
}
