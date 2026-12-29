import { sharedCopy } from '../lib/sharedCopy';
import { useHinglish } from '../hooks/useLanguage';
import { Icon } from '../components/Icon';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLoad } from '../hooks/useLoad';
import {
  Alert,
  Badge,
  Button,
  Card,
  Chip,
  Container,
  Group,
  Image,
  Loader,
  Modal,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import {
  BUDGETS,
  claimGift,
  fitsBudget,
  formatPrice,
  loadPublicList,
  myClaims,
  storeOf,
  unclaimGift,
  type BudgetKey,
  type PublicItem,
  type PublicList,
} from '../lib/wishlist';

type State = { phase: 'loading' } | { phase: 'error'; busy: boolean } | { phase: 'ready'; list: PublicList };

// The page friends open from the wishlist link. No login. It shows the items, lets a friend filter by room and
// budget, open the shop link, and mark "I'll gift this" with their name. It never shows who took what.
export function GiftWishlist() {
  const hx = useHinglish();

  const [state, setState] = useState<State>({ phase: 'loading' });
  const [category, setCategory] = useState('all');
  const [budget, setBudget] = useState<BudgetKey>('all');
  const [taking, setTaking] = useState<PublicItem | null>(null);
  const [mine, setMine] = useState<Record<string, string>>(() => myClaims());
  const [thanks, setThanks] = useState<PublicItem | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setState({ phase: 'ready', list: await loadPublicList() });
    } catch (e) {
      setState((s) => (s.phase === 'ready' ? s : { phase: 'error', busy: e instanceof Error && e.message === 'busy' }));
    }
  }, []);

  useLoad(load);
  useEffect(() => {
    document.title = hx('Gift wishlist', 'Gift ki list');
  }, [hx]);

  const list = state.phase === 'ready' ? state.list : null;
  const items = useMemo(() => (list && list.open ? list.items : []), [list]);
  const categories = useMemo(() => [...new Set(items.map((i) => i.category))].sort(), [items]);
  const shown = items.filter((i) => (category === 'all' || i.category === category) && fitsBudget(i, budget));

  async function undo(item: PublicItem) {
    setMessage(null);
    const res = await unclaimGift(item.id);
    setMine(myClaims());
    if (res.ok) await load();
    else setMessage(res.error);
  }

  return (
    <Container size="lg" py="xl">
      <Stack gap="lg">
        <Stack gap={6} ta="center" align="center">
          <Icon name="gift" size={28} />
          <Title order={1} fz={{ base: 28, sm: 36 }}>
            {hx("Pranjal & Paridhi's home wishlist", 'Pranjal aur Paridhi ke naye ghar ki list')}
          </Title>
          <Text c="dimmed" maw={620}>
            {hx(
              'Your blessings are the best gift. If you would like to give something for our new home, here are things we need, at every budget. Tap',
              'Aapka aashirvaad sabse bada tohfa hai. Naye ghar ke liye kuch dena chaahein toh har budget ke hisaab se cheezein yahaan hain.',
            )}{' '}
            <b>{hx("I'll gift this", 'Yeh meri taraf se')}</b>{' '}
            {hx('so nobody else buys the same thing.', 'dabaayein taaki koi aur wahi cheez na khareede.')}
          </Text>
        </Stack>

        {state.phase === 'loading' && (
          <Group justify="center" mt="xl">
            <Loader color="rose" />
          </Group>
        )}
        {state.phase === 'error' && (
          <Alert
            color="red"
            variant="light"
            title={
              state.busy
                ? hx('A lot of people are looking right now', 'Abhi bahut log dekh rahe hain')
                : hx('Could not load the list', 'List nahi khuli')
            }
          >
            {state.busy
              ? hx('Please try again in a little while.', 'Thodi der baad phir koshish karein.')
              : hx('Please check your connection and try again.', 'Internet check karke phir koshish karein.')}{' '}
            <Button size="compact-sm" variant="light" onClick={() => void load()}>
              {hx('Try again', 'Phir koshish karein')}
            </Button>
          </Alert>
        )}
        {state.phase === 'ready' && !state.list.open && (
          <Alert color="gray" variant="light" title={hx('The list is not open yet', 'List abhi khuli nahi hai')}>
            {hx('We will share it soon. Please check back a little later.', 'Jald share karenge. Thodi der baad dekhein.')}
          </Alert>
        )}

        {message && (
          <Alert color="orange" variant="light" withCloseButton onClose={() => setMessage(null)}>
            {message}
          </Alert>
        )}
        {thanks && (
          <Alert color="teal" variant="light" withCloseButton onClose={() => setThanks(null)} title={hx('Thank you', 'Dhanyavaad')}>
            {hx('We have marked', 'Humne')} <b>{thanks.title}</b> {hx('as yours.', 'aapke naam kar diya hai.')}{' '}
            {thanks.url
              ? hx('Please buy it from the link on the card.', 'Card ke link se khareedein.')
              : hx('Please pick one like the picture.', 'Photo jaisa kuch chunein.')}{' '}
            {hx('If your plans change, tap "Undo" on the card.', 'Man badle toh card par “Waapas lein” dabaayein.')}
          </Alert>
        )}

        {state.phase === 'ready' && state.list.open && (
          <>
            {items.length === 0 ? (
              <Alert color="gray" variant="light" title={hx('Nothing here yet', 'Abhi kuch nahi hai')}>
                {hx('We are still putting the list together.', 'List abhi ban rahi hai.')}
              </Alert>
            ) : (
              <>
                <Stack gap="xs">
                  {categories.length > 1 && (
                    <Chip.Group multiple={false} value={category} onChange={(v) => setCategory(v as string)}>
                      <Group gap="xs">
                        <Chip value="all" variant="outline">
                          {hx('All', 'Sabhi')}
                        </Chip>
                        {categories.map((c) => (
                          <Chip key={c} value={c} variant="outline">
                            {sharedCopy(hx, c)}
                          </Chip>
                        ))}
                      </Group>
                    </Chip.Group>
                  )}
                  <Chip.Group multiple={false} value={budget} onChange={(v) => setBudget(v as BudgetKey)}>
                    <Group gap="xs">
                      {BUDGETS.map((b) => (
                        <Chip key={b.key} value={b.key} variant="outline" color="gold">
                          {sharedCopy(hx, b.label)}
                        </Chip>
                      ))}
                    </Group>
                  </Chip.Group>
                </Stack>

                {shown.length === 0 ? (
                  <Text c="dimmed" ta="center">
                    {hx('Nothing fits those choices. Try another room or budget.', 'Kuch nahi mila. Doosra kamra ya budget chunein.')}
                  </Text>
                ) : (
                  <SimpleGrid cols={{ base: 1, xs: 2, md: 3 }} spacing="md">
                    {shown.map((item) => {
                      const store = storeOf(item.url);
                      const gone = item.left === 0;
                      const yours = !!mine[item.id];
                      return (
                        <Card key={item.id} withBorder radius="md" p={0} style={{ opacity: gone && !yours ? 0.6 : 1 }}>
                          {item.image_url ? (
                            <Image
                              src={item.image_url}
                              alt=""
                              h={200}
                              fit="contain"
                              fallbackSrc="data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10'/%3E"
                            />
                          ) : (
                            <Group h={120} justify="center" bg="var(--mantine-color-gray-light)">
                              <Icon name="gift" size={32} />
                            </Group>
                          )}
                          <Stack gap={6} p="md">
                            <Group gap={6}>
                              <Badge variant="light" color="gray">
                                {sharedCopy(hx, item.category)}
                              </Badge>
                              {gone && (
                                <Badge color="teal" variant="light">
                                  {yours ? hx('You are gifting this', 'Yeh aap de rahe hain') : hx('Already taken', 'Chun liye gaye')}
                                </Badge>
                              )}
                              {!gone && item.quantity > 1 && (
                                <Badge variant="outline" color="gray">
                                  {item.left} {hx('of', 'mein se')} {item.quantity} {hx('left', 'baaki')}
                                </Badge>
                              )}
                              {gone && item.quantity > 1 && !yours && (
                                <Badge variant="outline" color="gray">
                                  {hx('All', 'Sabhi')} {item.quantity} {hx('taken', 'chun liye')}
                                </Badge>
                              )}
                            </Group>
                            <Text fw={600} lh={1.3}>
                              {item.title}
                            </Text>
                            {formatPrice(item.price_min, item.price_max) && (
                              <Text size="sm" fw={500}>
                                {formatPrice(item.price_min, item.price_max)}
                              </Text>
                            )}
                            {item.note && (
                              <Text size="sm" c="dimmed">
                                {item.note}
                              </Text>
                            )}
                            <Group gap="xs" mt={4}>
                              {item.url && (
                                <Button
                                  component="a"
                                  href={item.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  size="compact-sm"
                                  variant="default"
                                >
                                  {store ? `View on ${store}` : hx('View online', 'Online dekhein')}
                                </Button>
                              )}
                              {yours ? (
                                <Button size="compact-sm" variant="subtle" color="gray" onClick={() => void undo(item)}>
                                  {hx('Undo', 'Waapas lein')}
                                </Button>
                              ) : (
                                !gone && (
                                  <Button size="compact-sm" color="rose" onClick={() => setTaking(item)}>
                                    {hx("I'll gift this", 'Yeh meri taraf se')}
                                  </Button>
                                )
                              )}
                            </Group>
                          </Stack>
                        </Card>
                      );
                    })}
                  </SimpleGrid>
                )}
              </>
            )}
          </>
        )}
      </Stack>

      {taking && (
        <TakeModal
          item={taking}
          onClose={() => setTaking(null)}
          onDone={async () => {
            const item = taking;
            setTaking(null);
            setMine(myClaims());
            setThanks(item);
            await load();
          }}
          onTaken={async (error) => {
            setTaking(null);
            setMessage(error);
            await load();
          }}
        />
      )}
    </Container>
  );
}

function TakeModal({
  item,
  onClose,
  onDone,
  onTaken,
}: {
  item: PublicItem;
  onClose: () => void;
  onDone: () => void;
  onTaken: (error: string) => void;
}) {
  const hx = useHinglish();

  const [name, setName] = useState('');
  const [website, setWebsite] = useState(''); // a field people never see; robots fill it in
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!name.trim()) {
      setError(hx('Please tell us your name.', 'Apna naam likhein.'));
      return;
    }
    setBusy(true);
    setError(null);
    const res = await claimGift(item.id, name.trim(), website);
    setBusy(false);
    if (res.ok) onDone();
    else if (/last one|no longer/i.test(res.error)) onTaken(res.error);
    else setError(res.error);
  }

  return (
    <Modal
      closeButtonProps={{ 'aria-label': hx('Close', 'Band karein'), size: 'xl' }}
      opened
      onClose={onClose}
      title={hx("I'll gift this", 'Yeh meri taraf se')}
      centered
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Stack>
          <Text size="sm">{item.title}</Text>
          <TextInput
            label={hx('Your name', 'Aapka naam')}
            description={hx(
              'So we know whom to thank. Other guests will only see that it is taken.',
              'Taaki hum aapko dhanyavaad de sakein. Doosron ko sirf itna dikhega ki gift chun liya gaya hai.',
            )}
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            maxLength={60}
            data-autofocus
            required
          />
          <input
            type="text"
            name="website"
            value={website}
            onChange={(e) => setWebsite(e.currentTarget.value)}
            tabIndex={-1}
            autoComplete="off"
            aria-hidden
            style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }}
          />
          {error && (
            <Text c="red" size="sm" role="alert">
              {error}
            </Text>
          )}
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              {hx('Cancel', 'Rehne dein')}
            </Button>
            <Button type="submit" color="rose" loading={busy}>
              {hx('Mark as mine', 'Mere naam karein')}
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
