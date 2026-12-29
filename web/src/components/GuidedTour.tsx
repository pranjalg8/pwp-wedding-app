import { useHinglish } from '../hooks/useLanguage';
import { Icon, type IconName } from './Icon';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, CloseButton, Group, Paper, Progress, Stack, Text } from '@mantine/core';
import { TourContext } from '../hooks/useTour';

// A guided tour of the planner for someone new. Each stop opens a page and a card explains what it is for and how
// it connects to the rest, in the order work flows: decide (tasks), organise (areas, functions, guests), pay
// (budget), look things up (knowledge), then share and review. It can be
// started again from the menu.

type Stop = { to: string; icon: IconName; title: string; body: string };

function tourStops(hx: ReturnType<typeof useHinglish>): Stop[] {
  return [
    {
      to: '/',
      icon: 'heart',
      title: hx('Welcome to the planner', 'Planner mein swagat hai'),
      body: hx(
        'This is where Pranjal and Paridhi keep the whole wedding in one place: what to decide, what to pay, who is coming and where they stay. The tour opens each page in the order things flow. It takes about two minutes, and you can leave at any time.',
        'Is chhote tour mein dekhein ki shaadi ka plan, mehmaan aur paise kaise sambhaalein. Kabhi bhi tour band kar sakte hain.',
      ),
    },
    {
      to: '/',
      icon: 'home',
      title: hx('Home: today at a glance', 'Aaj ka plan'),
      body: hx(
        'The countdown, what is due next, what still needs a decision, alerts and money so far. Further down, the Timeline lays out every dated task, payment and function up to the honeymoon. Tap any line on it to jump to where that thing is handled.',
        'Home par gaadi, kamre aur check-in seedhe kholein. Neeche zaroori kaam, kharcha aur aane waali tareekhein dekhein.',
      ),
    },
    {
      to: '/tasks',
      icon: 'tasks',
      title: hx('Tasks: deciding things', 'Kaam aur faisle'),
      body: hx(
        'Every job is a task with an owner, a priority and a due date. Open one to compare its options (a venue, a photographer, an outfit), read the chat messages it came from, and mark the option you chose.',
        'Har kaam ki zimmedaari aur aakhri tareekh dekhein. Options milaakar apni pasand chunein.',
      ),
    },
    {
      to: '/areas',
      icon: 'areas',
      title: hx('Areas: the same work by topic', 'Ek jagah saari jaankari'),
      body: hx(
        'Tasks, options and notes grouped by topic, such as stay, food, outfits, jewellery and the new home. Use it when you want everything about one subject together.',
        'Rehna, khaana, kapde aur gehne jaise har hisse ke kaam, options aur notes yahaan milenge.',
      ),
    },
    {
      to: '/functions',
      icon: 'functions',
      title: hx('Functions: the wedding days', 'Kab kya hoga?'),
      body: hx(
        'Each event with its date, part of the day, colours and replies. "Pick looks together" lets you both swipe on colours and outfits, and "Results" shows where you agree.',
        'Har function ki jagah, samay aur kapde dekhein. Kaam, kapde aur khaane ka andaaza bhi yaheen khulta hai.',
      ),
    },
    {
      to: '/guests',
      icon: 'guests',
      title: hx('Guests: who is coming and where they sleep', 'Mehmaan aur jawaab'),
      body: hx(
        'Households, who is invited to which day, and their replies. The rooms view places each household in a hotel room for each night.',
        'Kis ghar ko kab bulaaya, kaun aa raha hai aur kaun kahaan rukega, sab yahaan dekhein.',
      ),
    },
    {
      to: '/budget',
      icon: 'budget',
      title: hx('Budget: paying for it', 'Kharcha'),
      body: hx(
        'What is paid, what is still to pay and when, how it splits between Pranjal and Paridhi, and whether each month is covered.',
        'Kitna diya, kitna baaki hai aur kab dena hai? Dono ka hissa aur har mahine ki zaroorat dekhein.',
      ),
    },
    {
      to: '/knowledge',
      icon: 'knowledge',
      title: hx('Knowledge: quick answers', 'Jaldi jawaab'),
      body: hx(
        'A short reference for dates, stay and food, money rules and the home move. The "Ask" button in the corner answers questions from these pages. Vendors, next to it in the menu, lists everyone being paid.',
        'Tareekhein, khaana aur rehne ki jaankari yahaan hai. Sawaal poochhne ke liye Menu kholein.',
      ),
    },
    {
      to: '/honeymoon',
      icon: 'honeymoon',
      title: hx('Honeymoon', 'Honeymoon'),
      body: hx(
        'The trip after the wedding: the day-by-day itinerary, "Getting there" for flights and routes, and a swipe deck for places and stays.',
        'Har din ka plan, flights, raaste aur rehne ki jagah chunein.',
      ),
    },
    {
      to: '/activity',
      icon: 'bell',
      title: hx('Activity: what changed and what is waiting', 'Kya badla?'),
      body: hx(
        'History records every edit. Suggestions holds changes Claude proposes from new chat messages and bill photos; nothing changes until one of you accepts. "What\'s new" lists each version of the planner.',
        'Pichhle badlaav, naye sujhaav aur app ke updates dekhein. Sujhaav manzoor karne par hi lagu honge.',
      ),
    },
    {
      to: '/share',
      icon: 'share',
      title: hx('Share: show family a part of it', 'Kya share karein?'),
      body: hx(
        'Make a link to just the sections you choose. Family and vendors open it without signing in, links expire within 3 days, and you can revoke one at any time.',
        'Sirf chune hue hisse share karein. Bina sign in ke link khulega. Yeh 3 din ke andar band hoga. Aap ise pehle bhi band kar sakte hain.',
      ),
    },
    {
      to: '/',
      icon: 'lock',
      title: hx('Reading is open, editing needs the PIN', 'Badlaav ke liye PIN'),
      body: hx(
        'You can view the sections available to your account. To add or change something, press an Add or Edit button or the lock in the header and enter the PIN. Editing locks itself after 30 minutes without activity. That is the tour; you can take it again from the menu.',
        'Badalne ya jodne ke liye PIN daalein. 30 minute tak kuch na karne par phir lock ho jaayega. Tour Menu se dobara dekh sakte hain.',
      ),
    },
  ];
}

const cardStyle = {
  position: 'fixed',
  right: 16,
  // Clear the persistent tab bar.
  bottom: 'calc(12px + max(var(--bottom-nav-height, 0px), env(safe-area-inset-bottom)))',
  width: 'min(380px, calc(100vw - 32px))',
  maxHeight: '50dvh',
  overflowY: 'auto',
  zIndex: 200,
} as const;

export function TourProvider({ children }: { children: ReactNode }) {
  const hx = useHinglish();
  const TOUR_STOPS = useMemo(() => tourStops(hx), [hx]);

  const navigate = useNavigate();
  const [step, setStep] = useState<number | null>(null);

  const go = useCallback(
    (i: number) => {
      setStep(i);
      navigate(TOUR_STOPS[i].to);
      window.scrollTo({ top: 0 });
    },
    [navigate, TOUR_STOPS],
  );

  const start = useCallback(() => {
    go(0);
  }, [go]);

  const end = useCallback(() => {
    setStep(null);
  }, []);

  // Escape leaves the tour; the arrow keys move between stops (ignored while typing in a field).
  useEffect(() => {
    if (step === null) return;
    function onKey(ev: KeyboardEvent) {
      const t = ev.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (ev.key === 'Escape') end();
      else if (ev.key === 'ArrowRight' && step !== null && step < TOUR_STOPS.length - 1) go(step + 1);
      else if (ev.key === 'ArrowLeft' && step !== null && step > 0) go(step - 1);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, go, end, TOUR_STOPS]);

  const value = useMemo(() => ({ start, active: step !== null }), [start, step]);
  const stop = step === null ? null : TOUR_STOPS[step];
  const last = step === TOUR_STOPS.length - 1;

  return (
    <TourContext.Provider value={value}>
      {children}

      {stop && step !== null && (
        <Paper
          shadow="xl"
          radius="md"
          p="md"
          withBorder
          style={cardStyle}
          role="dialog"
          aria-live="polite"
          aria-label={`Tour, stop ${step + 1} of ${TOUR_STOPS.length}`}
        >
          <Stack gap="xs">
            <Group justify="space-between" align="center" wrap="nowrap" gap="xs">
              <Text size="xs" c="dimmed" fw={600}>
                Tour · {step + 1} / {TOUR_STOPS.length}
              </Text>
              <CloseButton size="xl" onClick={end} aria-label={hx('End the tour', 'Tour band karein')} />
            </Group>
            <Progress
              aria-label={hx('Tour progress', 'Kitna tour hua')}
              value={((step + 1) / TOUR_STOPS.length) * 100}
              size="xs"
              color="rose"
            />
            <Group gap="xs" wrap="nowrap" align="flex-start">
              <Icon name={stop.icon} size={28} />
              <Box style={{ minWidth: 0 }}>
                <Text fw={600} lh={1.3}>
                  {stop.title}
                </Text>
                <Text size="sm" mt={4}>
                  {stop.body}
                </Text>
              </Box>
            </Group>
            <Group justify="space-between" mt={4}>
              <Button size="xs" variant="subtle" color="gray" onClick={() => go(step - 1)} disabled={step === 0}>
                {hx('Back', 'Wapas')}
              </Button>
              <Button size="xs" color="rose" onClick={() => (last ? end() : go(step + 1))}>
                {last ? hx('Finish', 'Poora karein') : hx('Next', 'Aage')}
              </Button>
            </Group>
          </Stack>
        </Paper>
      )}
    </TourContext.Provider>
  );
}
