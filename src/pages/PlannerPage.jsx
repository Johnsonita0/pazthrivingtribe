import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isSupabaseStub, supabase } from '../supabaseClient';
import './PlannerPage.css';

const PLANNER_API_URL = (import.meta.env.VITE_PLANNER_API_URL || '').replace(/\/$/, '');
const plannerApiUrl = `${PLANNER_API_URL}/api/planner-data`;
const DEFAULT_PLAN_YEAR = new Date().getFullYear() + 1;
const EMPTY_PLANNER = {
  name: '',
  theme: '',
  review: Array(7).fill(''),
  lesson: '',
  ratings: Array(10).fill(''),
  focusAreas: Array(3).fill(''),
  growth: Array(7).fill(''),
  qualities: Array(3).fill(''),
  goals: Array.from({ length: 5 }, () => ({ goal: '', action: '' })),
  firstStep: '',
  stop: Array(5).fill(''),
  start: Array(5).fill(''),
  continue: Array(5).fill(''),
  accountability: Array(4).fill(''),
  word: '',
  signature: '',
  signedDate: ''
};

const LIFE_QUESTIONS = [
  'What are five things I am grateful for in {reviewYear}?',
  'What are my three biggest achievements this year?',
  'What did I learn about myself?',
  'What was my biggest challenge, and how did I handle it?',
  'What opportunities did I miss, and why?',
  'What am I proud of?',
  'If I could change three things about {reviewYear}, what would they be?'
];
const LIFE_AREAS = [
  'Spiritual growth and relationship with God',
  'Academic performance and discipline',
  'Character and integrity',
  'Respect and relationship with family',
  'Friendships and relationships',
  'Time management and responsibility',
  'Physical health and fitness',
  'Digital habits and screen time',
  'Personal skills and talents',
  'Contribution to others and community'
];
const GROWTH_AREAS = [
  {
    title: 'My spiritual life',
    questions: ['How consistent am I with prayer and Bible study?', 'What spiritual habits do I want to develop?', 'What Bible character or principle do I want to learn from?'],
    prompt: 'My {planYear} spiritual goals'
  },
  {
    title: 'Academics and intellectual growth',
    questions: ['What were my academic strengths and weaknesses in {reviewYear}?', 'Which subjects need more attention?', 'What new knowledge or books do I want to explore?', 'How will I improve my study habits?'],
    prompt: 'My academic goals'
  },
  {
    title: 'Character and values',
    questions: ['What character traits do I need to improve?', 'Am I honest, respectful, disciplined and accountable?', 'How do I respond when corrected?', 'Do my actions reflect the values I claim to have?'],
    prompt: 'Three qualities I want to develop'
  },
  {
    title: 'Relationships and family',
    questions: ['How can I become a better son, brother and friend?', 'Who are the people influencing my decisions?', 'How can I communicate better and show more appreciation?'],
    prompt: 'My relationship goals'
  },
  {
    title: 'Skills, talents and personal development',
    questions: ['What talent or skill do I want to develop?', 'What new skill can make me more useful and productive?', 'What book, course or practical project will I undertake?'],
    prompt: 'My skill-development goal'
  },
  {
    title: 'Health and lifestyle',
    questions: ['Am I getting enough sleep and exercise?', 'Am I eating well and taking care of my body?', 'How much time do I spend on my phone and social media?', 'What habits should I stop or reduce?'],
    prompt: 'My health and lifestyle goals'
  },
  {
    title: 'Leadership, service and value addition',
    questions: ['How can I make a positive difference at home, school or church?', 'What responsibility can I take up?', 'How can I use my gifts to help someone else?'],
    prompt: 'My contribution to others in {planYear}'
  }
];
const ACCOUNTABILITY_QUESTIONS = [
  'Who can help me stay accountable?',
  'How often will I review my progress?',
  'What will I do when I experience setbacks?',
  'When will I review my goals?'
];
const formatYearText = (text, planYear) => text
  .replaceAll('{planYear}', String(planYear))
  .replaceAll('{reviewYear}', String(planYear - 1));

function normalizePlanner(value) {
  const source = value && typeof value === 'object' ? value : {};
  const array = (key, length, fallback) => Array.from({ length }, (_, index) => source[key]?.[index] ?? fallback[index]);
  const sourceGoals = Array.isArray(source.goals) ? source.goals : EMPTY_PLANNER.goals;
  return {
    ...EMPTY_PLANNER,
    ...source,
    review: array('review', 7, EMPTY_PLANNER.review),
    ratings: array('ratings', 10, EMPTY_PLANNER.ratings),
    focusAreas: array('focusAreas', 3, EMPTY_PLANNER.focusAreas),
    growth: array('growth', 7, EMPTY_PLANNER.growth),
    qualities: array('qualities', 3, EMPTY_PLANNER.qualities),
    goals: sourceGoals.map((goal) => ({ goal: '', action: '', ...goal })),
    stop: array('stop', 5, EMPTY_PLANNER.stop),
    start: array('start', 5, EMPTY_PLANNER.start),
    continue: array('continue', 5, EMPTY_PLANNER.continue),
    accountability: array('accountability', 4, EMPTY_PLANNER.accountability)
  };
}

function measureProgress(values) {
  const completed = values.filter((value) => String(value ?? '').trim().length > 0).length;
  return {
    completed,
    total: values.length,
    percent: values.length ? Math.round((completed / values.length) * 100) : 0
  };
}

function measurePlannerProgress(planner) {
  const life = measureProgress([
    planner.name, planner.theme, ...planner.review, planner.lesson,
    ...planner.ratings, ...planner.focusAreas
  ]);
  const growth = measureProgress([...planner.growth, ...planner.qualities]);
  const year = measureProgress([
    ...planner.goals.flatMap((goal) => [goal.goal, goal.action]),
    planner.firstStep, ...planner.stop, ...planner.start, ...planner.continue,
    ...planner.accountability, planner.word, planner.signature, planner.signedDate
  ]);
  const sections = [life, growth, year];
  const total = sections.reduce((sum, section) => sum + section.total, 0);
  const completed = sections.reduce((sum, section) => sum + section.completed, 0);
  const ratings = planner.ratings.map(Number).filter((rating) => rating >= 1 && rating <= 5);
  const goalsNamed = planner.goals.filter((goal) => String(goal.goal ?? '').trim()).length;
  const goalsActionable = planner.goals.filter((goal) => String(goal.goal ?? '').trim() && String(goal.action ?? '').trim()).length;
  return {
    life,
    growth,
    year,
    total: total ? Math.round((completed / total) * 100) : 0,
    lifeAverage: ratings.length
      ? (ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length).toFixed(1)
      : null,
    ratedAreas: ratings.length,
    goalsNamed,
    goalsActionable
  };
}

function PlannerPage() {
  const [session, setSession] = useState(null);
  const [planner, setPlanner] = useState(EMPTY_PLANNER);
  const [selectedYear, setSelectedYear] = useState(DEFAULT_PLAN_YEAR);
  const [availableYears, setAvailableYears] = useState([]);
  const [yearMenuOpen, setYearMenuOpen] = useState(false);
  const [yearDraft, setYearDraft] = useState(String(DEFAULT_PLAN_YEAR));
  const [dialog, setDialog] = useState(null);
  const [activeTab, setActiveTab] = useState('life');
  const [moreSection, setMoreSection] = useState('home');
  const [yearHistory, setYearHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [authMode, setAuthMode] = useState('signup');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState(() => {
    if (typeof window === 'undefined') return '';
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.slice(1));
    const oauthError = searchParams.get('error_description')
      || searchParams.get('error')
      || hashParams.get('error_description')
      || hashParams.get('error');
    return oauthError ? `Google sign-in failed: ${oauthError}` : '';
  });
  const [authNotice, setAuthNotice] = useState('');
  const [dataReady, setDataReady] = useState(false);
  const [saveStatus, setSaveStatus] = useState('Sign in to sync your planner');
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installHelp, setInstallHelp] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [retryLoad, setRetryLoad] = useState(0);
  const [retrySave, setRetrySave] = useState(0);
  const [loadedPlanKey, setLoadedPlanKey] = useState(null);
  const saveQueue = useRef(Promise.resolve());
  const saveSequence = useRef(0);
  const yearMenuRef = useRef(null);

  useEffect(() => {
    const manifestLink = document.createElement('link');
    manifestLink.rel = 'manifest';
    manifestLink.href = '/planner/manifest.webmanifest';
    document.head.appendChild(manifestLink);
    const themeColor = document.createElement('meta');
    themeColor.name = 'theme-color';
    themeColor.content = '#143f32';
    document.head.appendChild(themeColor);
    const previousTitle = document.title;
    document.title = 'My Growth Planner | PAZ Thriving Tribe';

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/planner/service-worker.js', { scope: '/planner/' })
        .catch((error) => console.error('Planner offline support could not be enabled.', error));
    }

    const captureInstallPrompt = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };
    const installed = () => {
      setInstallPrompt(null);
      setInstallHelp(false);
    };
    window.addEventListener('beforeinstallprompt', captureInstallPrompt);
    window.addEventListener('appinstalled', installed);
    return () => {
      window.removeEventListener('beforeinstallprompt', captureInstallPrompt);
      window.removeEventListener('appinstalled', installed);
      manifestLink.remove();
      themeColor.remove();
      document.title = previousTitle;
    };
  }, []);

  useEffect(() => {
    const closeOnOutsideClick = (event) => {
      if (!yearMenuRef.current?.contains(event.target)) setYearMenuOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setYearMenuOpen(false);
        setDialog(null);
      }
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      setSaveStatus('Reconnecting to your R2 planner…');
      setRetryLoad((current) => current + 1);
    };
    const handleOffline = () => {
      setIsOnline(false);
      setDataReady(false);
      setSaveStatus('Offline — planner changes are not syncing');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (isSupabaseStub) return undefined;
    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) {
        setSession(nextSession);
        setDataReady(false);
      }
    });
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setAuthError(error.message);
      setSession(data?.session || null);
    }).catch((error) => {
      if (active) setAuthError(error?.message || 'Unable to check your sign-in status.');
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const userId = session?.user?.id;
  const plannerKey = userId ? `${userId}:${selectedYear}` : null;
  const availableYearKey = availableYears.join(',');
  useEffect(() => {
    if (!userId || !session?.access_token || !isOnline) return undefined;
    let active = true;
    const loadYears = async () => {
      try {
        const response = await fetch(plannerApiUrl, {
          headers: { Authorization: `Bearer ${session.access_token}` }
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || `Planner service returned ${response.status}.`);
        const years = [...new Set((Array.isArray(result.years) ? result.years : [])
          .map(Number)
          .filter((year) => Number.isInteger(year) && year >= 1900 && year <= 2100))]
          .sort((left, right) => right - left);
        if (active) {
          setAvailableYears(years);
          if (years.length) setSelectedYear((current) => years.includes(current) ? current : years[0]);
        }
      } catch (error) {
        if (active) setAuthError(`Could not list your annual plans: ${error?.message || 'Please try again.'}`);
      }
    };
    loadYears();
    return () => { active = false; };
  }, [userId, session?.access_token, isOnline, retryLoad]);

  useEffect(() => {
    if (activeTab !== 'more' || moreSection !== 'history' || !userId || !session?.access_token) return undefined;
    if (!isOnline) return undefined;

    const years = availableYearKey ? availableYearKey.split(',').map(Number) : [];
    if (!years.length) return undefined;

    let active = true;
    const loadHistory = async () => {
      if (!active) return;
      setYearHistory([]);
      setHistoryLoading(true);
      setHistoryError('');
      const plans = [];
      try {
        for (const year of years) {
          if (!active) return;
          const response = await fetch(`${plannerApiUrl}?year=${year}`, {
            headers: { Authorization: `Bearer ${session.access_token}` }
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || `Planner service returned ${response.status}.`);
          if (result.planner) plans.push({ year, planner: normalizePlanner(result.planner) });
        }
        if (active) setYearHistory(plans);
      } catch (error) {
        if (active) {
          setYearHistory([]);
          setHistoryError(`Could not load your year-by-year progress: ${error?.message || 'Please try again.'}`);
        }
      } finally {
        if (active) setHistoryLoading(false);
      }
    };
    Promise.resolve().then(loadHistory);
    return () => { active = false; };
  }, [activeTab, moreSection, userId, session?.access_token, isOnline, availableYearKey, historyRefresh]);

  useEffect(() => {
    if (!userId || !session?.access_token || !isOnline) return undefined;
    let active = true;
    const loadPlanner = async () => {
      setSaveStatus('Loading your private R2 planner…');
      try {
        const response = await fetch(`${plannerApiUrl}?year=${selectedYear}`, {
          headers: { Authorization: `Bearer ${session.access_token}` }
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || `Planner service returned ${response.status}.`);
        if (active) {
          setPlanner(result.planner
            ? normalizePlanner(result.planner)
            : normalizePlanner({
              ...EMPTY_PLANNER,
              name: session.user.user_metadata?.full_name || ''
            }));
          setLoadedPlanKey(plannerKey);
          setDataReady(true);
          setSaveStatus(result.planner ? `Loaded your ${selectedYear} plan from R2` : `Your ${selectedYear} plan is ready`);
          setAuthError('');
        }
      } catch (error) {
        if (active) {
          setLoadedPlanKey(null);
          setDataReady(false);
          setSaveStatus('R2 connection needs attention');
          setAuthError(`Could not load your planner from R2: ${error?.message || 'Please try again.'}`);
        }
      }
    };
    loadPlanner();
    return () => { active = false; };
  }, [userId, session?.access_token, session?.user?.user_metadata?.full_name, selectedYear, plannerKey, isOnline, retryLoad]);

  useEffect(() => {
    if (!userId || !session?.access_token || !dataReady || loadedPlanKey !== plannerKey || !isOnline) return undefined;
    const sequence = ++saveSequence.current;
    const timeout = window.setTimeout(() => {
      setSaveStatus('Saving to R2…');
      saveQueue.current = saveQueue.current.catch(() => {}).then(async () => {
        try {
          const response = await fetch(plannerApiUrl, {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${session.access_token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({ year: selectedYear, planner })
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || `Planner service returned ${response.status}.`);
          if (sequence === saveSequence.current) {
            setAvailableYears((years) => [...new Set([...years, selectedYear])].sort((left, right) => right - left));
            setSaveStatus(`Saved your ${selectedYear} plan to R2`);
            setHistoryRefresh((current) => current + 1);
            setAuthError('');
          }
        } catch (error) {
          if (sequence === saveSequence.current) {
            setSaveStatus('R2 save failed — retrying needed');
            setAuthError(`Your planner could not be saved to R2: ${error?.message || 'Please try again.'}`);
          }
        }
      });
    }, 900);
    return () => window.clearTimeout(timeout);
  }, [planner, userId, session?.access_token, dataReady, loadedPlanKey, plannerKey, selectedYear, isOnline, retrySave]);

  const progress = useMemo(() => measurePlannerProgress(planner), [planner]);

  const updatePlanner = useCallback((key, value) => {
    setPlanner((current) => ({ ...current, [key]: value }));
  }, []);
  const updateArrayValue = (key, index, value) => {
    setPlanner((current) => {
      const next = [...current[key]];
      next[index] = value;
      return { ...current, [key]: next };
    });
  };
  const updateGoal = (index, key, value) => {
    setPlanner((current) => ({
      ...current,
      goals: current.goals.map((goal, goalIndex) => goalIndex === index ? { ...goal, [key]: value } : goal)
    }));
  };
  const addGoal = () => {
    setPlanner((current) => ({ ...current, goals: [...current.goals, { goal: '', action: '' }] }));
  };
  const selectAnnualPlan = (year) => {
    setYearMenuOpen(false);
    setAuthError('');
    if (year === selectedYear) return;
    setDataReady(false);
    setSelectedYear(year);
  };
  const openHistoricalPlan = (year) => {
    setActiveTab('year');
    setMoreSection('home');
    selectAnnualPlan(year);
  };
  const openMoreSection = (section) => {
    setMoreSection(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const startAnnualPlan = (event) => {
    event.preventDefault();
    setAuthError('');
    const year = Number(yearDraft);
    if (!Number.isInteger(year) || year < 1900 || year > 2100) {
      setAuthError('Choose a year between 1900 and 2100.');
      return;
    }
    if (year === selectedYear) {
      setDialog(null);
      return;
    }
    setAuthError('');
    setYearDraft(String(year));
    setAvailableYears((years) => [...new Set([...years, year])].sort((left, right) => right - left));
    setDataReady(false);
    setSelectedYear(year);
    setDialog(null);
  };
  const openNewPlanDialog = () => {
    setYearDraft(String(Math.max(new Date().getFullYear() + 1, selectedYear + 1)));
    setAuthError('');
    setYearMenuOpen(false);
    setDialog({ type: 'newYear' });
  };
  const removeGoal = () => {
    if (dialog?.type !== 'removeGoal') return;
    setPlanner((current) => ({
      ...current,
      goals: current.goals.filter((_, index) => index !== dialog.index)
    }));
    setDialog(null);
  };

  const submitAuth = async (event) => {
    event.preventDefault();
    setAuthError('');
    setAuthNotice('');
    if (isSupabaseStub) {
      setAuthError('Accounts are not available yet. Add the Supabase URL and anon key to the Render environment first.');
      return;
    }
    if (authMode === 'signup' && authPassword.length < 12) {
      setAuthError('Choose a password with at least 12 characters.');
      return;
    }
    setAuthBusy(true);
    try {
      if (authMode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: authEmail.trim().toLowerCase(),
          password: authPassword,
          options: {
            emailRedirectTo: `${window.location.origin}/planner/`,
            data: { full_name: authName.trim(), app_source: 'paz-personal-planner' }
          }
        });
        if (error) throw error;
        if (data.session) {
          setSession(data.session);
          setAuthNotice('Your planner account is ready.');
        } else {
          setAuthMode('login');
          setAuthNotice('Account created. Check your email to confirm your address, then sign in.');
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: authEmail.trim().toLowerCase(),
          password: authPassword
        });
        if (error) throw error;
        if (!data.session) throw new Error('Sign-in did not return an active session. Please try again.');
        setSession(data.session);
      }
      setAuthPassword('');
    } catch (error) {
      setAuthError(error?.message || 'Unable to complete sign-in. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const signInWithGoogle = async () => {
    setAuthError('');
    setAuthNotice('');
    if (isSupabaseStub) {
      setAuthError('Google sign-in is unavailable until Supabase is configured.');
      return;
    }
    setAuthBusy(true);
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/planner/`,
          skipBrowserRedirect: true
        }
      });
      if (error) throw error;
      if (data?.url) window.location.assign(data.url);
      else throw new Error('Google sign-in could not be started.');
    } catch (error) {
      setAuthError(error?.message || 'Unable to start Google sign-in.');
      setAuthBusy(false);
    }
  };

  const signOut = async () => {
    setAuthError('');
    setAuthBusy(true);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setSession(null);
      setPlanner(EMPTY_PLANNER);
      setLoadedPlanKey(null);
      setDataReady(false);
      setAvailableYears([]);
      setYearHistory([]);
      setHistoryLoading(false);
      setHistoryError('');
      setMoreSection('home');
      setDialog(null);
    } catch (error) {
      setAuthError(`Unable to sign out: ${error?.message || 'Please try again.'}`);
    } finally {
      setAuthBusy(false);
    }
  };

  const installApp = async () => {
    if (!installPrompt) {
      setInstallHelp((current) => !current);
      return;
    }
    setInstalling(true);
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
      setInstallPrompt(null);
    } finally {
      setInstalling(false);
    }
  };

  const makeInput = (label, value, onChange, options = {}) => (
    <label key={options.key} className={`planner-field ${options.className || ''}`}>
      <span>{label}</span>
      {options.multiline
        ? <textarea value={value || ''} onChange={(event) => onChange(event.target.value)} placeholder={options.placeholder || 'Write a few honest thoughts…'} rows={options.rows || 3} />
        : <input type={options.type || 'text'} value={value || ''} onChange={(event) => onChange(event.target.value)} placeholder={options.placeholder || 'Write your answer…'} />}
    </label>
  );

  const renderLife = () => (
    <>
      <section className="planner-panel">
        <div className="planner-section-heading">
          <div><p className="planner-eyebrow">LOOKING BACK</p><h2>Make room for reflection.</h2></div>
        </div>
        <p className="planner-intro">Take your time. Be honest with yourself—this is your space.</p>
        <div className="planner-field-grid">
          {makeInput('Your name', planner.name, (value) => updatePlanner('name', value))}
          {makeInput(`My theme for ${selectedYear}`, planner.theme, (value) => updatePlanner('theme', value))}
        </div>
        <div className="planner-question-list">
          {LIFE_QUESTIONS.map((questionTemplate, index) => {
            const question = formatYearText(questionTemplate, selectedYear);
            return (
              <div className="planner-question" key={question}>
                {makeInput(question, planner.review[index], (value) => updateArrayValue('review', index, value), { multiline: true })}
              </div>
            );
          })}
        </div>
        {makeInput(`My biggest lesson from ${selectedYear - 1}`, planner.lesson, (value) => updatePlanner('lesson', value), { multiline: true })}
      </section>

      <section className="planner-panel">
        <div className="planner-section-heading">
          <div><p className="planner-eyebrow">TAKING STOCK</p><h2>How is life feeling?</h2></div>
        </div>
        <p className="planner-intro">Rate each area honestly. 1 needs serious improvement · 5 excellent.</p>
        <div className="planner-rating-list">
          {LIFE_AREAS.map((area, index) => (
            <div className="planner-rating-row" key={area}>
              <span>{area}</span>
              <div className="planner-rating-options" role="group" aria-label={`Rate ${area}`}>
                {[1, 2, 3, 4, 5].map((rating) => (
                  <button
                    type="button"
                    key={rating}
                    className={Number(planner.ratings[index]) === rating ? 'is-selected' : ''}
                    aria-label={`${rating} out of 5`}
                    aria-pressed={Number(planner.ratings[index]) === rating}
                    onClick={() => updateArrayValue('ratings', index, rating)}
                  >{rating}</button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <h3 className="planner-small-heading">Three areas that need my attention</h3>
        <div className="planner-field-grid planner-three">
          {planner.focusAreas.map((value, index) => makeInput('Area needing attention', value, (next) => updateArrayValue('focusAreas', index, next), { key: `focus-${index}` }))}
        </div>
      </section>
    </>
  );

  const renderGrowth = () => (
    <section className="planner-growth-stack">
      {GROWTH_AREAS.map((area, areaIndex) => (
        <article className="planner-panel planner-growth-card" key={area.title}>
          <div className="planner-section-heading">
            <div><p className="planner-eyebrow">GROW WITH INTENTION</p><h2>{area.title}</h2></div>
          </div>
          <ul className="planner-prompt-list">{area.questions.map((question) => {
            const prompt = formatYearText(question, selectedYear);
            return <li key={prompt}>{prompt}</li>;
          })}</ul>
          {areaIndex === 2 ? (
            <div className="planner-field-grid planner-three">
              {planner.qualities.map((value, index) => makeInput('Quality I want to develop', value, (next) => updateArrayValue('qualities', index, next), { key: `quality-${index}` }))}
            </div>
          ) : makeInput(formatYearText(area.prompt, selectedYear), planner.growth[areaIndex], (value) => updateArrayValue('growth', areaIndex, value), { multiline: true })}
        </article>
      ))}
    </section>
  );

  const renderYear = () => (
    <>
      <section className="planner-panel">
        <div className="planner-section-heading">
          <div><p className="planner-eyebrow">MAKE IT MEANINGFUL</p><h2>My goals for {selectedYear}.</h2></div>
        </div>
        <p className="planner-intro">Create as many meaningful goals as you need. Small, specific steps add up.</p>
        <div className="planner-goal-list">
          {planner.goals.map((goal, index) => (
            <div className="planner-goal-row" key={`goal-${index}`}>
              {makeInput('My goal', goal.goal, (value) => updateGoal(index, 'goal', value))}
              {makeInput('Action I will take', goal.action, (value) => updateGoal(index, 'action', value))}
              <button type="button" className="planner-remove-goal" aria-label="Remove this goal" onClick={() => setDialog({ type: 'removeGoal', index })}>Remove</button>
            </div>
          ))}
        </div>
        <button type="button" className="planner-add-goal" onClick={addGoal}>＋ Add another goal</button>
        {makeInput('My first step towards achieving these goals', planner.firstStep, (value) => updatePlanner('firstStep', value), { multiline: true })}
      </section>

      <section className="planner-panel">
        <div className="planner-section-heading">
          <div><p className="planner-eyebrow">A PERSONAL COMMITMENT</p><h2>Choose what comes next.</h2></div>
        </div>
        {[
          ['STOP', 'stop', 'Habits I am ready to let go of', 'I will stop doing'],
          ['START', 'start', 'New habits I will make room for', 'I will start doing'],
          ['CONTINUE', 'continue', 'Good things I will keep doing', 'I will continue doing']
        ].map(([title, key, prompt, inputLabel]) => (
          <div className="planner-commitment-group" key={key}>
            <div className="planner-commitment-title"><span>{title}</span><small>{prompt}</small></div>
            <div className="planner-commitment-list">
              {planner[key].map((value, index) => makeInput(inputLabel, value, (next) => updateArrayValue(key, index, next), { key: `${key}-${index}` }))}
            </div>
          </div>
        ))}
      </section>

      <section className="planner-panel">
        <div className="planner-section-heading">
          <div><p className="planner-eyebrow">KEEP YOURSELF ACCOUNTABLE</p><h2>Progress, not perfection.</h2></div>
        </div>
        <div className="planner-question-list">
          {ACCOUNTABILITY_QUESTIONS.map((question, index) => makeInput(question, planner.accountability[index], (value) => updateArrayValue('accountability', index, value), { key: `accountability-${index}` }))}
        </div>
        <div className="planner-review-note"><span aria-hidden="true">↗</span> Suggested check-ins: end of March, June, September and December.</div>
      </section>

      <section className="planner-panel planner-declaration">
        <p className="planner-eyebrow">MY DECLARATION FOR {selectedYear}</p>
        <blockquote>
          I understand that my growth is my responsibility. I will be intentional about my choices, disciplined with my time, committed to my goals and willing to learn from my mistakes.
          <br /><br />
          I will not settle for merely getting older; I will work towards becoming wiser, better, stronger and more useful.
        </blockquote>
        <div className="planner-field-grid">
          {makeInput(`My word for ${selectedYear}`, planner.word, (value) => updatePlanner('word', value))}
          {makeInput('Signed', planner.signature, (value) => updatePlanner('signature', value))}
          {makeInput('Date signed', planner.signedDate, (value) => updatePlanner('signedDate', value), { placeholder: `e.g. 29 Dec ${selectedYear}` })}
        </div>
        <p className="planner-last-reminder">Your future is influenced by the decisions, habits and actions you practise today.</p>
      </section>
    </>
  );

  const renderPulse = () => {
    if (!dataReady) {
      return (
        <div className="planner-history-error">
          <p className="planner-history-message" role="status">{authError || `Loading your ${selectedYear} plan…`}</p>
          {isOnline && <button type="button" className="planner-retry-button" onClick={() => { setAuthError(''); setRetryLoad((current) => current + 1); }}>Retry loading your plan</button>}
        </div>
      );
    }

    const sections = [
      ['life', 'MY LIFE', 'Reflection and life check-in', progress.life],
      ['growth', 'MY GROWTH', 'Goals for the person you are becoming', progress.growth],
      ['year', 'CURRENT YEAR', `Plans and commitments for ${selectedYear}`, progress.year]
    ];
    const focusAreas = planner.focusAreas.map((area) => String(area ?? '').trim()).filter(Boolean);

    return (
      <>
        <section className="planner-panel planner-pulse-overview">
          <div className="planner-pulse-heading">
            <div>
              <p className="planner-eyebrow">YOUR {selectedYear} CHECK-IN</p>
              <h2>Your progress, in one place.</h2>
              <p>These indicators count what you’ve written. They’re a guide for reflection, not a measure of your worth.</p>
            </div>
            <div className="planner-pulse-total">
              <strong>{progress.total}%</strong>
              <span>PLAN COMPLETE</span>
            </div>
          </div>
          <div className="planner-pulse-grid">
            {sections.map(([tab, title, description, sectionProgress]) => (
              <button
                type="button"
                className="planner-pulse-card"
                key={tab}
                onClick={() => {
                  setActiveTab(tab);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                <span className="planner-pulse-card-heading">
                  <strong>{title}</strong>
                  <b>{sectionProgress.percent}%</b>
                </span>
                <span className="planner-pulse-track"><span style={{ width: `${sectionProgress.percent}%` }} /></span>
                <span className="planner-pulse-description">{description}</span>
                <span className="planner-pulse-count">{sectionProgress.completed} of {sectionProgress.total} items complete</span>
                <span className="planner-pulse-open">Open section <span aria-hidden="true">→</span></span>
              </button>
            ))}
          </div>
        </section>

        <section className="planner-panel planner-balance-panel">
          <div>
            <p className="planner-eyebrow">LIFE BALANCE</p>
            <h2>Your self-check, at a glance.</h2>
            <p className="planner-intro">An average of the life areas you’ve rated in My Life. Use it as a reflection prompt, not a grade.</p>
          </div>
          <div className="planner-balance-summary">
            <strong>{progress.lifeAverage || '—'}</strong>
            <span>{progress.lifeAverage ? `out of 5 · ${progress.ratedAreas} areas rated` : 'Rate your life areas to see an average'}</span>
          </div>
          <div className="planner-focus-summary">
            <h3>Areas you want to focus on</h3>
            {focusAreas.length
              ? <div className="planner-focus-chips">{focusAreas.map((area) => <span key={area}>{area}</span>)}</div>
              : <p>Add your focus areas in My Life to see them here.</p>}
          </div>
          <div className="planner-goals-summary">
            <div><strong>{progress.goalsNamed}</strong><span>goals started</span></div>
            <div><strong>{progress.goalsActionable}</strong><span>with an action step</span></div>
            <p>Your {selectedYear} plan</p>
          </div>
        </section>
      </>
    );
  };

  const renderMore = () => (
      <nav className="planner-more-list" aria-label="More planner tools">
        <button type="button" className="planner-more-item" onClick={() => openMoreSection('pulse')}>
          <span className="planner-more-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none"><path d="m3 17 6-6 4 4 8-9M15 6h6v6" /></svg>
          </span>
          <span className="planner-more-copy"><strong>Life Pulse</strong><small>Progress across My Life, My Growth and your yearly plan.</small></span>
          <span className="planner-more-chevron" aria-hidden="true">→</span>
        </button>
        <button type="button" className="planner-more-item" onClick={() => openMoreSection('history')}>
          <span className="planner-more-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none"><path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5m4-1v5l3 2" /></svg>
          </span>
          <span className="planner-more-copy"><strong>Year by Year</strong><small>Saved plans, recorded achievements and progress rates for each year.</small></span>
          <span className="planner-more-chevron" aria-hidden="true">→</span>
        </button>
      </nav>
  );

  const renderHistory = () => (
    <>
      <section className="planner-panel planner-history-intro">
        <p className="planner-eyebrow">YOUR JOURNEY</p>
        <h2>Every year is part of your story.</h2>
        <p className="planner-intro">Review the achievements, themes and plans you’ve saved, with a progress rate for every year.</p>
      </section>
      {!isOnline ? (
        <p className="planner-history-message">Connect to the internet to load your saved annual plans.</p>
      ) : !availableYearKey && authError ? (
        <div className="planner-history-error">
          <p className="planner-alert" role="alert">{authError}</p>
          <button type="button" className="planner-retry-button" onClick={() => { setAuthError(''); setRetryLoad((current) => current + 1); }}>Retry loading years</button>
        </div>
      ) : !availableYearKey ? (
        <p className="planner-history-message">Your saved annual plans and achievements will appear here.</p>
      ) : historyLoading ? (
        <p className="planner-history-message" role="status">Loading your saved years from R2…</p>
      ) : historyError ? (
        <div className="planner-history-error">
          <p className="planner-alert" role="alert">{historyError}</p>
          <button type="button" className="planner-retry-button" onClick={() => setHistoryRefresh((current) => current + 1)}>Try again</button>
        </div>
      ) : yearHistory.length === 0 ? (
        <p className="planner-history-message">Your saved annual plans and achievements will appear here.</p>
      ) : (
        <div className="planner-history-grid">
          {yearHistory.map(({ year, planner: savedPlanner }) => {
            const yearProgress = measurePlannerProgress(savedPlanner);
            const achievements = String(savedPlanner.review[1] ?? '').trim();
            return (
              <article className="planner-history-card" key={year}>
                <div className="planner-history-heading">
                  <div><p className="planner-eyebrow">ANNUAL PLAN</p><h3>{year}</h3></div>
                  <strong>{yearProgress.total}%<span>complete</span></strong>
                </div>
                <div className="planner-pulse-track"><span style={{ width: `${yearProgress.total}%` }} /></div>
                <p className="planner-history-label">Achievements from {year - 1}</p>
                <p className="planner-history-achievements">{achievements || 'No achievements have been recorded in this plan yet.'}</p>
                <div className="planner-history-details">
                  <span>{savedPlanner.theme ? `Theme: ${savedPlanner.theme}` : 'No theme set yet'}</span>
                  <span>{yearProgress.goalsActionable} goals with action steps</span>
                </div>
                <button type="button" className="planner-history-open" onClick={() => openHistoricalPlan(year)}>Preview {year} plan <span aria-hidden="true">→</span></button>
              </article>
            );
          })}
        </div>
      )}
    </>
  );

  const displaySaveStatus = !isOnline
    ? 'Offline — planner changes are not syncing'
    : session && !dataReady
      ? authError ? 'R2 planner not loaded' : 'Loading your private planner…'
      : saveStatus;
  const isMoreTab = activeTab === 'more';
  const isMoreHome = isMoreTab && moreSection === 'home';

  return (
    <main className="planner-app">
      <header className="planner-topbar">
        <a className="planner-brand" href="/planner/" aria-label="PAZ Planner home">
          <img className="planner-brand-logo" src="/logo/logo2.jpeg" alt="" />
          <span>PAZ <span className="planner-brand-light">PLANNER</span></span>
        </a>
        <div className="planner-topbar-actions">
          {session && <span className="planner-saved-indicator"><i />{displaySaveStatus}</span>}
          {installPrompt && <button className="planner-install-button" type="button" onClick={installApp} disabled={installing}>{installing ? 'Opening…' : 'Install app'}</button>}
          {session && <button className="planner-account-button" type="button" onClick={() => setDialog({ type: 'signOut' })}>Sign out</button>}
        </div>
      </header>

      {!session ? (
        <section className="planner-auth-layout">
          <div className="planner-auth-copy">
            <p className="planner-eyebrow">A LITTLE SPACE TO BECOME</p>
            <h1>Look back.<br /><em>Grow forward.</em></h1>
            <p className="planner-auth-description">A thoughtful space to reflect, create goals and shape the person you want to become year after year.</p>
            <div className="planner-verse"><span>“</span><p>Commit to the LORD whatever you do, and he will establish your plans.<small>PROVERBS 16:3</small></p></div>
            <div className="planner-auth-features"><span>01 <b>Your own private planner</b></span><span>02 <b>Save and return anytime</b></span><span>03 <b>Works on your phone</b></span></div>
          </div>
          <div className="planner-auth-card">
            <img className="planner-mobile-mark" src="/logo/logo2.jpeg" alt="" />
            <p className="planner-eyebrow">{authMode === 'signup' ? 'YOUR NEXT CHAPTER' : 'WELCOME BACK'}</p>
            <h2>{authMode === 'signup' ? 'Make this year yours.' : 'Pick up where you left off.'}</h2>
            <p className="planner-auth-subtitle">{authMode === 'signup' ? 'Create your account to start your personal plan.' : 'Sign in to open your saved plan.'}</p>
            <button type="button" className="planner-google-button" onClick={signInWithGoogle} disabled={authBusy}>
              <span className="planner-google-g">G</span> Continue with Google
            </button>
            <div className="planner-divider"><span>or use your email</span></div>
            <form onSubmit={submitAuth} className="planner-auth-form">
              {authMode === 'signup' && <label className="planner-field"><span>Your name</span><input autoComplete="name" value={authName} onChange={(event) => setAuthName(event.target.value)} placeholder="How should we call you?" required /></label>}
              <label className="planner-field"><span>Email address</span><input type="email" autoComplete="email" value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} placeholder="you@example.com" required /></label>
              <label className="planner-field"><span>Password</span><input type="password" autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} placeholder={authMode === 'signup' ? 'At least 12 characters' : 'Your password'} minLength={authMode === 'signup' ? 12 : undefined} required /></label>
              {authError && <p className="planner-alert" role="alert">{authError}</p>}
              {authNotice && <p className="planner-notice" role="status">{authNotice}</p>}
              <button type="submit" className="planner-primary-button" disabled={authBusy || isSupabaseStub}>{authBusy ? 'One moment…' : authMode === 'signup' ? 'Create my planner' : 'Sign in'}</button>
              {isSupabaseStub && <p className="planner-setup-note">Planner accounts need Supabase credentials configured by the site owner.</p>}
            </form>
            <p className="planner-auth-switch">
              {authMode === 'signup' ? 'Already have a planner?' : 'New to the planner?'}{' '}
              <button type="button" onClick={() => { setAuthMode(authMode === 'signup' ? 'login' : 'signup'); setAuthError(''); setAuthNotice(''); }}>
                {authMode === 'signup' ? 'Sign in' : 'Create an account'}
              </button>
            </p>
            <button type="button" className="planner-install-link" onClick={installApp}>＋ Add the planner to your phone</button>
            {installHelp && <p className="planner-install-help">On iPhone or iPad: tap Share, then “Add to Home Screen”. On Android: open your browser menu and tap “Install app” or “Add to Home screen”.</p>}
          </div>
        </section>
      ) : (
        <div className="planner-dashboard">
          {!isMoreTab && <section className="planner-welcome">
            <div className="planner-welcome-copy">
              <span className="planner-welcome-sprout" aria-hidden="true">
                <svg viewBox="0 0 48 48" fill="none">
                  <path d="M24 39V22m0 7c-8 0-13-5-13-13 8 0 13 5 13 13Zm0-7c0-8 5-13 13-13 0 8-5 13-13 13Z" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <p className="planner-eyebrow">YOUR {selectedYear} PERSONAL DEVELOPMENT PLAN</p>
              <h1>A year to <em>become.</em></h1>
              <p>Hi{planner.name ? `, ${planner.name.split(' ')[0]}` : ''}. Take a breath, get honest, and make a plan that feels like yours.</p>
              <div className="planner-welcome-theme">
                <span>MY THEME FOR {selectedYear}</span>
                <strong>{planner.theme || 'Write your theme in My Life'}</strong>
              </div>
            </div>
            <div className="planner-progress-card">
              <div className="planner-progress-label"><span>YOUR PLAN</span><strong>{progress.total}%</strong></div>
              <div className="planner-progress-track"><span style={{ width: `${progress.total}%` }} /></div>
              <p>{progress.total === 100 ? 'A thoughtful plan, made by you.' : 'Every reflection is a step forward.'}</p>
              <div className="planner-progress-divider" />
              <span className="planner-save-caption"><i />{displaySaveStatus}</span>
            </div>
          </section>}
          {!isMoreTab && <div className="planner-year-toolbar">
            <div className="planner-year-selector" ref={yearMenuRef}>
              <span className="planner-year-label">YOUR ANNUAL PLANS</span>
              <button type="button" className="planner-year-trigger" aria-haspopup="listbox" aria-expanded={yearMenuOpen} onClick={() => setYearMenuOpen((open) => !open)}>
                <span>{selectedYear} plan</span><span className="planner-year-chevron" aria-hidden="true">{yearMenuOpen ? '−' : '+'}</span>
              </button>
              {yearMenuOpen && (
                <div className="planner-year-menu" role="listbox" aria-label="Choose a planner year">
                  {[...new Set([selectedYear, ...availableYears])].sort((left, right) => right - left).map((year) => (
                    <button type="button" role="option" aria-selected={year === selectedYear} className={year === selectedYear ? 'is-selected' : ''} key={year} onClick={() => selectAnnualPlan(year)}>
                      <span>{year}</span><small>{year === selectedYear ? 'CURRENT PLAN' : 'OPEN PLAN'}</small>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button type="button" className="planner-new-year-button" onClick={openNewPlanDialog}>＋ New year plan</button>
          </div>}
          {!isMoreTab && authError && <p className="planner-alert planner-dashboard-alert" role="alert">{authError}</p>}
          {!isMoreTab && session && dataReady && authError && (
            <button type="button" className="planner-retry-button" onClick={() => setRetrySave((current) => current + 1)}>
              Retry saving to R2
            </button>
          )}
          {!isMoreTab && session && !dataReady && isOnline && (
            <button type="button" className="planner-retry-button" onClick={() => { setAuthError(''); setRetryLoad((current) => current + 1); }}>
              Retry loading your planner
            </button>
          )}
          {!isMoreTab && installHelp && <div className="planner-install-help planner-dashboard-help">On iPhone or iPad: tap Share, then “Add to Home Screen”. On Android: open your browser menu and tap “Install app” or “Add to Home screen”.</div>}
          {activeTab === 'more' && moreSection !== 'home' && (
            <button type="button" className="planner-subpage-back" onClick={() => setMoreSection('home')}>← More</button>
          )}
          {!isMoreHome && <div className="planner-content-heading">
            <div>
              <p className="planner-eyebrow">
                {activeTab !== 'more' ? 'YOUR PERSONAL WORKBOOK' : moreSection === 'pulse' ? 'LIFE PULSE' : moreSection === 'history' ? 'YEAR BY YEAR' : 'MORE TO EXPLORE'}
              </p>
              <h2>
                {activeTab === 'life' ? 'My life, as it is.' : activeTab === 'growth' ? 'My growth, on purpose.' : activeTab === 'year' ? `My ${selectedYear} plan.` : moreSection === 'home' ? 'More for your growth.' : moreSection === 'pulse' ? 'See your progress, section by section.' : 'Your year-by-year story.'}
              </h2>
            </div>
            <span className="planner-scripture">PROVERBS 16:3</span>
          </div>}
          <fieldset className="planner-fields" disabled={!isMoreTab && (!dataReady || !isOnline)}>
            {activeTab === 'life' && renderLife()}
            {activeTab === 'growth' && renderGrowth()}
            {activeTab === 'year' && renderYear()}
            {activeTab === 'more' && moreSection === 'home' && renderMore()}
            {activeTab === 'more' && moreSection === 'pulse' && renderPulse()}
            {activeTab === 'more' && moreSection === 'history' && renderHistory()}
          </fieldset>
          {!isMoreTab && <p className="planner-offline-footnote">Your answers are private to your account. This planner saves as you write.</p>}
        </div>
      )}

      {session && (
        <nav className="planner-bottom-nav" aria-label="Planner sections">
          {[
            ['life', 'MY LIFE'],
            ['growth', 'MY GROWTH'],
            ['year', 'CURRENT YEAR'],
            ['more', 'MORE']
          ].map(([tab, title]) => (
            <button type="button" key={tab} className={activeTab === tab ? 'is-active' : ''} onClick={() => { if (tab === 'more') setMoreSection('home'); setActiveTab(tab); window.scrollTo({ top: 0, behavior: 'smooth' }); }} aria-current={activeTab === tab ? 'page' : undefined}>
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                {tab === 'life' && <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V10Z" />}
                {tab === 'growth' && <path d="M12 21V12m0 5C6.5 17 4 14 4 8c6 0 9 3 8 9Zm0-4c0-6 3-9 8-9 0 6-3 9-8 9Z" />}
                {tab === 'year' && <path d="M7 3v3m10-3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13H4V6a1 1 0 0 1 1-1Zm3 8h3m2 0h3m-8 3h3" />}
                {tab === 'more' && <path d="M5 12h.01M12 12h.01M19 12h.01" />}
              </svg>
              <strong>{title}</strong>
            </button>
          ))}
        </nav>
      )}
      {!session && <p className="planner-footer">A PAZ THRIVING TRIBE RESOURCE <span>·</span> GROW WITH GRACE</p>}
      {dialog && (
        <div className="planner-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDialog(null); }}>
          <section className="planner-modal" role="dialog" aria-modal="true" aria-labelledby="planner-modal-title">
            <button className="planner-modal-close" type="button" aria-label="Close dialog" onClick={() => setDialog(null)}>×</button>
            {dialog.type === 'newYear' && (
              <form onSubmit={startAnnualPlan}>
                <p className="planner-eyebrow">A FRESH PAGE</p>
                <h2 id="planner-modal-title">Make a plan for another year.</h2>
                <p>Every year gets its own private reflections, goals and commitments.</p>
                <label className="planner-field">
                  <span>Plan year</span>
                  <input type="text" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} value={yearDraft} onChange={(event) => setYearDraft(event.target.value)} />
                </label>
                {authError && <p className="planner-alert" role="alert">{authError}</p>}
                <div className="planner-modal-actions">
                  <button type="button" className="planner-modal-secondary" onClick={() => setDialog(null)}>Cancel</button>
                  <button type="submit" className="planner-modal-primary">Open this plan</button>
                </div>
              </form>
            )}
            {dialog.type === 'removeGoal' && (
              <>
                <p className="planner-eyebrow">EDIT YOUR PLAN</p>
                <h2 id="planner-modal-title">Remove this goal?</h2>
                <p>This goal will be removed from your {selectedYear} plan.</p>
                <div className="planner-modal-actions">
                  <button type="button" className="planner-modal-secondary" onClick={() => setDialog(null)}>Keep goal</button>
                  <button type="button" className="planner-modal-danger" onClick={removeGoal}>Remove goal</button>
                </div>
              </>
            )}
            {dialog.type === 'signOut' && (
              <>
                <p className="planner-eyebrow">YOUR PLANNER IS SAVED</p>
                <h2 id="planner-modal-title">Sign out of your account?</h2>
                <p>Your annual plans are saved securely in your account. You can sign back in anytime.</p>
                {authError && <p className="planner-alert" role="alert">{authError}</p>}
                <div className="planner-modal-actions">
                  <button type="button" className="planner-modal-secondary" onClick={() => setDialog(null)}>Stay here</button>
                  <button type="button" className="planner-modal-primary" onClick={signOut} disabled={authBusy}>{authBusy ? 'Signing out…' : 'Sign out'}</button>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

export default PlannerPage;
