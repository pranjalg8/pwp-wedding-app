import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Alert, Button, Checkbox, Group, Paper, SegmentedControl, SimpleGrid, Stack, Text, TextInput, Title } from '@mantine/core';
import { IconBrandWhatsapp, IconCopy, IconDownload, IconExternalLink, IconShare } from '@tabler/icons-react';

import { canShareFiles, whatsappSendUrl, type Lang } from '../lib/invites';
import { downloadCard, loadCard } from '../lib/cardFile';
import { cardForSide, fileName, guestLinks, guestName, type Edition } from '../lib/pranjal';
import './inviteHub.css';

function Attachment({ kind, lang, name }: {kind: Edition; lang: Lang; name: string}) {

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
    {'Could not prepare the PDF.'}
    <Button variant="subtle" onClick={() => { setError(false); setRetry(retry+1); }}>{'Try again'}</Button>
  </Alert>;
  return <>
    <Group grow>
      <Button disabled={!file} leftSection={<IconDownload size={18}/>} onClick={() => file && downloadCard(file)}>
        {file ? 'Download PDF' : 'Preparing PDF…'}
      </Button>
      {canShareFiles(navigator) && <Button variant="light" disabled={!file} leftSection={<IconShare size={18}/>} onClick={share}>
        {'Share PDF'}
      </Button>}
    </Group>
    {shareFailed && <Text role="alert">{'Download the PDF and attach it in WhatsApp.'}</Text>}
  </>;
}

export function InviteHub() {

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
    ['both', '14–15 Feb · Both days', 'Tilak & Mehendi onwards'],
    ['day2', '15 Feb · Full day', 'Phoolon ki Holi onwards'],
    ['wedding', '15 Feb · Evening', 'Baraat & Varmala · 5 pm onwards'],
  ] as const;
  const choice = choices.find(c => c[0] === kind)!;
  function clear() { setFeedback(''); setManual(''); }
  async function copy(value: string) {
    clear();
    try {
      await navigator.clipboard.writeText(value);
      setFeedback(value === invite ? 'Invitation link copied' : 'RSVP link copied');
    } catch { setManual(value); }
  }
  return <Stack className="invite-hub" gap="md" maw={760} mx="auto">
    <div>
      <Text fw={700} c="dimmed" size="sm">{'PRANJAL & PARIDHI · FEBRUARY 2027'}</Text>
      <Title order={1} size="h2">{'Pranjal’s invitations'}</Title>
    </div>
    <SimpleGrid cols={{base:1,sm:3}} spacing="xs" role="group" aria-label={'Choose invitation'}>
      {choices.map(([key,title,detail]) => <button className="edition" type="button" key={key} aria-pressed={kind===key}
        onClick={() => { clear(); setParams({card:key,lang}, {replace:true}); }}>
        <strong>{title}</strong><span>{detail}</span>
      </button>)}
    </SimpleGrid>
    <Paper withBorder p="md">
      <Stack gap="sm">
        <SegmentedControl fullWidth size="md" aria-label={'Invitation language'} value={lang}
          data={[{label:'English',value:'en'},{label:'हिंदी',value:'hi'}]}
          onChange={value => {clear(); setParams({card:kind,lang:value}, {replace:true});}}/>
        <TextInput size="md" autoComplete="off" maxLength={80} label={'Guest name (optional)'}
          value={input} onChange={e => { clear(); setInput(e.target.value); if (!e.target.value.trim()) setInclude(false); }}
          rightSectionWidth={input ? 78 : 0} rightSection={input && <Button variant="subtle" size="xs" onClick={() => {clear();setInput('');setInclude(false);}}>{'Clear'}</Button>}/>
        <Text size="sm" c="dimmed">{name ? 'Anyone with this link sees the name. The guest can edit it in RSVP.' : 'Leave blank for a standard invitation and an empty RSVP form.'}</Text>
        <Group justify="space-between" gap="xs">
          <Text fw={600}>{choice[1]} · {lang==='hi'?'हिंदी':'English'}</Text>
          <Button component="a" target="_blank" rel="noopener noreferrer" href={invite} variant="subtle" rightSection={<IconExternalLink size={16}/>}>{'Preview'}</Button>
        </Group>
        <Button component="a" target="_blank" rel="noopener noreferrer" href={whatsappSendUrl(null, invite)} color="teal" leftSection={<IconBrandWhatsapp size={21}/>}>
          {'Share link on WhatsApp'}
        </Button>
        <SimpleGrid cols={{base:1,xs:2}} spacing="xs">
          <Button variant="light" leftSection={<IconCopy size={17}/>} onClick={() => copy(invite)}>{'Copy invite link'}</Button>
          <Button variant="light" leftSection={<IconCopy size={17}/>} onClick={() => copy(reply)}>{'Copy RSVP link'}</Button>
        </SimpleGrid>
        <div role="status">{feedback}</div>
        {manual && <TextInput readOnly label={'Select and copy'} value={manual} onFocus={e=>e.currentTarget.select()}/>}
      </Stack>
    </Paper>
    <Paper withBorder p="md">
      <Stack gap="sm">
        <Text fw={700}>{choice[1]} · {lang==='hi'?'हिंदी':'English'} PDF</Text>
        {name && <Checkbox size="md" checked={include} onChange={e=>setInclude(e.currentTarget.checked)}
          label={'Add name to PDF and RSVP links' + ' · ' + name}/>}
        <Attachment key={kind+lang} kind={kind} lang={lang} name={include?name:''}/>
      </Stack>
    </Paper>
  </Stack>;
}
