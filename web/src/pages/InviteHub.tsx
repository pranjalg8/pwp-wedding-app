import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alert, Button, Checkbox, Group, Paper, SegmentedControl, SimpleGrid, Stack, Text, TextInput, Title } from '@mantine/core';
import { IconBrandWhatsapp, IconCopy, IconDownload, IconExternalLink, IconShare } from '@tabler/icons-react';
import { useLanguage } from '../hooks/useLanguage';
import { canShareFiles, whatsappSendUrl, type Lang } from '../lib/invites';
import { downloadCard, loadCard } from '../lib/cardFile';
import { cardForSide, fileName, guestLinks, guestName, type Edition } from '../lib/pranjal';
import './inviteHub.css';

function Attachment({ kind, lang, name }: {kind: Edition; lang: Lang; name: string}) {
  const { t } = useLanguage();
  const [base, setBase] = useState<File>();
  const [personal, setPersonal] = useState<{name: string; file: File}>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [shareFailed, setShareFailed] = useState(false);
  useEffect(() => {
    let active = true;
    loadCard(cardForSide(kind, lang, 'groom')!, fileName(kind, lang))
      .then(file => { if (active) setBase(file); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [kind, lang, retry]);
  useEffect(() => {
    if (!base || !name) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const { namedCard } = await import('../lib/personalPdf');
        const file = await namedCard(base, kind, lang, name);
        if (active) setPersonal({ name, file });
      } catch { if (active) setError(true); }
    }, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [base, kind, lang, name]);
  const file = name ? (personal?.name === name ? personal.file : undefined) : base;
  async function share() {
    if (!file) return;
    try { await navigator.share({ files: [file] }); }
    catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) setShareFailed(true); }
  }
  if (error && !file) return <Alert color="orange">
    {t('Could not prepare the PDF.', 'PDF nahi bani.', 'पीडीएफ़ तैयार नहीं हुई।')}
    <Button variant="subtle" onClick={() => { setError(false); setRetry(retry+1); }}>{t('Try again','Phir se','दोबारा कोशिश करें')}</Button>
  </Alert>;
  return <>
    <Group grow>
      <Button disabled={!file} leftSection={<IconDownload size={18}/>} onClick={() => file && downloadCard(file)}>
        {file ? t('Download PDF','PDF download karein','PDF डाउनलोड करें') : t('Preparing PDF…','PDF ban rahi hai…','PDF बन रही है…')}
      </Button>
      {canShareFiles(navigator) && <Button variant="light" disabled={!file} leftSection={<IconShare size={18}/>} onClick={share}>
        {t('Share PDF','PDF bhejein','PDF भेजें')}
      </Button>}
    </Group>
    {shareFailed && <Text role="alert">{t('Download the PDF and attach it in WhatsApp.', 'PDF download karke WhatsApp par lagayein.', 'PDF डाउनलोड करके WhatsApp पर लगाएँ।')}</Text>}
  </>;
}

export function InviteHub() {
  const { t } = useLanguage();
  const [params, setParams] = useSearchParams();
  const selection = params.get('card');
  const kind: Edition = selection === 'day2' || selection === 'wedding' ? selection : 'both';
  const lang: Lang = params.get('lang') === 'hi' ? 'hi' : 'en';
  const [input, setInput] = useState('');
  const [include, setInclude] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [manual, setManual] = useState('');
  const name = guestName(input);
  const {invite, reply} = guestLinks(kind, lang, name);
  const choices = [
    ['both', t('14–15 Feb · Both days', '14–15 Feb · Dono din', '14–15 फ़रवरी · दोनों दिन'), t('Tilak & Mehendi onwards','Tilak aur Mehendi se','तिलक और मेहंदी से')],
    ['day2', t('15 Feb · Full day','15 Feb · Poora din','15 फ़रवरी · पूरा दिन'), t('Phoolon ki Holi onwards','Phoolon ki Holi se','फूलों की होली से')],
    ['wedding', t('15 Feb · Evening','15 Feb · Shaam','15 फ़रवरी · शाम'), t('Baraat & Varmala · 5 pm onwards','Baraat aur Varmala · 5 baje se','बारात और वरमाला · शाम 5 बजे से')],
  ] as const;
  const choice = choices.find(c => c[0] === kind)!;
  function clear() { setFeedback(''); setManual(''); }
  async function copy(value: string) {
    clear();
    try {
      await navigator.clipboard.writeText(value);
      setFeedback(value === invite ? t('Invitation link copied','Nyote ka link copy hua','न्योते का लिंक कॉपी हुआ') : t('RSVP link copied','RSVP link copy hua','RSVP लिंक कॉपी हुआ'));
    } catch { setManual(value); }
  }
  return <Stack className="invite-hub" gap="md" maw={760} mx="auto">
    <div>
      <Text fw={700} c="dimmed" size="sm">{t('PRANJAL & PARIDHI · FEBRUARY 2027','PRANJAL & PARIDHI · FEBRUARY 2027','प्रांजल और परिधि · फ़रवरी 2027')}</Text>
      <Title order={1} size="h2">{t('Pranjal’s invitations','Pranjal ke nyote','प्रांजल के निमंत्रण')}</Title>
    </div>
    <SimpleGrid cols={{base:1,sm:3}} spacing="xs" role="group" aria-label={t('Choose invitation','Nyota chunein','निमंत्रण चुनें')}>
      {choices.map(([key,title,detail]) => <button className="edition" type="button" key={key} aria-pressed={kind===key}
        onClick={() => { clear(); setParams({card:key,lang}, {replace:true}); }}>
        <strong>{title}</strong><span>{detail}</span>
      </button>)}
    </SimpleGrid>
    <Paper withBorder p="md">
      <Stack gap="sm">
        <SegmentedControl fullWidth size="md" aria-label={t('Invitation language','Nyote ki bhasha','निमंत्रण की भाषा')} value={lang}
          data={[{label:'English',value:'en'},{label:'हिंदी',value:'hi'}]}
          onChange={value => {clear(); setParams({card:kind,lang:value}, {replace:true});}}/>
        <TextInput size="md" autoComplete="off" maxLength={80} label={t('Guest name (optional)','Mehmaan ka naam (zaroori nahi)','मेहमान का नाम (वैकल्पिक)')}
          value={input} onChange={e => { clear(); setInput(e.target.value); if (!e.target.value.trim()) setInclude(false); }}
          rightSectionWidth={input ? 78 : 0} rightSection={input && <Button variant="subtle" size="xs" onClick={() => {clear();setInput('');setInclude(false);}}>{t('Clear','Hatayein','हटाएँ')}</Button>}/>
        <Text size="sm" c="dimmed">{name ? t('Anyone with this link sees the name. The guest can edit it in RSVP.', 'Link kholne par naam dikhega. RSVP mein naam badal sakte hain.', 'लिंक खोलने पर नाम दिखेगा। मेहमान RSVP में नाम बदल सकते हैं।') : t('Leave blank for a standard invitation and an empty RSVP form.', 'Bina naam ke saada nyota aur khaali RSVP milega.', 'सामान्य न्योते और ख़ाली RSVP के लिए नाम न भरें।')}</Text>
        <Group justify="space-between" gap="xs">
          <Text fw={600}>{choice[1]} · {lang==='hi'?'हिंदी':'English'}</Text>
          <Button component="a" target="_blank" rel="noopener noreferrer" href={invite} variant="subtle" rightSection={<IconExternalLink size={16}/>}>{t('Preview','Dekhein','देखें')}</Button>
        </Group>
        <Button component="a" target="_blank" rel="noopener noreferrer" href={whatsappSendUrl(null, invite)} color="teal" leftSection={<IconBrandWhatsapp size={21}/>}>
          {t('Share link on WhatsApp','WhatsApp par link bhejein','WhatsApp पर लिंक भेजें')}
        </Button>
        <SimpleGrid cols={{base:1,xs:2}} spacing="xs">
          <Button variant="light" leftSection={<IconCopy size={17}/>} onClick={() => copy(invite)}>{t('Copy invite link','Nyote ka link copy karein','न्योते का लिंक कॉपी करें')}</Button>
          <Button variant="light" leftSection={<IconCopy size={17}/>} onClick={() => copy(reply)}>{t('Copy RSVP link','RSVP link copy karein','RSVP लिंक कॉपी करें')}</Button>
        </SimpleGrid>
        <div role="status">{feedback}</div>
        {manual && <TextInput readOnly label={t('Select and copy','Chun kar copy karein','चुनकर कॉपी करें')} value={manual} onFocus={e=>e.currentTarget.select()}/>}
      </Stack>
    </Paper>
    <Paper withBorder p="md">
      <Stack gap="sm">
        <Text fw={700}>{choice[1]} · {lang==='hi'?'हिंदी':'English'} PDF</Text>
        {name && <Checkbox size="md" checked={include} onChange={e=>setInclude(e.currentTarget.checked)}
          label={t('Add name to PDF and RSVP links','PDF aur RSVP link par naam daalein','PDF और RSVP लिंक पर नाम जोड़ें') + ' · ' + name}/>}
        <Attachment key={kind+lang} kind={kind} lang={lang} name={include?name:''}/>
      </Stack>
    </Paper>
  </Stack>;
}
