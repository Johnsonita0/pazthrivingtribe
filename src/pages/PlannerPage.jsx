import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AOS from 'aos';
import 'aos/dist/aos.css';
import { legalDocuments } from '../legalDocuments';
import { isSupabaseStub, supabase } from '../supabaseClient';
import './PlannerPage.css';

const PLANNER_API_URL = (import.meta.env.VITE_PLANNER_API_URL || '').replace(/\/$/, '');
const plannerApiUrl = `${PLANNER_API_URL}/api/planner-data`;
const DEFAULT_PLAN_YEAR = new Date().getFullYear();
const EMPTY_PLANNER = {
  name: '',
  gender: '',
  pronouns: '',
  theme: '',
  review: Array(7).fill(''),
  lesson: '',
  ratings: Array(10).fill(''),
  focusAreas: Array(3).fill(''),
  focusMilestones: Array(3).fill(''),
  growth: Array(7).fill(''),
  qualities: Array(3).fill(''),
  goals: Array.from({ length: 5 }, () => ({ goal: '', action: '', growthFocusIndex: '', growthMilestone: '', growthAchievement: '' })),
  lifeSetupComplete: false,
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
    lifeSetupComplete: source.lifeSetupComplete === true,
    review: array('review', 7, EMPTY_PLANNER.review),
    ratings: array('ratings', 10, EMPTY_PLANNER.ratings),
    focusAreas: array('focusAreas', 3, EMPTY_PLANNER.focusAreas),
    focusMilestones: array('focusMilestones', 3, EMPTY_PLANNER.focusMilestones),
    growth: array('growth', 7, EMPTY_PLANNER.growth),
    qualities: array('qualities', 3, EMPTY_PLANNER.qualities),
    goals: sourceGoals.map((goal) => ({ goal: '', action: '', growthFocusIndex: '', growthMilestone: '', growthAchievement: '', ...goal })),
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
    planner.name, planner.gender, planner.pronouns, planner.theme, ...planner.review, planner.lesson,
    ...planner.ratings, ...planner.focusAreas
  ]);
  const growth = measureProgress([
    ...planner.growth,
    ...planner.qualities,
    ...planner.focusMilestones,
    ...planner.goals
      .filter((goal) => String(goal.goal ?? '').trim())
      .flatMap((goal) => [goal.growthFocusIndex, goal.growthMilestone, goal.growthAchievement])
  ]);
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

function hasActionableGoal(planner) {
  return planner.goals.some((goal) => String(goal.goal ?? '').trim() && String(goal.action ?? '').trim());
}

const PLANNER_INTRO_SLIDES = [
  {
    id: 'life',
    eyebrow: 'REFLECT',
    title: 'My Life',
    copy: 'Look back with honesty and gratitude. Reflect on the past year, recognize what matters, and choose a theme for the year ahead.',
    artLabel: 'An open journal with reflection prompts'
  },
  {
    id: 'year',
    eyebrow: 'MAKE A PLAN',
    title: 'Current Year',
    copy: 'Turn what you learned into meaningful goals, practical next steps, and commitments for the year. Complete and save My Life to unlock this section.',
    artLabel: 'A calendar with a goal checklist'
  },
  {
    id: 'growth',
    eyebrow: 'GROW WITH INTENTION',
    title: 'My Growth',
    copy: 'Choose the habits, skills, and character you want to develop, then set milestones to help you notice your progress. This opens after you set your Current Year goals.',
    artLabel: 'A growing plant beside progress milestones'
  }
];

function PlannerIntroIllustration({ slide }) {
  return (
    <svg className={`planner-intro-art planner-intro-art-${slide}`} viewBox="0 0 360 260" role="img" aria-label={PLANNER_INTRO_SLIDES.find((item) => item.id === slide)?.artLabel}>
      <ellipse className="planner-intro-art-shadow" cx="180" cy="225" rx="116" ry="13" />
      <circle className="planner-intro-art-orbit" cx="180" cy="127" r="91" />
      {slide === 'life' && (
        <>
          <rect className="planner-intro-art-card planner-intro-float" x="91" y="53" width="178" height="149" rx="17" />
          <path className="planner-intro-art-spine" d="M180 57v141" />
          <path className="planner-intro-art-lines" d="M111 89h49m-49 13h42m-42 43h48m-48 13h40m43-69h47m-47 13h41m-41 43h46m-46 13h37" />
          <path className="planner-intro-art-heart planner-intro-float" d="M180 127c-12-17-34 1 0 24 34-23 12-41 0-24Z" />
          <circle className="planner-intro-art-sparkle planner-intro-sparkle-one" cx="72" cy="85" r="5" />
          <circle className="planner-intro-art-sparkle planner-intro-sparkle-two" cx="286" cy="169" r="7" />
          <path className="planner-intro-art-star" d="m277 56 4 9 10 1-8 7 2 10-8-5-9 5 3-10-8-7 10-1z" />
        </>
      )}
      {slide === 'year' && (
        <>
          <rect className="planner-intro-art-calendar planner-intro-float" x="104" y="48" width="152" height="159" rx="16" />
          <path className="planner-intro-art-calendar-top" d="M104 84h152" />
          <path className="planner-intro-art-ring" d="M140 42v19m80-19v19" />
          <text className="planner-intro-art-year" x="180" y="75" textAnchor="middle">YOUR YEAR</text>
          <path className="planner-intro-art-checks" d="m126 111 5 5 9-10m12 7h69m-95 26 5 5 9-10m12 7h69m-95 26 5 5 9-10m12 7h48" />
          <circle className="planner-intro-art-sparkle planner-intro-sparkle-one" cx="82" cy="154" r="6" />
          <circle className="planner-intro-art-sparkle planner-intro-sparkle-two" cx="280" cy="90" r="5" />
          <path className="planner-intro-art-star" d="m271 175 4 9 10 1-8 7 2 10-8-5-9 5 3-10-8-7 10-1z" />
        </>
      )}
      {slide === 'growth' && (
        <>
          <path className="planner-intro-art-pot" d="M114 164h132l-14 43h-104z" />
          <path className="planner-intro-art-stem" d="M180 166v-61" />
          <path className="planner-intro-art-leaf planner-intro-leaf-left" d="M179 139c-31 1-46-15-43-42 25 1 42 14 43 42Z" />
          <path className="planner-intro-art-leaf planner-intro-leaf-right" d="M181 119c1-31 17-46 44-43-1 25-14 42-44 43Z" />
          <path className="planner-intro-art-vein" d="m143 103 32 31m40-49-30 31" />
          <rect className="planner-intro-art-step planner-intro-step-one" x="80" y="178" width="19" height="30" rx="5" />
          <rect className="planner-intro-art-step planner-intro-step-two" x="260" y="149" width="19" height="59" rx="5" />
          <path className="planner-intro-art-progress" d="m84 162 45-23 34 8 57-54 54-20" />
          <circle className="planner-intro-art-sparkle planner-intro-sparkle-one" cx="112" cy="73" r="5" />
          <circle className="planner-intro-art-sparkle planner-intro-sparkle-two" cx="281" cy="121" r="7" />
          <path className="planner-intro-art-star" d="m73 115 4 9 10 1-8 7 2 10-8-5-9 5 3-10-8-7 10-1z" />
        </>
      )}
    </svg>
  );
}

function PlannerWelcomeIntro({ onLogin }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const pointerStart = useRef(null);
  const slide = PLANNER_INTRO_SLIDES[activeIndex];
  const goToSlide = (index) => setActiveIndex(Math.max(0, Math.min(index, PLANNER_INTRO_SLIDES.length - 1)));

  useEffect(() => {
    AOS.init({ duration: 650, easing: 'ease-out-cubic', once: false, offset: 0 });
    return () => AOS.refresh();
  }, []);

  useEffect(() => {
    AOS.refreshHard();
  }, [activeIndex]);

  const handlePointerDown = (event) => {
    pointerStart.current = event.clientX;
  };
  const handlePointerUp = (event) => {
    if (pointerStart.current === null) return;
    const distance = event.clientX - pointerStart.current;
    pointerStart.current = null;
    if (distance < -48) goToSlide(activeIndex + 1);
    if (distance > 48) goToSlide(activeIndex - 1);
  };

  return (
    <section
      className="planner-intro"
      aria-label="Meet your planner"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => { pointerStart.current = null; }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') goToSlide(activeIndex + 1);
        if (event.key === 'ArrowLeft') goToSlide(activeIndex - 1);
      }}
    >
      <div className="planner-intro-content" key={slide.id}>
        <div className="planner-intro-copy">
          <p className="planner-eyebrow" data-aos="fade-down">{slide.eyebrow}</p>
          <h1 data-aos="fade-up" data-aos-delay="100">{slide.title}<span>.</span></h1>
          <p className="planner-intro-description" data-aos="fade-up" data-aos-delay="200">{slide.copy}</p>
          <p className="planner-intro-save" data-aos="fade-up" data-aos-delay="350"><span aria-hidden="true">✓</span> After you log in, your plan saves as you write. Come back anytime and continue where you left off.</p>
        </div>
        <div className="planner-intro-illustration" data-aos="zoom-in" data-aos-delay="200">
          <PlannerIntroIllustration slide={slide.id} />
        </div>
      </div>
      <div className="planner-intro-footer">
        <div className="planner-intro-progress" aria-hidden="true" data-aos="fade-up" data-aos-delay="400">
          {PLANNER_INTRO_SLIDES.map((item, index) => (
            <span key={item.id} className={index === activeIndex ? 'is-active' : ''} />
          ))}
        </div>
        <span className="planner-intro-swipe" aria-hidden="true" data-aos="fade-up" data-aos-delay="450">SWIPE TO EXPLORE <span>← →</span></span>
        <div className="planner-intro-actions">
          <button
            type="button"
            className="planner-intro-next"
            data-aos="fade-up"
            data-aos-delay="500"
            onClick={() => activeIndex === PLANNER_INTRO_SLIDES.length - 1 ? onLogin() : goToSlide(activeIndex + 1)}
            aria-label={activeIndex === PLANNER_INTRO_SLIDES.length - 1 ? 'Log in to your planner' : `Next — ${PLANNER_INTRO_SLIDES[activeIndex + 1].title}`}
          >
            {activeIndex === PLANNER_INTRO_SLIDES.length - 1 ? 'Login' : 'Next'}
          </button>
        </div>
      </div>
    </section>
  );
}

function PlannerPage() {
  const [session, setSession] = useState(null);
  const [authSessionReady, setAuthSessionReady] = useState(isSupabaseStub);
  const [plannerIntroVisible, setPlannerIntroVisible] = useState(true);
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
  const [lifeSetupSaved, setLifeSetupSaved] = useState(false);
  const [lifeSaveRequested, setLifeSaveRequested] = useState(false);
  const [lifeSuccessVisible, setLifeSuccessVisible] = useState(false);
  const [yearSetupSaved, setYearSetupSaved] = useState(false);
  const [yearSaveRequested, setYearSaveRequested] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profilePhotoBusy, setProfilePhotoBusy] = useState(false);
  const [profilePhotoError, setProfilePhotoError] = useState('');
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
  const profilePhotoInputRef = useRef(null);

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
        setAuthSessionReady(true);
      }
    });
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setAuthError(error.message);
      setSession(data?.session || null);
      setAuthSessionReady(true);
    }).catch((error) => {
      if (active) {
        setAuthError(error?.message || 'Unable to check your sign-in status.');
        setAuthSessionReady(true);
      }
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
          if (years.length) setSelectedYear((current) => years.includes(current) ? current : DEFAULT_PLAN_YEAR);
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
      setLifeSetupSaved(false);
      setYearSetupSaved(false);
      try {
        const response = await fetch(`${plannerApiUrl}?year=${selectedYear}`, {
          headers: { Authorization: `Bearer ${session.access_token}` }
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || `Planner service returned ${response.status}.`);
        if (active) {
          const loadedPlanner = result.planner
            ? normalizePlanner(result.planner)
            : normalizePlanner({
              ...EMPTY_PLANNER,
              name: session.user.user_metadata?.full_name || ''
            });
          setPlanner(loadedPlanner);
          setLifeSetupSaved(result.planner?.lifeSetupComplete === true);
          setYearSetupSaved(hasActionableGoal(loadedPlanner));
          setLoadedPlanKey(plannerKey);
          setDataReady(true);
          setSaveStatus(result.planner ? `Loaded your ${selectedYear} plan from R2` : `Your ${selectedYear} plan is ready`);
          setAuthError('');
        }
      } catch (error) {
        if (active) {
          setLoadedPlanKey(null);
          setDataReady(false);
          setLifeSetupSaved(false);
          setYearSetupSaved(false);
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
            if (planner.lifeSetupComplete) setLifeSetupSaved(true);
            if (lifeSaveRequested && planner.lifeSetupComplete) {
              setLifeSuccessVisible(true);
              setLifeSaveRequested(false);
            }
            if (yearSaveRequested && hasActionableGoal(planner)) {
              setYearSetupSaved(true);
              setYearSaveRequested(false);
              setActiveTab('growth');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }
        } catch (error) {
          if (sequence === saveSequence.current) {
            setSaveStatus('R2 save failed — retrying needed');
            setAuthError(`Your planner could not be saved to R2: ${error?.message || 'Please try again.'}`);
            if (lifeSaveRequested) {
              setLifeSaveRequested(false);
              setLifeSetupSaved(false);
              setPlanner((current) => ({ ...current, lifeSetupComplete: false }));
            }
            if (yearSaveRequested) setYearSaveRequested(false);
          }
        }
      });
    }, lifeSaveRequested || yearSaveRequested ? 0 : 900);
    return () => window.clearTimeout(timeout);
  }, [planner, userId, session?.access_token, dataReady, loadedPlanKey, plannerKey, selectedYear, isOnline, retrySave, lifeSaveRequested, yearSaveRequested]);

  const progress = useMemo(() => measurePlannerProgress(planner), [planner]);
  const lifeComplete = progress.life.completed === progress.life.total;
  const canOpenCurrentYear = Boolean(planner.lifeSetupComplete && lifeSetupSaved && lifeComplete);
  const canOpenGrowth = Boolean(canOpenCurrentYear && yearSetupSaved && hasActionableGoal(planner));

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
    if (key === 'goal' || key === 'action') setYearSetupSaved(false);
    setPlanner((current) => ({
      ...current,
      goals: current.goals.map((goal, goalIndex) => goalIndex === index ? { ...goal, [key]: value } : goal)
    }));
  };
  const addGoal = () => {
    setYearSetupSaved(false);
    setPlanner((current) => ({ ...current, goals: [...current.goals, { goal: '', action: '', growthFocusIndex: '', growthMilestone: '', growthAchievement: '' }] }));
  };
  const saveMyLife = () => {
    if (!lifeComplete || !dataReady || !isOnline || lifeSaveRequested) return;
    setAuthError('');
    setLifeSuccessVisible(false);
    setLifeSaveRequested(true);
    setPlanner((current) => ({ ...current, lifeSetupComplete: true }));
  };
  const saveCurrentYear = () => {
    if (!canOpenCurrentYear || !hasActionableGoal(planner) || !dataReady || !isOnline || yearSaveRequested) return;
    setAuthError('');
    setYearSaveRequested(true);
  };
  const selectAnnualPlan = (year) => {
    setYearMenuOpen(false);
    setAuthError('');
    if (year === selectedYear) return;
    setDataReady(false);
    setActiveTab('life');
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
    setActiveTab('life');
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
    setYearSetupSaved(false);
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

  const updateProfilePhoto = async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setProfilePhotoError('');
    if (!session?.user?.id) {
      setProfilePhotoError('Sign in before changing your profile photo.');
      input.value = '';
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setProfilePhotoError('Choose a JPG, PNG, or WebP image.');
      input.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfilePhotoError('Choose an image smaller than 5 MB.');
      input.value = '';
      return;
    }

    setProfilePhotoBusy(true);
    try {
      const extension = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1];
      const path = `planner-avatars/${session.user.id}/avatar.${extension}`;
      const { data: uploadData, error: uploadError } = await supabase.storage
        .from('prof-upload')
        .upload(path, file, { upsert: true, contentType: file.type, cacheControl: '3600' });
      if (uploadError) throw new Error(`Could not upload your profile photo: ${uploadError.message}`);

      const { data: publicUrlData } = supabase.storage
        .from('prof-upload')
        .getPublicUrl(uploadData?.path || path);
      if (!publicUrlData?.publicUrl) throw new Error('Your profile photo was uploaded but its URL could not be created.');
      const avatarUrl = `${publicUrlData.publicUrl}?v=${Date.now()}`;
      const { data: userData, error: userError } = await supabase.auth.updateUser({
        data: { ...session.user.user_metadata, avatar_url: avatarUrl }
      });
      if (userError) throw new Error(`Could not save your profile photo: ${userError.message}`);
      if (!userData?.user) throw new Error('Your profile photo could not be saved to your account.');
      setSession((current) => current ? { ...current, user: userData.user } : current);
    } catch (error) {
      setProfilePhotoError(error?.message || 'Could not update your profile photo. Please try again.');
    } finally {
      setProfilePhotoBusy(false);
      input.value = '';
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
      setLifeSetupSaved(false);
      setLifeSaveRequested(false);
      setLifeSuccessVisible(false);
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
  const makeSelect = (label, value, onChange, options) => (
    <label className="planner-field">
      <span>{label}</span>
      <select value={value || ''} onChange={(event) => onChange(event.target.value)} required>
        <option value="" disabled>Select one</option>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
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
          {makeSelect('Gender', planner.gender, (value) => updatePlanner('gender', value), [
            { value: 'woman', label: 'Woman' },
            { value: 'man', label: 'Man' },
            { value: 'non-binary', label: 'Non-binary' },
            { value: 'prefer-not-to-say', label: 'Prefer not to say' }
          ])}
          {makeSelect('Preferred pronouns', planner.pronouns, (value) => updatePlanner('pronouns', value), [
            { value: 'she/her', label: 'She/her' },
            { value: 'he/him', label: 'He/him' },
            { value: 'they/them', label: 'They/them' },
            { value: 'use-my-name', label: 'Use my name' },
            { value: 'prefer-not-to-say', label: 'Prefer not to say' }
          ])}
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
      <div className="planner-life-save">
        {!lifeComplete && <p>Complete every My Life field, including all ratings, to continue to Current Year.</p>}
        <button type="button" className="planner-primary-button" onClick={saveMyLife} disabled={!lifeComplete || !dataReady || !isOnline || lifeSaveRequested}>
          {lifeSaveRequested ? 'Saving your reflection…' : 'Save My Life and continue'}
        </button>
      </div>
    </>
  );

  const renderGrowth = () => (
    <>
    <section className="planner-panel planner-goal-milestones">
      <div className="planner-section-heading">
        <div><p className="planner-eyebrow">YOUR GOALS, MADE PRACTICAL</p><h2>Milestones that move you forward.</h2></div>
      </div>
      <p className="planner-intro">Connect what you learned about last year with the goals you chose for {selectedYear}.</p>
      {planner.focusAreas.map((area, index) => String(area ?? '').trim() ? (
        <div className="planner-goal-milestone" key={`focus-${index}`}>
          {makeInput(`Milestone for: ${area}`, planner.focusMilestones[index], (value) => updateArrayValue('focusMilestones', index, value), { placeholder: 'What will you work toward in this area?' })}
        </div>
      ) : null)}
      {planner.goals.map((goal, index) => String(goal.goal ?? '').trim() ? (
        <article className="planner-goal-comparison" key={`goal-${index}`}>
          <div>
            <p className="planner-eyebrow">THIS YEAR’S GOAL</p>
            <h3>{goal.goal}</h3>
            {goal.action && <p><strong>Action:</strong> {goal.action}</p>}
          </div>
          {makeSelect('Last year’s My Life focus this goal supports', goal.growthFocusIndex, (value) => updateGoal(index, 'growthFocusIndex', value), planner.focusAreas
            .map((area, focusIndex) => ({ value: String(focusIndex), label: area }))
            .filter((option) => String(option.label ?? '').trim()))}
          {goal.growthFocusIndex !== '' && planner.focusAreas[Number(goal.growthFocusIndex)] && (
            <p className="planner-goal-comparison-context">Last year, you identified “{planner.focusAreas[Number(goal.growthFocusIndex)]}” as an area for attention.</p>
          )}
          {makeInput(`Growth milestone for: ${goal.goal}`, goal.growthMilestone, (value) => updateGoal(index, 'growthMilestone', value), { placeholder: 'What step will move this goal forward?' })}
          {makeInput(`Achievement or effect I expect from: ${goal.goal}`, goal.growthAchievement, (value) => updateGoal(index, 'growthAchievement', value), { placeholder: 'What result will show this goal made a difference?' })}
        </article>
      ) : null)}
      {!planner.goals.some((goal) => String(goal.goal ?? '').trim()) && (
        <p className="planner-history-message">Add a goal in Current Year to see how it connects with your My Life reflection.</p>
      )}
    </section>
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
    </>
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
      <div className="planner-year-save">
        {!hasActionableGoal(planner) && <p>Add at least one current-year goal and its action step before moving to My Growth.</p>}
        <button type="button" className="planner-primary-button" onClick={saveCurrentYear} disabled={!canOpenCurrentYear || !hasActionableGoal(planner) || !dataReady || !isOnline || yearSaveRequested}>
          {yearSaveRequested ? 'Saving your current-year plan…' : 'Save Current Year and continue to My Growth'}
        </button>
      </div>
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
      ['year', 'CURRENT YEAR', `Plans and commitments for ${selectedYear}`, progress.year],
      ['growth', 'MY GROWTH', 'Goals for the person you are becoming', progress.growth]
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
                disabled={(tab === 'year' && !canOpenCurrentYear) || (tab === 'growth' && !canOpenGrowth)}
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
  const firstName = String(planner.name ?? '').trim().split(/\s+/)[0] || 'there';
  const accountName = planner.name || session?.user?.user_metadata?.full_name || session?.user?.email || 'Your planner profile';
  const profileAvatarUrl = session?.user?.user_metadata?.avatar_url
    || session?.user?.user_metadata?.picture
    || session?.user?.user_metadata?.photo_url
    || '';
  const pronounNotice = planner.pronouns === 'use-my-name'
    ? "We'll use your name when addressing you."
    : planner.pronouns === 'prefer-not-to-say'
      ? "We won't assume or use pronouns you haven't shared."
      : `We'll use ${planner.pronouns} pronouns when addressing you.`;
  const renderProfileAvatar = (className = 'planner-avatar') => (
    <span className={className} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="8" r="3.5" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0" /></svg>
      {profileAvatarUrl && <img key={profileAvatarUrl} src={profileAvatarUrl} alt="" onError={(event) => { event.currentTarget.hidden = true; }} />}
    </span>
  );
  const openPlannerLogin = () => {
    setAuthMode('login');
    setAuthError('');
    setAuthNotice('');
    setPlannerIntroVisible(false);
  };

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
          {session && (
            <button type="button" className="planner-account-button planner-profile-trigger" aria-label="Open profile" aria-haspopup="dialog" aria-expanded={profileOpen} onClick={() => setProfileOpen((open) => !open)}>
              {renderProfileAvatar()}<span>Profile</span>
            </button>
          )}
          {session && profileOpen && (
            <section className="planner-profile-popover" role="dialog" aria-label="Profile">
              <div className="planner-profile-summary">
                {renderProfileAvatar('planner-avatar planner-avatar-large')}
                <div><strong>{accountName}</strong><span>{session.user?.email}</span></div>
              </div>
              <input className="planner-photo-input" ref={profilePhotoInputRef} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Choose a profile photo" onChange={updateProfilePhoto} />
              <button type="button" className="planner-menu-action secondary" disabled={profilePhotoBusy} onClick={() => profilePhotoInputRef.current?.click()}>
                {profilePhotoBusy ? 'Updating photo…' : 'Change profile photo'}
              </button>
              {profilePhotoError && <p className="planner-alert" role="alert">{profilePhotoError}</p>}
              <button type="button" className="planner-menu-action" onClick={() => { setProfileOpen(false); setDialog({ type: 'signOut' }); }}>Sign out</button>
            </section>
          )}
        </div>
      </header>

      {!authSessionReady ? (
        <section className="planner-session-loading" role="status">Preparing your private planner…</section>
      ) : plannerIntroVisible ? (
        <PlannerWelcomeIntro onLogin={openPlannerLogin} />
      ) : !session ? (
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
            <form onSubmit={submitAuth} className="planner-auth-form">
              {authMode === 'signup' && <label className="planner-field"><span>Your name</span><input autoComplete="name" value={authName} onChange={(event) => setAuthName(event.target.value)} placeholder="How should we call you?" required /></label>}
              <label className="planner-field"><span>Email address</span><input type="email" autoComplete="email" value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} placeholder="you@example.com" required /></label>
              <label className="planner-field"><span>Password</span><input type="password" autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} placeholder={authMode === 'signup' ? 'At least 12 characters' : 'Your password'} minLength={authMode === 'signup' ? 12 : undefined} required /></label>
              {authError && <p className="planner-alert" role="alert">{authError}</p>}
              {authNotice && <p className="planner-notice" role="status">{authNotice}</p>}
              <button type="submit" className="planner-primary-button" disabled={authBusy || isSupabaseStub}>{authBusy ? 'One moment…' : authMode === 'signup' ? 'Create my planner' : 'Sign in'}</button>
              {isSupabaseStub && <p className="planner-setup-note">Planner accounts need Supabase credentials configured by the site owner.</p>}
            </form>
            <div className="planner-divider"><span>or</span></div>
            <button type="button" className="planner-google-button" onClick={signInWithGoogle} disabled={authBusy}>
              <svg className="planner-google-icon" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.91 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.73 7.18l7.74 6c4.52-4.18 7.03-10.34 7.03-17.65Z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-3-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.64 0 20.2 0 24s.92 7.36 2.55 10.78l7.98-6.19Z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.92-5.8l-7.74-6c-2.13 1.43-4.86 2.27-8.18 2.27-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
              </svg>
              Sign up or sign in with Google
            </button>
            <p className="planner-auth-switch">
              {authMode === 'signup' ? 'Already have a planner?' : 'New to the planner?'}{' '}
              <button type="button" onClick={() => { setAuthMode(authMode === 'signup' ? 'login' : 'signup'); setAuthError(''); setAuthNotice(''); }}>
                {authMode === 'signup' ? 'Sign in' : 'Create an account'}
              </button>
            </p>
            <button type="button" className="planner-install-link planner-auth-privacy-link" onClick={() => setDialog({ type: 'privacy' })}>Privacy &amp; Data Use</button>
            <button type="button" className="planner-install-link" onClick={installApp}>＋ Add the planner to your phone</button>
            {installHelp && <p className="planner-install-help">On iPhone or iPad: tap Share, then “Add to Home Screen”. On Android: open your browser menu and tap “Install app” or “Add to Home screen”.</p>}
          </div>
        </section>
      ) : lifeSuccessVisible ? (
        <div className="planner-dashboard planner-success-dashboard">
          <section className="planner-success-screen" aria-labelledby="planner-success-title">
            <span className="planner-success-mark" aria-hidden="true">✓</span>
            <p className="planner-eyebrow">YOUR REFLECTION IS SAVED</p>
            <h1 id="planner-success-title">You did it, {firstName}.</h1>
            <p>Your My Life reflection for {selectedYear} is saved. You’ve named what matters and where you want to grow.</p>
            <p className="planner-success-pronouns">{pronounNotice}</p>
            <div className="planner-success-next">
              <strong>Ready for your next step?</strong>
              <span>Carry last year’s lessons into your plans for {selectedYear}. Set your goals before building growth milestones.</span>
            </div>
            <button type="button" className="planner-primary-button" onClick={() => {
              setLifeSuccessVisible(false);
              setActiveTab('year');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}>Continue to Current Year <span aria-hidden="true">→</span></button>
          </section>
        </div>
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

      {session && !lifeSuccessVisible && (
        <nav className="planner-bottom-nav" aria-label="Planner sections">
          {[
            ['life', 'MY LIFE'],
            ['year', 'CURRENT YEAR'],
            ['growth', 'MY GROWTH'],
            ['more', 'MORE']
          ].map(([tab, title]) => (
            <button type="button" key={tab} className={activeTab === tab ? 'is-active' : ''} disabled={(tab === 'year' && !canOpenCurrentYear) || (tab === 'growth' && !canOpenGrowth)} aria-label={tab === 'year' && !canOpenCurrentYear ? 'Complete and save My Life to unlock Current Year' : tab === 'growth' && !canOpenGrowth ? 'Complete and save Current Year goals to unlock My Growth' : title} onClick={() => { if (tab === 'more') setMoreSection('home'); setActiveTab(tab); window.scrollTo({ top: 0, behavior: 'smooth' }); }} aria-current={activeTab === tab ? 'page' : undefined}>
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
          <section className={`planner-modal ${dialog.type === 'privacy' ? 'planner-privacy-modal' : ''}`} role="dialog" aria-modal="true" aria-labelledby="planner-modal-title">
            <button className="planner-modal-close" type="button" aria-label="Close dialog" onClick={() => setDialog(null)}>×</button>
            {dialog.type === 'privacy' && (
              <div className="planner-privacy-content">
                <p className="planner-eyebrow">YOUR DATA, USED WITH CARE</p>
                <h2 id="planner-modal-title">Privacy &amp; Data Use</h2>
                <p>{legalDocuments.privacy.introduction}</p>
                <section>
                  <h3>Your planner information</h3>
                  <p>Your name, gender, pronouns, reflections, annual plans, goals, milestone dates and progress statuses are stored with your account so the planner can save and restore your work.</p>
                  <p>PAZ uses this information to provide the planner features. It is not sold. Please avoid adding details you would not want stored in an online account.</p>
                </section>
                {legalDocuments.privacy.sections.map((section) => (
                  <section key={section.title}>
                    <h3>{section.title}</h3>
                    {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                  </section>
                ))}
              </div>
            )}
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
