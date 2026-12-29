import { useHinglish } from '../hooks/useLanguage';
import { Icon } from '../components/Icon';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLoad } from '../hooks/useLoad';
import { useSearchParams } from 'react-router-dom';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Group,
  Loader,
  Progress,
  SegmentedControl,
  Select,
  Stack,
  Tabs,
  Text,
  Title,
} from '@mantine/core';
import { PageHeader } from '../components/PageHeader';
import { notifications } from '@mantine/notifications';
import { CardDetails } from '../components/CardDetails';
import { SwipeDeck } from '../components/SwipeDeck';
import { cardImageUrl } from '../lib/cardImage';
import { useProfile } from '../hooks/useProfile';
import { useDestination } from '../hooks/useDestination';
import { supabase, type Swipe, type SwipeCard, type SwipeChoice, type SwipeDeck as Deck } from '../lib/supabase';
import { EmptyState } from '../components/EmptyState';

type Person = { id: string; display_name: string };

function ResultRow({
  card,
  mine,
  theirs,
  onOpen,
}: {
  card: SwipeCard;
  mine?: SwipeChoice;
  theirs?: SwipeChoice;
  onOpen: (card: SwipeCard) => void;
}) {
  const h = useHinglish();
  const color = (c?: SwipeChoice) => (c === 'yes' ? 'teal' : c === 'no' ? 'red' : 'gray');
  const label = (c?: SwipeChoice) => (c === 'yes' ? h('Yes', 'Haan') : c === 'no' ? h('No', 'Nahi') : '-');
  return (
    <Card
      component="button"
      type="button"
      ta="left"
      w="100%"
      withBorder
      p="sm"
      style={{ cursor: 'pointer', font: 'inherit' }}
      onClick={() => onOpen(card)}
    >
      <Group justify="space-between" wrap="nowrap" align="flex-start">
        <Avatar src={cardImageUrl(card)} size={52} radius="md" alt="">
          {card.emoji}
        </Avatar>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Text fw={600}>
            {card.emoji} {card.title}
          </Text>
          {card.subtitle && (
            <Text size="sm" c="dimmed">
              {card.subtitle}
            </Text>
          )}
        </div>
        <Group gap={6} wrap="nowrap">
          <Badge color={color(mine)} variant="light">
            {h('You:', 'Aap')} {label(mine)}
          </Badge>
          <Badge color={color(theirs)} variant="light">
            {h('Them:', 'Saathi')} {label(theirs)}
          </Badge>
        </Group>
      </Group>
    </Card>
  );
}

export function Swipe({ scope = 'honeymoon' }: { scope?: 'honeymoon' | 'wedding' }) {
  const h = useHinglish();
  const { profile } = useProfile();
  const [decks, setDecks] = useState<Deck[]>([]);
  const [params] = useSearchParams();
  const [deckKey, setDeckKey] = useState<string | null>(params.get('deck'));
  const [cards, setCards] = useState<SwipeCard[]>([]);
  const [swipes, setSwipes] = useState<Swipe[]>([]);
  const [partner, setPartner] = useState<Person | null>(null);
  const [loading, setLoading] = useState(true);
  const [history, setHistory] = useState<string[]>([]);
  const [detailCard, setDetailCard] = useState<SwipeCard | null>(null);

  const { destKey, ready: destReady } = useDestination();
  // Decks belong to a destination (Samui is the default); decks without one show for every destination.
  const wanted = destKey || 'samui';
  // Wedding-function decks have destination 'wedding' and appear only under Functions, never under Honeymoon.
  const visibleDecks = useMemo(
    () => decks.filter((d) => (scope === 'wedding' ? d.destination === 'wedding' : !d.destination || d.destination === wanted)),
    [decks, wanted, scope],
  );
  const deck = visibleDecks.find((d) => d.key === deckKey) ?? visibleDecks[0] ?? null;

  useEffect(() => {
    (async () => {
      const [{ data: deckRows }, { data: people }] = await Promise.all([
        supabase.from('swipe_decks').select('*').order('sort_order'),
        supabase.from('profiles').select('id, display_name'),
      ]);
      const list = (deckRows ?? []) as Deck[];
      setDecks(list);
      setPartner(((people ?? []) as Person[]).find((p) => p.id !== profile?.id) ?? null);
      setLoading(false);
    })();
  }, [profile?.id]);

  const loadDeck = useCallback(async () => {
    if (!deck) return;
    const { data: cardRows } = await supabase.from('swipe_cards').select('*').eq('deck_id', deck.id).order('sort_order');
    const cardList = (cardRows ?? []) as SwipeCard[];
    setCards(cardList);
    const ids = cardList.map((c) => c.id);
    if (ids.length === 0) {
      setSwipes([]);
      return;
    }
    const { data: swipeRows } = await supabase.from('swipes').select('id, card_id, profile_id, choice').in('card_id', ids);
    setSwipes((swipeRows ?? []) as Swipe[]);
    setHistory([]);
  }, [deck]);

  useLoad(loadDeck, deck?.id ?? null);

  const mineByCard = useMemo(() => {
    const m = new Map<string, SwipeChoice>();
    for (const s of swipes) if (s.profile_id === profile?.id) m.set(s.card_id, s.choice);
    return m;
  }, [swipes, profile?.id]);

  const theirsByCard = useMemo(() => {
    const m = new Map<string, SwipeChoice>();
    for (const s of swipes) if (s.profile_id !== profile?.id) m.set(s.card_id, s.choice);
    return m;
  }, [swipes, profile?.id]);

  const queue = useMemo(() => cards.filter((c) => !mineByCard.has(c.id)), [cards, mineByCard]);
  const answered = cards.length - queue.length;
  const partnerName = partner?.display_name ?? h('Partner', 'Saathi');

  async function handleSwipe(card: SwipeCard, choice: SwipeChoice) {
    if (!profile) return;
    const optimistic: Swipe = { id: `tmp-${card.id}`, card_id: card.id, profile_id: profile.id, choice };
    setSwipes((prev) => [...prev.filter((s) => !(s.card_id === card.id && s.profile_id === profile.id)), optimistic]);
    setHistory((h) => [...h, card.id]);
    const { error } = await supabase
      .from('swipes')
      .upsert({ card_id: card.id, profile_id: profile.id, choice }, { onConflict: 'card_id,profile_id' });
    if (error) {
      setSwipes((prev) => prev.filter((s) => s.id !== optimistic.id));
      setHistory((h) => h.filter((id) => id !== card.id));
      notifications.show({ color: 'red', title: h('Could not save that swipe', 'Swipe save nahi hua'), message: error.message });
    }
  }

  async function handleUndo() {
    const cardId = history[history.length - 1];
    if (!cardId || !profile) return;
    const { error } = await supabase.from('swipes').delete().eq('card_id', cardId).eq('profile_id', profile.id);
    if (error) {
      notifications.show({ color: 'red', title: h('Could not undo', 'Wapas nahi kar paaye'), message: error.message });
      return;
    }
    setSwipes((prev) => prev.filter((s) => !(s.card_id === cardId && s.profile_id === profile.id)));
    setHistory((h) => h.slice(0, -1));
  }

  const buckets = useMemo(() => {
    const out = { bothYes: [] as SwipeCard[], mixed: [] as SwipeCard[], bothNo: [] as SwipeCard[], waiting: [] as SwipeCard[] };
    for (const c of cards) {
      const mine = mineByCard.get(c.id);
      const theirs = theirsByCard.get(c.id);
      if (!mine || !theirs) out.waiting.push(c);
      else if (mine === 'yes' && theirs === 'yes') out.bothYes.push(c);
      else if (mine === 'no' && theirs === 'no') out.bothNo.push(c);
      else out.mixed.push(c);
    }
    return out;
  }, [cards, mineByCard, theirsByCard]);

  if (loading || (scope === 'honeymoon' && !destReady)) {
    return (
      <Group justify="center" mt={80}>
        <Loader color="rose" />
      </Group>
    );
  }

  if (visibleDecks.length === 0) {
    return (
      <EmptyState
        icon="heart"
        title={h('No swipe decks yet', 'Abhi cards nahi hain')}
        hint={h(
          'Once there are looks to compare, you can swipe through them together here.',
          'Naye looks aane par aap dono yahaan swipe kar sakte hain.',
        )}
      />
    );
  }

  const section = (title: string, rows: SwipeCard[], hint?: string) =>
    rows.length > 0 && (
      <Stack gap="xs">
        <Group gap="xs">
          <Title order={4}>{title}</Title>
          <Badge variant="light">{rows.length}</Badge>
        </Group>
        {hint && (
          <Text size="sm" c="dimmed">
            {hint}
          </Text>
        )}
        {rows.map((c) => (
          <ResultRow key={c.id} card={c} mine={mineByCard.get(c.id)} theirs={theirsByCard.get(c.id)} onOpen={setDetailCard} />
        ))}
      </Stack>
    );

  return (
    <Stack gap="md" maw={720} mx="auto">
      <PageHeader title={scope === 'wedding' ? h('Pick looks', 'Looks chunein') : 'Swipe'} />
      {visibleDecks.length > 1 &&
        (visibleDecks.length > 4 ? (
          <Select
            label={h('Deck', 'Cards ka group')}
            data={visibleDecks.map((d) => ({ value: d.key, label: d.label }))}
            value={deck?.key ?? null}
            onChange={(v) => v && setDeckKey(v)}
            allowDeselect={false}
            comboboxProps={{ withinPortal: true }}
          />
        ) : (
          <SegmentedControl
            aria-label={h('Deck', 'Cards ka group')}
            value={deck?.key ?? ''}
            onChange={setDeckKey}
            data={visibleDecks.map((d) => ({ value: d.key, label: d.label }))}
            fullWidth
          />
        ))}
      {deck && (
        <Text size="sm" c="dimmed">
          {deck.label}. {deck.description}
        </Text>
      )}

      <Tabs defaultValue="swipe" keepMounted={false}>
        <Tabs.List grow>
          <Tabs.Tab value="swipe">Swipe</Tabs.Tab>
          <Tabs.Tab value="results">
            {h('Results', 'Nateeje')}{' '}
            <Badge ml={6} variant="light">
              {buckets.bothYes.length} {h('matches', 'pasand mili')}
            </Badge>
          </Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="swipe" pt="lg">
          <Progress
            aria-label={h('Cards answered', 'Jawaab diye')}
            value={cards.length ? (answered / cards.length) * 100 : 0}
            mb="xs"
          />
          <Text size="xs" c="dimmed" ta="center" mb="md">
            {answered} {h('of', 'mein se')} {cards.length} {h('answered', 'jawaab diye')}
          </Text>
          {queue.length > 0 ? (
            <SwipeDeck
              cards={queue}
              canUndo={history.length > 0}
              onSwipe={handleSwipe}
              onUndo={handleUndo}
              onDetails={setDetailCard}
            />
          ) : (
            <Stack align="center" gap="xs" py="xl">
              <Icon name="heart" size={36} />
              <Title order={4}>{h("You're done with this deck", 'Yeh group poora hua')}</Title>
              <Text c="dimmed" ta="center">
                {buckets.waiting.length > 0
                  ? `Waiting on ${partnerName} for ${buckets.waiting.length} cards. Check Results for matches.`
                  : h('Both of you have answered everything. See the Results tab.', 'Dono ne sab jawaab diye. Nateeje dekhein.')}
              </Text>
              {history.length > 0 && (
                <Button variant="subtle" onClick={handleUndo}>
                  {h('Undo last swipe', 'Pichhla swipe hataayein')}
                </Button>
              )}
            </Stack>
          )}
        </Tabs.Panel>

        <Tabs.Panel value="results" pt="lg">
          <Stack gap="xl">
            {section(h('Both said yes', 'Dono ki haan'), buckets.bothYes, h('These are your matches.', 'Yeh dono ko pasand hain.'))}
            {section(h('Worth a chat', 'Baat karein'), buckets.mixed, h('One yes, one no.', 'Ek haan, ek naa.'))}
            {section(h('Both said no', 'Dono ki naa'), buckets.bothNo)}
            {section(
              h(`Waiting on ${partnerName}`, `${partnerName} ka intezaar`),
              buckets.waiting,
              h('Not both answered yet.', 'Dono ke jawaab abhi nahi aaye.'),
            )}
            {cards.length === 0 && (
              <EmptyState
                compact
                icon="cards"
                title={h('This deck has no cards', 'Is group mein cards nahi hain')}
                hint={h('Cards added to this deck will show up here.', 'Naye cards yahaan dikhenge.')}
              />
            )}
          </Stack>
        </Tabs.Panel>
      </Tabs>
      <CardDetails card={detailCard} onClose={() => setDetailCard(null)} />
    </Stack>
  );
}
