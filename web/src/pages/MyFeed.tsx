import { plannerTerm } from '../lib/plannerTerms';
import { useHinglish } from '../hooks/useLanguage';
import { Icon } from '../components/Icon';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLoad } from '../hooks/useLoad';
import { Badge, Button, Card, Chip, Group, Loader, Paper, SegmentedControl, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { PageHeader } from '../components/PageHeader';
import { FeedDeck } from '../components/FeedDeck';
import { FeedList } from '../components/FeedList';
import { useProfile } from '../hooks/useProfile';
import {
  ACTION_LABEL,
  DIR_ACTION,
  DOMAIN_LABEL,
  KIND_META,
  applyAction,
  dueLabel,
  isLive,
  loadActionDays,
  loadFeed,
  nextQuietSlot,
  slotLabel,
  type FeedAction,
  type FeedCard,
  type FeedStatus,
  type SwipeDir,
} from '../lib/feed';

type Undo = { card: FeedCard; action: FeedAction };
type Shelf = 'focus' | 'waiting' | 'snoozed';
type View = 'swipe' | 'list';

const VIEW_KEY = 'myfeed.view';
function savedView(): View {
  try {
    return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'swipe';
  } catch {
    return 'swipe';
  }
}

const SHELF_LABEL: Record<Shelf, string> = { focus: 'Focus', waiting: 'Waiting', snoozed: 'Later' };

function ShelfRow({ card, onBack, onDone }: { card: FeedCard; onBack: () => void; onDone: () => void }) {
  const h = useHinglish();
  const due = dueLabel(card.due_date);
  return (
    <Card withBorder p="sm">
      <Group justify="space-between" wrap="nowrap" align="flex-start" gap="sm">
        <div style={{ minWidth: 0, flex: 1 }}>
          <Text size="sm" fw={500} lineClamp={2}>
            {card.title}
          </Text>
          <Group gap={6} mt={4}>
            <Badge size="xs" color={KIND_META[card.kind].color} variant="light">
              {plannerTerm(h, KIND_META[card.kind].label)}
            </Badge>
            {due && (
              <Badge size="xs" color={due.color} variant="light">
                {plannerTerm(h, due.text)}
              </Badge>
            )}
            {card.status === 'snoozed' && card.snooze_until && (
              <Text size="xs" c="dimmed">
                {h('back', 'wapas')} {plannerTerm(h, slotLabel(new Date(card.snooze_until)))}
              </Text>
            )}
            <Text size="xs" c="dimmed">
              {card.chat_name}
            </Text>
          </Group>
        </div>
        <Group gap={4} wrap="nowrap">
          <Button size="compact-xs" variant="subtle" color="gray" onClick={onBack}>
            {h('To feed', 'Feed par lautein')}
          </Button>
          <Button size="compact-xs" variant="light" color="teal" onClick={onDone}>
            {h('Done', 'Ho gaya')}
          </Button>
        </Group>
      </Group>
    </Card>
  );
}

export function MyFeed() {
  const h = useHinglish();
  const { profile } = useProfile();
  const [cards, setCards] = useState<FeedCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [domain, setDomain] = useState<string>('all');
  const [undo, setUndo] = useState<Undo[]>([]);
  const [stats, setStats] = useState({ today: 0, streak: 0 });
  const [shelf, setShelf] = useState<Shelf>('focus');
  const [now, setNow] = useState(() => Date.now());
  const [view, setViewState] = useState<View>(savedView);

  function setView(v: View) {
    setViewState(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      // per-device convenience only
    }
  }

  const refresh = useCallback(async () => {
    try {
      setCards(await loadFeed());
      if (profile) setStats(await loadActionDays(profile.id));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [profile]);

  useLoad(() => refresh(), profile?.id ?? null);

  useEffect(() => {
    // New cards arrive every 15 minutes from the Mac; reload when the app comes back to the front.
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        setNow(Date.now());
        void refresh();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    const t = setInterval(() => setNow(Date.now()), 60000); // wake snoozed cards on time
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(t);
    };
  }, [refresh]);

  const live = useMemo(
    () => (cards ?? []).filter((c) => isLive(c, now) && (domain === 'all' || c.domain === domain)),
    [cards, domain, now],
  );

  const domains = useMemo(() => {
    const n = new Map<string, number>();
    for (const c of cards ?? []) if (isLive(c, now)) n.set(c.domain ?? 'other', (n.get(c.domain ?? 'other') ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1]);
  }, [cards, now]);

  const shelves = useMemo(() => {
    const pick = (s: FeedStatus) => (cards ?? []).filter((c) => c.status === s && !(s === 'snoozed' && isLive(c, now)));
    return { focus: pick('focus'), waiting: pick('waiting'), snoozed: pick('snoozed') };
  }, [cards, now]);

  async function act(card: FeedCard, action: FeedAction, prev?: FeedStatus) {
    const before = cards;
    try {
      const optimistic: FeedCard = {
        ...card,
        status:
          action === 'undo'
            ? (prev ?? 'open')
            : ({ done: 'done', snooze: 'snoozed', focus: 'focus', waiting: 'waiting', drop: 'dropped' } as const)[action],
        snooze_until: action === 'snooze' ? nextQuietSlot().toISOString() : null,
      };
      setCards((cs) => (cs ?? []).map((c) => (c.id === card.id ? optimistic : c)));
      await applyAction(card, action, prev);
      if (action !== 'undo') {
        setUndo((u) => [...u.slice(-19), { card, action }]);
        setStats((s) => ({ today: s.today + 1, streak: s.streak || 1 }));
      }
    } catch (e) {
      setCards(before);
      notifications.show({
        color: 'red',
        title: h("Couldn't save that swipe", 'Swipe save nahi hua'),
        message: e instanceof Error ? e.message : String(e),
      });
    }
  }

  function onSwipe(card: FeedCard, dir: SwipeDir) {
    const action = DIR_ACTION[dir];
    void act(card, action);
    notifications.show({
      message:
        action === 'snooze'
          ? `${h('Back', 'Wapas')} ${plannerTerm(h, slotLabel(nextQuietSlot()))}`
          : plannerTerm(h, ACTION_LABEL[action]),
      autoClose: 1200,
      withCloseButton: false,
    });
  }

  function onDrop(card: FeedCard) {
    void act(card, 'drop');
    notifications.show({ message: plannerTerm(h, ACTION_LABEL.drop), autoClose: 1200, withCloseButton: false });
  }

  function onListAct(card: FeedCard, action: FeedAction) {
    void act(card, action);
    notifications.show({
      message:
        action === 'snooze'
          ? `${h('Back', 'Wapas')} ${plannerTerm(h, slotLabel(nextQuietSlot()))}`
          : plannerTerm(h, ACTION_LABEL[action]),
      autoClose: 1200,
      withCloseButton: false,
    });
  }

  function onUndo() {
    const last = undo[undo.length - 1];
    if (!last) return;
    setUndo((u) => u.slice(0, -1));
    const current = (cards ?? []).find((c) => c.id === last.card.id) ?? last.card;
    void act(current, 'undo', last.card.status);
  }

  if (error) {
    return (
      <Stack>
        <PageHeader title={h('My feed', 'Meri list')} />
        <Text c="red">{error}</Text>
        <Button variant="light" onClick={() => void refresh()} w="fit-content">
          {h('Try again', 'Phir koshish karein')}
        </Button>
      </Stack>
    );
  }
  if (!cards) {
    return (
      <Group justify="center" mt={100}>
        <Loader color="rose" />
      </Group>
    );
  }

  return (
    <Stack gap="md" maw={520} mx="auto">
      <PageHeader
        title={h('My feed', 'Meri list')}
        subtitle={h(
          'Everything WhatsApp says is on you, most urgent first. Private to you.',
          'WhatsApp se mile aapke kaam, sabse zaroori pehle. Sirf aapko dikhenge.',
        )}
      />

      <Group gap="xs" justify="space-between">
        <Group gap="xs">
          <Badge size="lg" variant="light" color="orange">
            {stats.streak}
            {h('-day streak', ' din lagataar')}
          </Badge>
          <Badge size="lg" variant="light" color="teal">
            {stats.today} {h('cleared today', 'aaj niptaaye')}
          </Badge>
        </Group>
        <Text size="sm" c="dimmed">
          {live.length} {h('left', 'baaki')}
        </Text>
      </Group>

      <SegmentedControl
        aria-label={h('Feed view', 'Dekhne ka tareeka')}
        value={view}
        onChange={(v) => setView(v as View)}
        data={[
          { value: 'swipe', label: 'Swipe' },
          { value: 'list', label: 'List' },
        ]}
      />

      <Chip.Group value={domain} onChange={(v) => setDomain(v as string)}>
        <Group gap={6}>
          <Chip value="all" size="xs">
            {h('All', 'Sabhi')}
          </Chip>
          {domains.map(([d, n]) => (
            <Chip key={d} value={d} size="xs">
              {plannerTerm(h, DOMAIN_LABEL[d] ?? d)} {n}
            </Chip>
          ))}
        </Group>
      </Chip.Group>

      {view === 'list' && live.length > 0 ? (
        <FeedList cards={live} onAct={onListAct} />
      ) : live.length > 0 ? (
        <FeedDeck cards={live} canUndo={undo.length > 0} onSwipe={onSwipe} onUndo={onUndo} onDrop={onDrop} />
      ) : (
        <Paper withBorder p="xl" ta="center" radius="lg">
          <Icon name="check" size={32} />
          <Text fw={600} mt="xs">
            {h('All clear', 'Sab ho gaya')}
          </Text>
          <Text size="sm" c="dimmed">
            {h('New cards arrive from WhatsApp every 15 minutes.', 'WhatsApp se har 15 minute mein naye cards aate hain.')}
          </Text>
          {undo.length > 0 && (
            <Button variant="subtle" mt="sm" onClick={onUndo}>
              {h('Undo last swipe', 'Pichhla swipe hataayein')}
            </Button>
          )}
        </Paper>
      )}

      <Stack gap="xs" mt="lg">
        <SegmentedControl
          aria-label={h('Shelf', 'Alag rakhe kaam')}
          fullWidth
          value={shelf}
          onChange={(v) => setShelf(v as Shelf)}
          data={(Object.keys(SHELF_LABEL) as Shelf[]).map((s) => ({
            value: s,
            label: `${plannerTerm(h, SHELF_LABEL[s])} ${shelves[s].length}`,
          }))}
        />
        {shelves[shelf].length === 0 ? (
          <Text size="sm" c="dimmed" ta="center" py="sm">
            {shelf === 'focus'
              ? h(
                  'Swipe up on anything that needs real thinking; it waits here for your next focus block.',
                  'Jis kaam par sochna hai, use upar swipe karein. Baad mein yahaan milega.',
                )
              : shelf === 'waiting'
                ? h(
                    'Swipe down when the ball is in someone else’s court.',
                    'Kisi aur ke jawaab ka intezaar hai toh neeche swipe karein.',
                  )
                : h(
                    'Swipe left to push a card to your next quiet slot (8am or 5pm).',
                    'Baad mein dekhne ke liye baayein swipe karein. Card subah 8 ya shaam 5 baje lautega.',
                  )}
          </Text>
        ) : (
          shelves[shelf].map((c) => (
            <ShelfRow key={c.id} card={c} onBack={() => void act(c, 'undo', 'open')} onDone={() => void act(c, 'done')} />
          ))
        )}
      </Stack>
    </Stack>
  );
}
