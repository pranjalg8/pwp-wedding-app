import { Icon, type IconName } from './components/Icon';
import { Names } from './components/Names';
import { HashRouter, Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Suspense, lazy, useState, type ComponentType, type LazyExoticComponent } from 'react';
import { AppShell, Box, Burger, Button, Divider, Drawer, Group, Loader, Menu, Paper, Stack, Text, Title } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { useAuth } from './hooks/useAuth';
import { useProfile } from './hooks/useProfile';
import { supabase } from './lib/supabase';
import { EditModeProvider } from './components/EditModeProvider';
import { PinGateButton, PinGateIcon } from './components/PinGate';
import { DeviceNicknameModal } from './components/DeviceNickname';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BottomNav } from './components/BottomNav';
import { FamilyNav } from './components/FamilyNav';
import { LanguageProvider, ReadingMenu } from './components/Language';
import { useLanguage } from './hooks/useLanguage';
import { Welcome } from './components/Welcome';
import { FamilyMenu, FamilySchedule, FamilyUnavailable } from './components/FamilyPages';
import { RouteTools } from './components/RouteTools';
import { TourProvider } from './components/GuidedTour';
import { useTour } from './hooks/useTour';
import { getDeviceNickname } from './lib/device';
import { reloadOnceForNewVersion } from './lib/chunkReload';
import { usePendingSuggestions } from './hooks/usePendingSuggestions';
import { useUnseenUpdates } from './hooks/useUpdates';
import { useFeature } from './hooks/useFeature';

// Every page is its own file, loaded the first time it is opened, so the first screen arrives quickly.
type PageOf<M, K extends keyof M> = M[K] extends ComponentType<infer P> ? ComponentType<P> : never;

function lazyPage<M, K extends keyof M>(load: () => Promise<M>, name: K): LazyExoticComponent<PageOf<M, K>> {
  return lazy(async () => ({ default: (await load())[name] as PageOf<M, K> }));
}

const CheckIn = lazy(() => import('./pages/CheckIn'));
const FamilyActions = lazy(() => import('./pages/FamilyActions'));
const Shagun = lazy(() => import('./pages/Shagun'));
const Lookup = lazyPage(() => import('./pages/Lookup'), 'Lookup');
const TransportPage = lazyPage(() => import('./pages/WeddingWeek'), 'TransportPage');
const Login = lazyPage(() => import('./pages/Login'), 'Login');
const Home = lazyPage(() => import('./pages/Home'), 'Home');
const Dashboard = lazyPage(() => import('./pages/Dashboard'), 'Dashboard');
const Tasks = lazyPage(() => import('./pages/Tasks'), 'Tasks');
const TaskDetail = lazyPage(() => import('./pages/TaskDetail'), 'TaskDetail');
const TopicDetail = lazyPage(() => import('./pages/TopicDetail'), 'TopicDetail');
const Budget = lazyPage(() => import('./pages/Budget'), 'Budget');
const Vendors = lazyPage(() => import('./pages/Vendors'), 'Vendors');
const Knowledge = lazyPage(() => import('./pages/Knowledge'), 'Knowledge');
const Functions = lazyPage(() => import('./pages/Functions'), 'Functions');
const FunctionResults = lazyPage(() => import('./pages/FunctionResults'), 'FunctionResults');
const Swipe = lazyPage(() => import('./pages/Swipe'), 'Swipe');
const Guests = lazyPage(() => import('./pages/Guests'), 'Guests');
const InviteHub = lazyPage(() => import('./pages/InviteHub'), 'InviteHub');
const InviteCards = lazyPage(() => import('./pages/InviteCards'), 'InviteCards');
const WeddingWeek = lazyPage(() => import('./pages/WeddingWeek'), 'WeddingWeek');
const HoneymoonLayout = lazyPage(() => import('./components/HoneymoonLayout'), 'HoneymoonLayout');
const HoneymoonItinerary = lazyPage(() => import('./pages/HoneymoonItinerary'), 'HoneymoonItinerary');
const Travel = lazyPage(() => import('./pages/Travel'), 'Travel');
const ActivityLayout = lazyPage(() => import('./components/ActivityLayout'), 'ActivityLayout');
const Activity = lazyPage(() => import('./pages/Activity'), 'Activity');
const Suggestions = lazyPage(() => import('./pages/Suggestions'), 'Suggestions');
const Updates = lazyPage(() => import('./pages/Updates'), 'Updates');
const ShareLinks = lazyPage(() => import('./pages/ShareLinks'), 'ShareLinks');
const SharedView = lazyPage(() => import('./pages/SharedView'), 'SharedView');
const Wishlist = lazyPage(() => import('./pages/Wishlist'), 'Wishlist');
const GiftWishlist = lazyPage(() => import('./pages/GiftWishlist'), 'GiftWishlist');
const AskKb = lazyPage(() => import('./components/AskKb'), 'AskKb');
const MyFeed = lazyPage(() => import('./pages/MyFeed'), 'MyFeed');

// Vite reports a page file that failed to preload, usually because a new version was deployed while this tab was
// open. Reload once to pick up the new files (the guard in reloadOnceForNewVersion stops a reload loop).
window.addEventListener('vite:preloadError', (event) => {
  if (reloadOnceForNewVersion()) event.preventDefault();
});

const pageLoader = (
  <Group justify="center" mt={100}>
    <Loader color="rose" />
  </Group>
);

// Catches a crashed page; moving to another page clears the error.
function RouteBoundary({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>;
}

type NavItem = { to: string; label: string; icon: IconName; end?: boolean };

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Plan',
    items: [
      { to: '/', label: 'Home', icon: 'home', end: true },
      { to: '/find', label: 'Find a guest', icon: 'search' },
      { to: '/transport', label: 'Transport', icon: 'car' },
      { to: '/rooms', label: 'Rooms', icon: 'stay' },
      { to: '/check-in', label: 'Check-in', icon: 'check' },
      { to: '/family-actions', label: 'Family tasks and outfits', icon: 'outfits' },
      { to: '/tasks', label: 'Tasks', icon: 'tasks' },
      { to: '/areas', label: 'Areas', icon: 'areas' },
      { to: '/functions', label: 'Functions', icon: 'functions' },
      { to: '/guests', label: 'Guests', icon: 'guests' },
      { to: '/week', label: 'Wedding week', icon: 'week' },
    ],
  },
  {
    label: 'Money and people',
    items: [
      { to: '/budget', label: 'Budget', icon: 'budget' },
      { to: '/shagun', label: 'Shagun', icon: 'gift' },
      { to: '/vendors', label: 'Vendors', icon: 'vendors' },
      { to: '/knowledge', label: 'Knowledge', icon: 'knowledge' },
      { to: '/honeymoon', label: 'Honeymoon', icon: 'honeymoon' },
    ],
  },
  {
    label: 'Share and history',
    items: [
      { to: '/wishlist', label: 'Gift wishlist', icon: 'gift' },
      { to: '/share', label: 'Share', icon: 'share' },
      { to: '/activity', label: 'Activity', icon: 'bell' },
    ],
  },
];

// Pages that have their own tab in the phone tab bar; anything else lights up "More".
const TAB_PATHS = ['/transport', '/guests', '/budget'];

// The same grouped list is used in the desktop sidebar and in the phone drawer.
// Shown only to profiles granted the 'my_feed' feature.
const FEED_GROUP: { label: string; items: NavItem[] } = {
  label: 'Mine',
  items: [{ to: '/feed', label: 'My feed', icon: 'feed', end: false }],
};

function NavLinks({ onNavigate, pending = 0 }: { onNavigate?: () => void; pending?: number }) {
  const hasFeed = useFeature('my_feed');
  const groups = hasFeed ? [...NAV_GROUPS, FEED_GROUP] : NAV_GROUPS;
  const { t } = useLanguage();
  const labels: Record<string, [string, string]> = {
    Plan: ['Shaadi ki taiyaari', 'शादी की तैयारी'],
    Home: ['Home', 'होम'],
    Tasks: ['Baaki kaam', 'बाकी काम'],
    Areas: ['Kaam ke hisse', 'काम के भाग'],
    'Family tasks and outfits': ['Kaam aur kapde', 'काम और कपड़े'],
    Shagun: ['Shagun', 'शगुन'],
    Functions: ['Functions', 'कार्यक्रम'],
    Guests: ['Mehmaan', 'मेहमान'],
    'Check-in': ['Kaun aa gaya?', 'कौन आ गया?'],
    Transport: ['Gaadi', 'गाड़ी'],
    Rooms: ['Kamre', 'कमरे'],
    'Find a guest': ['Mehmaan dhoondhein', 'मेहमान खोजें'],
    'Wedding week': ['Shaadi ka hafta', 'शादी का हफ़्ता'],
    'Money and people': ['Paise aur log', 'पैसे और लोग'],
    Budget: ['Kharcha', 'खर्चा'],
    Vendors: ['Vendors', 'वेंडर'],
    Knowledge: ['Shaadi ki jaankari', 'शादी की जानकारी'],
    Honeymoon: ['Honeymoon', 'हनीमून'],
    'Share and history': ['Share aur record', 'साझा करें और रिकॉर्ड देखें'],
    'Gift wishlist': ['Gift list', 'उपहार सूची'],
    Share: ['Share karein', 'साझा करें'],
    Activity: ['Kya badla?', 'क्या बदला?'],
    Mine: ['Mera', 'मेरा'],
    'My feed': ['Meri feed', 'मेरी फ़ीड'],
  };
  const name = (en: string) => t(en, ...labels[en]);

  return (
    <Stack gap={24}>
      {groups.map((group) => (
        <Stack key={group.label} gap={2}>
          <Text size="sm" c="dimmed" px={10} mb={6}>
            {name(group.label)}
          </Text>
          {group.items.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} onClick={onNavigate} style={{ textDecoration: 'none' }}>
              {({ isActive }) => (
                <span className="nav-row" data-active={isActive || undefined}>
                  <Icon name={n.icon} />
                  <span className="nav-label">{name(n.label)}</span>
                  {n.to === '/activity' && pending > 0 && <span className="nav-count">{pending}</span>}
                </span>
              )}
            </NavLink>
          ))}
        </Stack>
      ))}
    </Stack>
  );
}

// A button, not a link to #main: the hash is the route.
function SkipLink() {
  const { t } = useLanguage();
  return (
    <button type="button" className="skip-link" onClick={() => document.getElementById('main')?.focus()}>
      {t('Skip to content', 'Seedha page par jaayein', 'सीधे पेज पर जाएँ')}
    </button>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { profile } = useProfile();
  const { t } = useLanguage();
  const [askOpen, setAskOpen] = useState(false);
  const [drawerOpened, { toggle, close }] = useDisclosure(false);
  const [nameOpened, nameHandlers] = useDisclosure(false);
  const [nickname, setNickname] = useState(getDeviceNickname());
  const pending = usePendingSuggestions() + useUnseenUpdates();
  const hasFeed = useFeature('my_feed');
  const tour = useTour();
  const { pathname } = useLocation();
  const onTab = pathname === '/' || TAB_PATHS.some((p) => pathname === p || pathname.startsWith(p + '/'));

  return (
    <AppShell
      header={{ height: 60 }}
      navbar={{ width: 232, breakpoint: 'lg', collapsed: { mobile: true } }}
      padding={{ base: 'sm', sm: 'md', md: 'lg' }}
    >
      <SkipLink />
      <AppShell.Header className="app-chrome">
        <div className="reader-header">
          <Burger opened={drawerOpened} onClick={toggle} hiddenFrom="lg" size="sm" aria-label={t('Menu', 'Menu', 'मेन्यू')} />
          <Brand />
          <div className="reader-tools">
            <ReadingMenu />
            <Box hiddenFrom="lg">
              <PinGateIcon />
            </Box>
            <Group visibleFrom="lg" gap="xs" wrap="nowrap">
              <PinGateButton />
              <Menu position="bottom-end" width={220}>
                <Menu.Target>
                  <Button variant="subtle" color="gray" size="sm" rightSection={<Icon name="down" size={14} />}>
                    {profile?.display_name}
                  </Button>
                </Menu.Target>
                <Menu.Dropdown>
                  <Menu.Label>
                    {nickname ? nickname : t('Unnamed device', 'Device ka naam nahi hai', 'डिवाइस का नाम नहीं है')}
                  </Menu.Label>
                  <Menu.Item onClick={nameHandlers.open}>
                    {nickname
                      ? t('Rename this device', 'Device ka naam badlein', 'डिवाइस का नाम बदलें')
                      : t('Name this device', 'Device ka naam dein', 'डिवाइस का नाम दें')}
                  </Menu.Item>
                  <Menu.Item onClick={tour.start}>{t('Take the tour', 'Tour dekhein', 'परिचय देखें')}</Menu.Item>
                  <Menu.Item component="a" href="../">
                    {t('Classic planner · v1', 'Purana planner · v1', 'पुराना प्लानर · v1')}
                  </Menu.Item>
                  <Menu.Divider />
                  <Menu.Item color="red" onClick={() => supabase.auth.signOut()}>
                    {t('Sign out', 'Sign out karein', 'साइन आउट करें')}
                  </Menu.Item>
                </Menu.Dropdown>
              </Menu>
            </Group>
          </div>
        </div>
      </AppShell.Header>

      <AppShell.Navbar p="md" className="app-chrome" style={{ overflowY: 'auto' }}>
        <NavLinks pending={pending} />
        <Button mt="md" variant="light" onClick={() => setAskOpen(true)}>
          {t('Ask', 'Sawaal poochhein', 'सवाल पूछें')}
        </Button>
      </AppShell.Navbar>

      <Drawer opened={drawerOpened} onClose={close} size="xs" title={profile?.display_name} hiddenFrom="lg">
        <Stack>
          <NavLinks onNavigate={close} pending={pending} />
          <Button
            variant="light"
            onClick={() => {
              close();
              setAskOpen(true);
            }}
          >
            {t('Ask', 'Sawaal poochhein', 'सवाल पूछें')}
          </Button>
          <Divider />
          <Stack gap="xs" align="stretch">
            <Button
              variant="subtle"
              color="gray"
              onClick={() => {
                close();
                tour.start();
              }}
            >
              {t('Take the tour', 'Tour dekhein', 'परिचय देखें')}
            </Button>
            <Button variant="subtle" color="gray" onClick={nameHandlers.open}>
              {nickname ? nickname : t('Name this device', 'Device ka naam dein', 'डिवाइस का नाम दें')}
            </Button>
            <Button component="a" variant="light" href="../">
              {t('Classic planner · v1', 'Purana planner · v1', 'पुराना प्लानर · v1')}
            </Button>
            <PinGateButton />
          </Stack>
          <Divider />
          <Button variant="subtle" color="gray" onClick={() => supabase.auth.signOut()}>
            {t('Sign out', 'Sign out karein', 'साइन आउट करें')}
          </Button>
        </Stack>
      </Drawer>

      <DeviceNicknameModal opened={nameOpened} onClose={nameHandlers.close} onSaved={setNickname} />

      <AppShell.Main id="main" tabIndex={-1} className="app-main">
        <RouteTools />
        {children}
      </AppShell.Main>
      <BottomNav onMore={toggle} moreActive={drawerOpened || !onTab} pending={pending} showFeed={hasFeed} />
      <Suspense fallback={null}>
        <AskKb opened={askOpen} setOpened={setAskOpen} />
      </Suspense>
    </AppShell>
  );
}

function Brand() {
  return (
    <Link className="reader-logo" to="/">
      <Names />
      <strong>PwP</strong>
    </Link>
  );
}
function FamilyApp() {
  const { t } = useLanguage();
  return (
    <EditModeProvider>
      <AppShell header={{ height: 60 }} padding={{ base: 'sm', sm: 'md' }}>
        <SkipLink />
        <AppShell.Header className="app-chrome">
          <div className="reader-header">
            <Brand />
            <div className="reader-tools">
              <ReadingMenu />
              <PinGateIcon />
              <Button component={Link} to="/menu" variant="subtle" px={6} aria-label={t('Menu', 'Menu', 'मेन्यू')}>
                <Icon name="more" size={24} />
              </Button>
            </div>
          </div>
        </AppShell.Header>
        <AppShell.Main id="main" tabIndex={-1} className="app-main">
          <RouteTools />
          <RouteBoundary>
            <Suspense fallback={pageLoader}>
              <Routes>
                <Route path="/" element={<Welcome family />} />
                <Route path="/menu" element={<FamilyMenu />} />
                <Route path="/check-in" element={<CheckIn />} />
                <Route path="/family-actions" element={<FamilyActions />} />
                <Route path="/functions" element={<FamilySchedule />} />
                <Route path="/rooms" element={<Lookup rooms />} />
                <Route path="/find" element={<Lookup />} />
                <Route path="/transport" element={<TransportPage />} />
                <Route path="/week" element={<LegacyTransport />} />
                <Route path="/guests" element={<Guests />} />
                <Route path="/guests/invitations" element={<InviteHub />} />
                <Route path="/guests/cards" element={<InviteCards />} />
                <Route path="*" element={<FamilyUnavailable />} />
              </Routes>
            </Suspense>
          </RouteBoundary>
        </AppShell.Main>
        <FamilyNav />
      </AppShell>
    </EditModeProvider>
  );
}
function LegacyTransport() {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  if (params.get('tab') === 'checkin') {
    params.delete('tab');
    return <Navigate replace to={'/check-in?' + params.toString()} />;
  }
  return <Navigate replace to={'/transport' + search} />;
}
function WeekRoute() {
  const { search } = useLocation();
  return new URLSearchParams(search).has('guest') ? <LegacyTransport /> : <WeddingWeek />;
}
function NotAllowed() {
  const { t } = useLanguage();
  return (
    <Box className="brand-backdrop">
      <Paper p="xl" maw={420} w="100%" ta="center">
        <Title order={1}>
          <Names />
        </Title>
        <Text mt="md">
          {t("Your account isn't on the allowed list yet.", 'Abhi aapko access nahi mila hai.', 'अभी आपको अनुमति नहीं मिली है।')}
        </Text>
        <Text size="sm" c="dimmed" mt={4}>
          {t(
            'Ask Pranjal to add your profile in Supabase, then sign in again.',
            'Pranjal se profile judwaakar phir sign in karein.',
            'प्रांजल से प्रोफ़ाइल जुड़वाकर फिर साइन इन करें।',
          )}
        </Text>
        <Button variant="subtle" color="gray" mt="lg" onClick={() => supabase.auth.signOut()}>
          {t('Sign out', 'Sign out karein', 'साइन आउट करें')}
        </Button>
      </Paper>
    </Box>
  );
}

function AuthedApp() {
  const { profile, loading } = useProfile();

  if (loading) return pageLoader;
  if (!profile) return <NotAllowed />;
  if (profile.role === 'family') return <FamilyApp />;

  return (
    <EditModeProvider>
      <TourProvider>
        <Shell>
          <RouteBoundary>
            <Suspense fallback={pageLoader}>
              <Routes>
                <Route
                  path="/"
                  element={
                    <Stack gap="lg">
                      <Welcome family={false} />
                      <Suspense fallback={pageLoader}>
                        <Home />
                      </Suspense>
                    </Stack>
                  }
                />
                <Route path="/rooms" element={<Lookup rooms />} />
                <Route path="/find" element={<Lookup />} />
                <Route path="/transport" element={<TransportPage />} />
                <Route path="/feed" element={<MyFeed />} />
                <Route path="/tasks" element={<Tasks />} />
                <Route path="/tasks/:taskId" element={<TaskDetail />} />
                <Route path="/areas" element={<Dashboard />} />
                <Route path="/topics/:topicKey" element={<TopicDetail />} />
                <Route path="/shagun" element={<Shagun />} />
                <Route path="/budget" element={<Budget />} />
                <Route path="/share" element={<ShareLinks />} />
                <Route path="/wishlist" element={<Wishlist />} />
                <Route path="/vendors" element={<Vendors />} />
                <Route path="/knowledge" element={<Knowledge />} />
                <Route path="/check-in" element={<CheckIn />} />
                <Route path="/family-actions" element={<FamilyActions />} />
                <Route path="/functions" element={<Functions />} />
                <Route path="/guests" element={<Guests />} />
                <Route path="/guests/invitations" element={<InviteHub />} />
                <Route path="/guests/cards" element={<InviteCards />} />
                <Route path="/week" element={<WeekRoute />} />
                <Route path="/functions/swipe" element={<Swipe scope="wedding" />} />
                <Route path="/functions/results" element={<FunctionResults />} />
                <Route path="/honeymoon" element={<HoneymoonLayout />}>
                  <Route index element={<HoneymoonItinerary />} />
                  <Route path="travel" element={<Travel />} />
                  <Route path="swipe" element={<Swipe />} />
                </Route>
                <Route path="/travel" element={<Navigate to="/honeymoon/travel" replace />} />
                <Route path="/swipe" element={<Navigate to="/honeymoon/swipe" replace />} />
                <Route path="/activity" element={<ActivityLayout />}>
                  <Route index element={<Activity />} />
                  <Route path="suggestions" element={<Suggestions />} />
                  <Route path="updates" element={<Updates />} />
                </Route>
                <Route path="*" element={<Navigate to="/" />} />
              </Routes>
            </Suspense>
          </RouteBoundary>
        </Shell>
      </TourProvider>
    </EditModeProvider>
  );
}

function PublicReader({ children }: { children: React.ReactNode }) {
  return (
    <LanguageProvider account="public" family={false}>
      <Group justify="flex-end" p="xs">
        <ReadingMenu />
      </Group>
      {children}
    </LanguageProvider>
  );
}

export default function App() {
  const { session, loading } = useAuth();
  const { profile } = useProfile();
  const account = session?.user.id ?? 'login';
  const family = profile?.role === 'family';

  return (
    <HashRouter>
      <ErrorBoundary>
        <Suspense fallback={pageLoader}>
          <Routes>
            {/* Opened from a share link: no planner login, and it must not wait for one. */}
            <Route
              path="/s/:token"
              element={
                <PublicReader>
                  <SharedView />
                </PublicReader>
              }
            />
            {/* The gift wishlist friends open from a link: public, no planner login. */}
            <Route
              path="/gifts"
              element={
                <PublicReader>
                  <GiftWishlist />
                </PublicReader>
              }
            />
            <Route
              path="*"
              element={
                loading ? (
                  pageLoader
                ) : (
                  <LanguageProvider key={account + String(family)} account={account} family={family}>
                    {session ? <AuthedApp /> : <Login />}
                  </LanguageProvider>
                )
              }
            />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </HashRouter>
  );
}
