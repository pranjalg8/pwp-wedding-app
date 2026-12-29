import { EventDetails } from './EventDetails';
import type { ScheduleSite } from '../lib/schedule';
import { useLanguage, type Translate } from '../hooks/useLanguage';
import { Link } from 'react-router-dom';
import { Badge, Box, Button, Group, Paper, Stack, Text } from '@mantine/core';
import { OPTION_STATUS_LABEL, daysToDue } from '../lib/topicMeta';
import { RsvpBar } from './RsvpBar';
import type { RsvpTotals } from '../lib/rsvp';
import { FUNCTION_STATUS_LABEL, whenLabel } from '../lib/schedule';

export type WeddingFunction = {
  id: string;
  key: string;
  name: string;
  event_date: string;
  slot: 'first_half' | 'second_half';
  sort_order: number;
  theme: string | null;
  colours: string[];
  avoid_colours: string[];
  notes: string | null;
  status: 'open' | 'in_progress' | 'decided';
  family_only: boolean; // family ceremonies: no guest RSVP, invites or room night
  start_time: string | null; // "09:00:00"
  end_time: string | null;
  show_time: boolean; // the time is on the invite site
  venue_site_id: string | null;
  venue_text: string | null;
  invite_name: string | null;
  invite_part: string | null;
  invite_blurb: string | null;
  dress: string | null;
};

const STATUS_LEVEL = { open: 1, in_progress: 2, decided: 3 } as const;

// Groom outfit options are named after the function they are for (Tilak, Haldi, Varmala...).
const OUTFIT_OPTION_NAMES: Record<string, string[]> = {
  tilak: ['tilak'],
  sagai: ['sagai'],
  haldi: ['haldi'],
  shaadi: ['varmala', 'mandap'],
};

export type OutfitOption = { name: string; status: string };

function outfitLine(fn: WeddingFunction, options: OutfitOption[], t: Translate) {
  const names = OUTFIT_OPTION_NAMES[fn.key];
  if (!names) return null;
  const mine = options.filter((o) => names.includes(o.name.toLowerCase()));
  if (mine.length === 0) return null;
  const chosen = mine.filter((o) => o.status === 'chosen').length;
  if (mine.length === 1) {
    const translations: Record<string, string> = {
      chosen: t('Chosen', 'Tay ho gaya', 'तय हो गया'),
      shortlisted: t('Shortlisted', 'Pasand aaya', 'पसंद आया'),
      considering: t('Considering', 'Soch rahe hain', 'सोच रहे हैं'),
      on_hold: t('On hold', 'Abhi roka hai', 'फ़िलहाल रुका है'),
      rejected: t('Rejected', 'Pasand nahi aaya', 'पसंद नहीं आया'),
    };
    const key = mine[0].status;
    return t('Groom outfit', 'Dulhe ke kapde', 'दूल्हे के कपड़े') + ' · ' + (translations[key] ?? OPTION_STATUS_LABEL[key] ?? key);
  }
  return t(
    `Groom outfits · ${chosen} of ${mine.length} chosen`,
    `Dulhe ke kapde · ${mine.length} mein se ${chosen} tay`,
    `दूल्हे के कपड़े · ${mine.length} में से ${chosen} तय`,
  );
}

function StatusTrack({ status }: { status: WeddingFunction['status'] }) {
  const { t } = useLanguage();
  const level = STATUS_LEVEL[status];
  const label =
    {
      open: t(FUNCTION_STATUS_LABEL.open, 'Baaki', 'बाकी'),
      in_progress: t(FUNCTION_STATUS_LABEL.in_progress, 'Kaam chal raha hai', 'काम चल रहा है'),
      decided: t(FUNCTION_STATUS_LABEL.decided, 'Tay ho gaya', 'तय हो गया'),
    }[status] ?? t('Status unknown', 'Pata nahi', 'पता नहीं');
  return (
    <Box role="img" aria-label={label}>
      <Group gap={4} wrap="nowrap">
        {[1, 2, 3].map((n) => (
          <Box
            key={n}
            h={6}
            style={{
              flex: 1,
              borderRadius: 3,
              background: n <= level ? 'var(--mantine-color-teal-6)' : 'var(--mantine-color-gray-4)',
              opacity: n <= level ? 1 : 0.45,
            }}
          />
        ))}
      </Group>
      <Text size="xs" c="dimmed" mt={4}>
        {label}
      </Text>
    </Box>
  );
}

export function FunctionCard({
  fn,
  tint,
  outfits = [],
  detailed = false,
  showRsvp = false,
  rsvp,
  venue,
  site,
  to,
  onEdit,
}: {
  fn: WeddingFunction;
  tint: string;
  outfits?: OutfitOption[];
  detailed?: boolean;
  showRsvp?: boolean;
  rsvp?: RsvpTotals;
  site?: ScheduleSite;
  venue?: string | null;
  to?: string;
  onEdit?: () => void;
}) {
  const { t, lang } = useLanguage();
  const date = new Date(fn.event_date + 'T00:00:00');
  const d = daysToDue(fn.event_date);
  const countdown =
    d < 0 ? t('Past', 'Beet gaya', 'बीत गया') : d === 0 ? t('Today', 'Aaj', 'आज') : t(`in ${d} d`, `${d} din`, `${d} दिन`);
  const outfit = outfitLine(fn, outfits, t);

  const body = (
    <Stack gap="sm">
      <Group justify="space-between" align="flex-start">
        <Group gap="sm" wrap="nowrap" align="center" style={{ minWidth: 0 }}>
          <Box
            ta="center"
            px="sm"
            py={6}
            style={{ borderRadius: 'var(--mantine-radius-md)', background: 'var(--mantine-color-body)', minWidth: 52 }}
          >
            <Text fz={22} fw={600} lh={1}>
              {date.getDate()}
            </Text>
            <Text size="xs" c="dimmed">
              {date.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', { month: 'short' })}
            </Text>
          </Box>
          <div style={{ minWidth: 0 }}>
            <Text fw={600} style={{ overflowWrap: 'anywhere' }}>
              {fn.name}
            </Text>
            {!detailed && (
              <Text size="xs" c="dimmed">
                {[whenLabel(fn), venue].filter(Boolean).join(', ')}
              </Text>
            )}
          </div>
        </Group>
        <Badge variant="light" color={d <= 14 && d >= 0 ? 'orange' : 'gray'} style={{ flexShrink: 0 }}>
          {countdown}
        </Badge>
      </Group>

      {detailed && !to && <EventDetails event={fn} site={site} />}
      <StatusTrack status={fn.status} />

      {fn.theme ? (
        <Text size="sm">{fn.theme}</Text>
      ) : (
        <Text size="sm" c="dimmed">
          {t('Theme not decided yet', 'Theme tay nahi hui', 'थीम तय नहीं हुई')}
        </Text>
      )}
      {outfit && (
        <Text size="xs" c="dimmed">
          {outfit}
        </Text>
      )}

      {showRsvp && <RsvpBar totals={rsvp} compact />}

      {detailed && (fn.colours.length > 0 || fn.avoid_colours.length > 0) && (
        <Group gap={6}>
          {fn.colours.map((c) => (
            <Badge key={c} color="teal" variant="light">
              {c}
            </Badge>
          ))}
          {fn.avoid_colours.map((c) => (
            <Badge key={c} color="red" variant="light">
              {t('Avoid', 'Na pehnein', 'न पहनें')} {c}
            </Badge>
          ))}
        </Group>
      )}
      {detailed && fn.notes && (
        <Text size="sm" c="dimmed">
          {fn.notes}
        </Text>
      )}
      {onEdit && (
        <Group justify="flex-end">
          <Button variant="light" size="md" onClick={onEdit}>
            {t('Edit', 'Badlein', 'बदलें')}
          </Button>
        </Group>
      )}
    </Stack>
  );

  return to ? (
    <Paper
      component={Link}
      to={to}
      p="md"
      className="topic-card fn-card"
      data-tint={tint}
      style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}
    >
      {body}
    </Paper>
  ) : (
    <Paper p="md" className="fn-card" data-tint={tint}>
      {body}
    </Paper>
  );
}
