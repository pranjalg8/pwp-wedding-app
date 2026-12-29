import { useHinglish } from '../hooks/useLanguage';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert, Button, Group, SegmentedControl, Stack, Text, Title } from '@mantine/core';
import { supabase } from '../lib/supabase';
import { firstError } from '../lib/loadState';
import { fetchAll } from '../lib/fetchAll';
import { useInviteReplies } from '../hooks/useInviteReplies';
import { inviteKind, type Invite } from '../lib/rsvp';
import { inviteLink } from '../lib/replies';
import { OWNERS, OWNER_LABEL, type Lang, type Owner } from '../lib/invites';
import { cardText } from '../lib/inviteCards';

type GuestRow = { id: string; name: string; handled_by: Owner };
type RsvpRow = { guest_id: string } & Pick<Invite, 'event_date' | 'part'>;
type Card = { id: string; name: string; owner: Owner; days: string[]; weddingOnly: boolean; link: string };

// Printed cards with a QR code to each household's own link: print them on A4 (four to a page) and hand them out.
// Only households that already have a personal link get a card. Printing sends nothing to anyone.
export function InviteCards() {
  const say = useHinglish();
  const [params, setParams] = useSearchParams();
  const ownerParam = params.get('owner');
  const owner: Owner | 'all' = OWNERS.includes(ownerParam as Owner) ? (ownerParam as Owner) : 'all';
  const lang: Lang = params.get('lang') === 'hi' ? 'hi' : 'en';
  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params);
    next.set(k, v);
    setParams(next, { replace: true });
  };

  const { codes, settings, loaded: codesLoaded, loadError: codesError } = useInviteReplies();
  const [guests, setGuests] = useState<GuestRow[]>([]);
  const [rsvps, setRsvps] = useState<RsvpRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    Promise.all([
      fetchAll((from, to) => supabase.from('guests').select('id, name, handled_by').order('sort_order').order('id').range(from, to)),
      fetchAll((from, to) => supabase.from('guest_rsvps').select('guest_id, event_date, part').order('guest_id').range(from, to)),
    ]).then(([g, r]) => {
      if (!alive) return;
      const failed = firstError(g, r);
      setError(failed);
      if (failed) return;
      setGuests((g.data ?? []) as GuestRow[]);
      setRsvps((r.data ?? []) as RsvpRow[]);
    });
    return () => {
      alive = false;
    };
  }, []);

  const cards = useMemo<Card[]>(() => {
    const site = settings.site_url;
    if (!site) return [];
    const live = new Map(codes.filter((c) => !c.revoked_at).map((c) => [c.guest_id, c.code]));
    return guests
      .filter((g) => owner === 'all' || g.handled_by === owner)
      .flatMap((g) => {
        const code = live.get(g.id);
        const rows = rsvps.filter((r) => r.guest_id === g.id);
        if (!code || rows.length === 0) return [];
        return [
          {
            id: g.id,
            name: g.name,
            owner: g.handled_by,
            days: rows.map((r) => r.event_date),
            weddingOnly: inviteKind(rows) === 'wedding',
            link: inviteLink(code, site),
          },
        ];
      });
  }, [guests, rsvps, codes, settings.site_url, owner]);

  const [batch, setBatch] = useState<{ cards: Card[]; codes: Record<string, string>; failed: boolean } | null>(null);
  const qr = batch?.cards === cards ? batch.codes : {};
  const qrFailed = batch?.cards === cards && batch.failed;
  useEffect(() => {
    let alive = true;
    import('qrcode')
      .then(async (m) => {
        const out: Record<string, string> = {};
        for (const c of cards) {
          if (!alive) return;
          out[c.id] = await m.toDataURL(c.link, { width: 360, margin: 1, errorCorrectionLevel: 'M' });
        }
        if (alive) setBatch({ cards, codes: out, failed: false });
      })
      .catch(() => alive && setBatch({ cards, codes: {}, failed: true }));
    return () => {
      alive = false;
    };
  }, [cards]);

  const failed = error ?? codesError;
  return (
    <Stack gap="md">
      <style>{PRINT_CSS}</style>
      <Stack gap="md" className="no-print">
        <Group justify="space-between" align="baseline">
          <Title order={1} size="h2">
            {say('Printed cards with QR', 'QR waale card print karein')}
          </Title>
          <Button component={Link} to="/guests?tab=invites" variant="subtle">
            {say('Back to invites', 'Nyoton par waapas')}
          </Button>
        </Group>
        <Text c="dimmed">
          {say(
            'One card per household, with only their days. The QR code opens their own link, where they see the programme and reply. Print four to an A4 page; printing sends nothing to anyone.',
            'Har parivaar ka alag card, sirf unke dinon ke saath. QR scan karke woh programme dekh aur jawaab de sakte hain. Ek A4 page par chaar card aayenge. Print karne se koi message nahi jaayega.',
          )}
        </Text>
        <SegmentedControl
          size="md"
          fullWidth
          value={owner}
          styles={{ label: { whiteSpace: 'normal' } }}
          onChange={(v) => set('owner', v)}
          aria-label={say('Whose households', 'Kiske parivaar')}
          data={[...OWNERS.map((o) => ({ value: o, label: OWNER_LABEL[o] })), { value: 'all', label: say('Everyone', 'Sabhi') }]}
        />
        <SegmentedControl
          size="md"
          fullWidth
          value={lang}
          onChange={(v) => set('lang', v)}
          aria-label={say('Language', 'Card ki bhasha')}
          data={[
            { value: 'en', label: 'English' },
            { value: 'hi', label: 'हिंदी' },
          ]}
        />
        {qrFailed && (
          <Alert color="red">
            {say(
              'Could not create QR codes. Reload the page before printing.',
              'QR nahi bane. Print karne se pehle page phir kholein.',
            )}
          </Alert>
        )}
        {failed && (
          <Alert color="red" title={say('Could not load the households', 'Parivaar ki list nahi mili')}>
            {failed}
          </Alert>
        )}
        {!settings.site_url && codesLoaded && (
          <Alert color="yellow">
            {say(
              'Add the invite site address under Guests, Replies first; the QR codes need it.',
              'QR ke liye pehle Mehmaan mein Jawaab kholein aur nyote ki website ka pata daalein.',
            )}
          </Alert>
        )}
        {lang === 'hi' && (
          <Alert color="yellow">
            {say(
              'The Hindi wording is a draft until the family has checked it.',
              'Hindi card abhi draft hai. Pehle parivaar se padhwa lein.',
            )}
          </Alert>
        )}
        <Group justify="space-between">
          <Text>
            {cards.length} {say('cards', 'card')}
          </Text>
          {cards.length > 0 && !failed && !qrFailed && batch?.cards !== cards && (
            <Text role="status">{say('Preparing QR codes…', 'QR code ban rahe hain…')}</Text>
          )}
          <Button onClick={() => window.print()} disabled={!!failed || !cards.length || !cards.every((c) => qr[c.id])}>
            {say('Print', 'Print karein')}
          </Button>
        </Group>
      </Stack>

      <div className="print-cards">
        {cards.map((c) => {
          const t = cardText({ lang, name: c.name, days: c.days, weddingOnly: c.weddingOnly, sender: c.owner });
          return (
            <article key={c.id} className="invite-card" lang={lang}>
              <p className="ic-couple">{t.couple}</p>
              <p className="ic-greet">{t.greeting}</p>
              <p>{t.invite}</p>
              {t.days.map((d) => (
                <p key={d} className="ic-day">
                  {d}
                </p>
              ))}
              <p className="ic-venue">{t.venue}</p>
              {qr[c.id] && <img src={qr[c.id]} alt={`QR code for ${c.name}'s invite`} width={150} height={150} />}
              <p className="ic-scan">{t.scan}</p>
              <p className="ic-sign">{t.sign}</p>
            </article>
          );
        })}
      </div>
    </Stack>
  );
}

const PRINT_CSS = `
.print-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; }
.invite-card { border: 1px solid #c9a24b; border-radius: 8px; padding: 18px; text-align: center; background: #fffaf2; color: #3a2a1a; break-inside: avoid; page-break-inside: avoid; }
.invite-card p { margin: 4px 0; }
.invite-card .ic-couple { font-size: 22px; font-weight: 600; color: #7a1f2e; }
.invite-card .ic-greet { font-weight: 600; margin-top: 8px; }
.invite-card .ic-day { font-weight: 600; }
.invite-card .ic-venue { font-size: 14px; margin-bottom: 8px; }
.invite-card .ic-scan { font-size: 14px; }
.invite-card .ic-sign { font-style: italic; margin-top: 8px; }
@media print {
  @page { size: A4; margin: 10mm; }
  body * { visibility: hidden; }
  .print-cards, .print-cards * { visibility: visible; }
  .print-cards { position: absolute; left: 0; top: 0; width: 100%; grid-template-columns: 1fr 1fr; gap: 8mm; }
  .invite-card { height: 132mm; box-sizing: border-box; display: flex; flex-direction: column; justify-content: center; align-items: center; }
  .no-print { display: none !important; }
}
`;
