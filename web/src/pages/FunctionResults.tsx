import { plannerTerm } from '../lib/plannerTerms';
import { useHinglish } from '../hooks/useLanguage';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Accordion, Badge, Button, Card, Group, Loader, Progress, Stack, Text } from '@mantine/core';
import { PageHeader } from '../components/PageHeader';
import { CardDetails } from '../components/CardDetails';
import { LoadError } from '../components/PageSkeleton';
import { firstError } from '../lib/loadState';
import { useProfile } from '../hooks/useProfile';
import { supabase, type Swipe, type SwipeCard, type SwipeChoice, type SwipeDeck } from '../lib/supabase';

// Decks are keyed wedding-<function>-<part>, for example wedding-sangeet-colours.
const FUNCTIONS: { key: string; label: string }[] = [
  { key: 'sangeet', label: 'Sangeet' },
  { key: 'mehndi', label: 'Mehndi' },
  { key: 'haldi', label: 'Haldi' },
  { key: 'shaadi', label: 'Wedding day' },
  { key: 'dance', label: 'Dance' },
  { key: 'photography', label: 'Photography and video' },
  { key: 'gifts', label: 'Gifts' },
];
const functionOf = (deckKey: string) => deckKey.split('-')[1] ?? '';

type Person = { id: string; display_name: string };
type Bucket = { yes: SwipeCard[]; mixed: SwipeCard[]; no: SwipeCard[]; waiting: SwipeCard[] };

function Chips({ cards, color, onOpen }: { cards: SwipeCard[]; color: string; onOpen: (c: SwipeCard) => void }) {
  return (
    <Group gap={6}>
      {cards.map((c) => (
        <Button key={c.id} color={color} variant="light" size="xs" onClick={() => onOpen(c)}>
          {c.emoji} {c.title}
        </Button>
      ))}
    </Group>
  );
}

export function FunctionResults() {
  const h = useHinglish();
  const { profile } = useProfile();
  const [decks, setDecks] = useState<SwipeDeck[]>([]);
  const [cards, setCards] = useState<SwipeCard[]>([]);
  const [swipes, setSwipes] = useState<Swipe[]>([]);
  const [partner, setPartner] = useState<Person | null>(null);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<SwipeCard | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!profile) return;
    let active = true;
    (async () => {
      const [deckResult, peopleResult] = await Promise.all([
        supabase.from('swipe_decks').select('*').eq('destination', 'wedding').order('sort_order'),
        supabase.from('profiles').select('id, display_name'),
      ]);
      if (!active) return;
      // A failed load must not look like "no results yet": keep what is on screen and say so.
      const fail = (message: string) => {
        setLoadError(message);
        setLoading(false);
      };
      const failed = firstError(deckResult, peopleResult);
      if (failed) return fail(failed);
      const deckList = (deckResult.data ?? []) as SwipeDeck[];
      const ids = deckList.map((d) => d.id);
      let cardList: SwipeCard[] = [];
      let swipeList: Swipe[] = [];
      if (ids.length) {
        const cardResult = await supabase.from('swipe_cards').select('*').in('deck_id', ids).order('sort_order');
        if (!active) return;
        if (cardResult.error) return fail(cardResult.error.message);
        cardList = (cardResult.data ?? []) as SwipeCard[];
        const swipeResult = await supabase
          .from('swipes')
          .select('id, card_id, profile_id, choice')
          .in(
            'card_id',
            cardList.map((c) => c.id),
          );
        if (!active) return;
        if (swipeResult.error) return fail(swipeResult.error.message);
        swipeList = (swipeResult.data ?? []) as Swipe[];
      }
      setDecks(deckList);
      setPartner(((peopleResult.data ?? []) as Person[]).find((p) => p.id !== profile.id) ?? null);
      setCards(cardList);
      setSwipes(swipeList);
      setLoadError(null);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [profile, attempt]);

  const view = useMemo(() => {
    const mine = new Map<string, SwipeChoice>();
    const theirs = new Map<string, SwipeChoice>();
    for (const s of swipes) (s.profile_id === profile?.id ? mine : theirs).set(s.card_id, s.choice);
    return decks.map((deck) => {
      const list = cards.filter((c) => c.deck_id === deck.id);
      const b: Bucket = { yes: [], mixed: [], no: [], waiting: [] };
      for (const c of list) {
        const m = mine.get(c.id);
        const t = theirs.get(c.id);
        if (!m || !t) b.waiting.push(c);
        else if (m === 'yes' && t === 'yes') b.yes.push(c);
        else if (m === 'no' && t === 'no') b.no.push(c);
        else b.mixed.push(c);
      }
      return {
        deck,
        total: list.length,
        mine: list.filter((c) => mine.has(c.id)).length,
        theirs: list.filter((c) => theirs.has(c.id)).length,
        b,
      };
    });
  }, [decks, cards, swipes, profile?.id]);

  if (loading) {
    return (
      <Group justify="center" mt={80}>
        <Loader color="rose" />
      </Group>
    );
  }

  const partnerName = partner?.display_name ?? h('Partner', 'Saathi');
  const totals = view.reduce(
    (a, v) => ({
      yes: a.yes + v.b.yes.length,
      mixed: a.mixed + v.b.mixed.length,
      mine: a.mine + v.mine,
      theirs: a.theirs + v.theirs,
      all: a.all + v.total,
    }),
    { yes: 0, mixed: 0, mine: 0, theirs: 0, all: 0 },
  );

  return (
    <Stack gap="md" maw={820} mx="auto">
      {loadError && <LoadError message={loadError} onRetry={() => setAttempt((n) => n + 1)} />}
      <PageHeader
        title={h('Results', 'Nateeje')}
        subtitle={h(
          'Where you both said yes, where you disagree, and what is still waiting, for every function.',
          'Har function ke liye dekhein ki dono ki haan kahaan hai, baat kahaan karni hai aur kya baaki hai.',
        )}
        action={
          <Button component={Link} to="/functions/swipe" color="rose" size="sm">
            {h('Keep swiping', 'Aur dekhein')}
          </Button>
        }
      />

      <Card withBorder p="md">
        <Group justify="space-between" wrap="wrap" gap="md">
          <div>
            <Text fz={28} fw={600} lh={1}>
              {totals.yes}
            </Text>
            <Text size="xs" c="dimmed">
              {h('matches', 'pasand mili')}
            </Text>
          </div>
          <div>
            <Text fz={28} fw={600} lh={1}>
              {totals.mixed}
            </Text>
            <Text size="xs" c="dimmed">
              {h('worth a chat', 'baat karein')}
            </Text>
          </div>
          <div style={{ minWidth: 160 }}>
            <Text size="xs" c="dimmed">
              {h('You answered', 'Aapke jawaab')} {totals.mine} {h('of', 'mein se')} {totals.all}
            </Text>
            <Progress
              aria-label={h('Your answers', 'Aapke jawaab')}
              value={totals.all ? (totals.mine / totals.all) * 100 : 0}
              mt={4}
            />
          </div>
          <div style={{ minWidth: 160 }}>
            <Text size="xs" c="dimmed">
              {partnerName} {h('answered', 'jawaab diye')} {totals.theirs} {h('of', 'mein se')} {totals.all}
            </Text>
            <Progress
              aria-label={h(`${partnerName}'s answers`, `${partnerName} ke jawaab`)}
              value={totals.all ? (totals.theirs / totals.all) * 100 : 0}
              color="teal"
              mt={4}
            />
          </div>
        </Group>
      </Card>

      <Accordion multiple variant="separated" radius="md">
        {FUNCTIONS.map((fn) => {
          const parts = view.filter((v) => functionOf(v.deck.key) === fn.key);
          if (parts.length === 0) return null;
          const yes = parts.reduce((n, p) => n + p.b.yes.length, 0);
          const mixed = parts.reduce((n, p) => n + p.b.mixed.length, 0);
          const waiting = parts.reduce((n, p) => n + p.b.waiting.length, 0);
          return (
            <Accordion.Item key={fn.key} value={fn.key}>
              <Accordion.Control>
                <Group justify="space-between" wrap="nowrap" pr="sm">
                  <Text fw={600}>{plannerTerm(h, fn.label)}</Text>
                  <Group gap={6}>
                    <Badge color="teal" variant="light">
                      {yes} {h('matches', 'pasand mili')}
                    </Badge>
                    {mixed > 0 && (
                      <Badge color="orange" variant="light">
                        {mixed} {h('to talk about', 'par baat karein')}
                      </Badge>
                    )}
                    {waiting > 0 && (
                      <Badge color="gray" variant="light">
                        {waiting} {h('waiting', 'baaki')}
                      </Badge>
                    )}
                  </Group>
                </Group>
              </Accordion.Control>
              <Accordion.Panel>
                <Stack gap="lg">
                  {parts.map(({ deck, total, mine, theirs, b }) => (
                    <Stack key={deck.id} gap="xs">
                      <Group justify="space-between" wrap="nowrap">
                        <Text fw={600}>{deck.label}</Text>
                        <Text size="xs" c="dimmed">
                          {h('You', 'Aap')} {mine}/{total}, {partnerName} {theirs}/{total}
                        </Text>
                      </Group>
                      {b.yes.length > 0 && (
                        <div>
                          <Text size="xs" fw={600} c="teal" mb={4}>
                            {h('BOTH SAID YES', 'DONO KI HAAN')}
                          </Text>
                          <Chips cards={b.yes} color="teal" onOpen={setDetail} />
                        </div>
                      )}
                      {b.mixed.length > 0 && (
                        <div>
                          <Text size="xs" fw={600} c="orange" mb={4}>
                            {h('WORTH A CHAT (ONE YES, ONE NO)', 'BAAT KAREIN (EK HAAN, EK NAA)')}
                          </Text>
                          <Chips cards={b.mixed} color="orange" onOpen={setDetail} />
                        </div>
                      )}
                      {b.no.length > 0 && (
                        <div>
                          <Text size="xs" fw={600} c="red" mb={4}>
                            {h('BOTH SAID NO', 'DONO KI NAA')}
                          </Text>
                          <Chips cards={b.no} color="red" onOpen={setDetail} />
                        </div>
                      )}
                      {b.yes.length === 0 && b.mixed.length === 0 && b.no.length === 0 && (
                        <Text size="sm" c="dimmed">
                          {h('Nothing to compare yet.', 'Abhi tulna ke liye kuch nahi hai.')}{' '}
                          {total - mine > 0
                            ? h(`You have ${total - mine} cards left. `, `Aapke ${total - mine} cards baaki hain. `)
                            : ''}
                          {total - theirs > 0
                            ? h(`${partnerName} has ${total - theirs} left.`, `${partnerName} ke ${total - theirs} baaki hain.`)
                            : ''}
                        </Text>
                      )}
                      {(mine < total || theirs < total) && (
                        <Button
                          component={Link}
                          to={`/functions/swipe?deck=${deck.key}`}
                          variant="subtle"
                          size="xs"
                          style={{ alignSelf: 'flex-start' }}
                        >
                          {h('Swipe this deck', 'Yeh cards dekhein')}
                        </Button>
                      )}
                    </Stack>
                  ))}
                </Stack>
              </Accordion.Panel>
            </Accordion.Item>
          );
        })}
      </Accordion>
      <CardDetails card={detail} onClose={() => setDetail(null)} />
    </Stack>
  );
}
