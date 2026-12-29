import { useHinglish } from '../hooks/useLanguage';
import { Icon } from './Icon';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Button, Checkbox, FileButton, Group, Modal, Select, Stack, Text } from '@mantine/core';
import { useEditMode } from '../hooks/useEditMode';
import { supabase, type Topic } from '../lib/supabase';
import { mimeOf } from '../lib/quoteFile';

const MAX_BYTES = 10 * 1024 * 1024;
const safeName = (n: string) => n.replace(/[^\w.-]+/g, '_').slice(-80) || 'document';

type Result = { payments: number; tasks: number; notes: number; skipped: string[]; summary: string };

// Upload or photograph a vendor quote or contract. Gemini reads it and files proposals in Suggestions; nothing in
// the planner changes until one of you accepts.
export function QuoteUpload({
  topics = [],
  label,
  variant = 'light',
}: {
  topics?: Pick<Topic, 'id' | 'label'>[];
  label?: string;
  variant?: 'light' | 'default' | 'subtle';
}) {
  const hx = useHinglish();
  const ERRORS: Record<string, string> = {
    not_configured: hx(
      'Reading documents is not switched on yet (no AI key on the server).',
      'Dastaavez padhne ki seva chaalu nahi hai.',
    ),
    rate_limited: hx(
      'The AI is busy or the hourly limit is reached. Try again in a few minutes.',
      'AI vyast hai ya seema poori ho gayi. Thodi der mein phir koshish karein.',
    ),
    too_big: hx(
      'That file is over 10 MB. Try a smaller photo or a compressed PDF.',
      'File 10 MB se badi hai. Chhoti photo ya PDF chunein.',
    ),
    unreadable: hx(
      'Could not read anything from that file. A clearer, flatter photo usually helps.',
      'Padh nahi paaye. Saaf, seedhi photo lein.',
    ),
    ai_unavailable: hx('The AI could not be reached. Try again shortly.', 'AI se sampark nahi hua. Phir koshish karein.'),
  };

  const { isUnlocked } = useEditMode();
  const [opened, setOpened] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [topicId, setTopicId] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<'idle' | 'upload' | 'read'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const reset = () => {
    setFile(null);
    setConsent(false);
    setError(null);
    setResult(null);
    setBusy('idle');
  };

  function pick(f: File | null) {
    setError(null);
    if (!f) return;
    setFile(null);
    setConsent(false);
    if (!mimeOf(f.name, f.type))
      return setError(hx('Please choose a photo (JPG, PNG, WebP, HEIC) or a PDF.', 'Photo (JPG, PNG, WebP, HEIC) ya PDF chunein.'));
    if (f.size > MAX_BYTES)
      return setError(
        hx(
          'That file is over 10 MB. Try a smaller photo or a compressed PDF.',
          'File 10 MB se badi hai. Chhoti photo ya PDF chunein.',
        ),
      );
    setFile(f);
  }

  async function send() {
    if (!file || !consent || !isUnlocked || busy !== 'idle') return;
    const mime = mimeOf(file.name, file.type)!;
    setError(null);
    setBusy('upload');
    const { data: u } = await supabase.auth.getUser();
    const path = `${crypto.randomUUID()}/${safeName(file.name)}`;
    const up = await supabase.storage.from('documents').upload(path, file, { contentType: mime });
    if (up.error) {
      setBusy('idle');
      return setError(hx('Upload failed: ', 'Upload nahi hua. ') + up.error.message);
    }
    const ins = await supabase
      .from('documents')
      .insert({ storage_path: path, file_name: file.name.slice(0, 120), mime_type: mime, topic_id: topicId, uploaded_by: u.user?.id })
      .select('id')
      .single();
    if (ins.error || !ins.data) {
      setBusy('idle');
      return setError(hx('Could not save the document: ', 'Dastaavez save nahi hua. ') + (ins.error?.message ?? 'unknown'));
    }
    setBusy('read');
    const { data, error: fnErr } = await supabase.functions.invoke('doc-extract', { body: { document_id: ins.data.id } });
    setBusy('idle');
    if (fnErr) {
      let code = '';
      try {
        const body = (await (fnErr as { context?: Response }).context?.clone().json()) as { error?: string } | undefined;
        code = body?.error ?? '';
      } catch {
        // not a JSON error body
      }
      return setError(ERRORS[code] ?? hx('Something went wrong reading the document.', 'Dastaavez padhne mein dikkat aayi.'));
    }
    setResult(data as Result);
  }

  const total = result ? result.payments + result.tasks + result.notes : 0;

  return (
    <>
      <Button
        variant={variant}
        color="rose"
        size="sm"
        leftSection={<Icon name="paperclip" size={16} />}
        onClick={() => setOpened(true)}
      >
        {label ?? hx('Add a quote', 'Bhaav jodein')}
      </Button>
      <Modal
        opened={opened}
        onClose={() => {
          setOpened(false);
          reset();
        }}
        title={hx('Add a quote or contract', 'Bhaav ya contract jodein')}
        centered
      >
        <Stack gap="sm">
          {!result && (
            <>
              <Text size="sm" c="dimmed">
                {hx(
                  'Photograph or upload a vendor quote, estimate or contract. Gemini reads it and proposes payments, tasks and a note of the terms. You review each one in Suggestions; nothing is added until you accept.',
                  'Vendor ka bhaav ya contract upload karein. Gemini payments, kaam aur shartein sujhaayega. Sujhaav dekhkar manzoor karne par hi plan badlega.',
                )}
              </Text>
              {!isUnlocked && (
                <Alert color="yellow">
                  {hx('Unlock edit mode first (the lock at the top) to add a document.', 'Pehle upar taala kholein.')}
                </Alert>
              )}
              <Group gap="xs">
                <FileButton onChange={pick} accept="image/*,application/pdf">
                  {(props) => (
                    <Button {...props} variant="default" disabled={!isUnlocked || busy !== 'idle'}>
                      {hx('Choose a photo or PDF', 'Photo ya PDF chunein')}
                    </Button>
                  )}
                </FileButton>
                <Text size="sm" style={{ overflowWrap: 'anywhere' }}>
                  {file ? `${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)` : hx('Nothing chosen', 'Kuch nahi chuna')}
                </Text>
              </Group>
              <Select
                label={hx('Which area is it for? (optional)', 'Kaunsi mad? (zaroori nahi)')}
                placeholder={hx('Let Gemini work it out', 'Gemini ko chunne dein')}
                data={topics.map((t) => ({ value: t.id, label: t.label }))}
                value={topicId}
                onChange={setTopicId}
                clearable
                searchable
              />
              <Checkbox
                checked={consent}
                onChange={(e) => setConsent(e.currentTarget.checked)}
                label={hx(
                  "I am happy for this file to be sent to Google's Gemini (free tier) to be read. The file is saved in the planner. Remove bank details before uploading.",
                  'Main file ko planner mein save karne aur Google Gemini (free tier) ko bhejne ke liye raazi hoon. Pehle bank ki jaankari hata dein.',
                )}
              />
              {error && (
                <Alert role="alert" color="red">
                  {error}
                </Alert>
              )}
              <Button color="rose" onClick={send} disabled={!file || !consent || !isUnlocked} loading={busy !== 'idle'}>
                {busy === 'read'
                  ? hx('Reading the document…', 'Dastaavez padh rahe hain…')
                  : busy === 'upload'
                    ? hx('Uploading…', 'Upload ho raha hai…')
                    : hx('Read it', 'Padhein')}
              </Button>
            </>
          )}
          {result && (
            <>
              <Alert
                color={total ? 'teal' : 'yellow'}
                title={
                  total
                    ? hx(`${total} ${total === 1 ? 'suggestion' : 'suggestions'} ready`, `${total} sujhaav taiyaar`)
                    : hx('Nothing to propose', 'Koi sujhaav nahi')
                }
              >
                <Text size="sm">
                  {result.summary || hx('Read.', 'Padh liya.')}
                  {total > 0 &&
                    hx(
                      ` ${result.payments} payment${result.payments === 1 ? '' : 's'}, ${result.tasks} task${result.tasks === 1 ? '' : 's'}${result.notes ? ', 1 note of the terms' : ''}.`,
                      ` ${result.payments} payment, ${result.tasks} kaam${result.notes ? ', sharton ka 1 note' : ''}.`,
                    )}
                </Text>
              </Alert>
              {result.skipped.length > 0 && (
                <Text size="xs" c="dimmed">
                  {hx('Left out:', 'Chhod diya')} {result.skipped.join('; ')}
                </Text>
              )}
              <Group>
                {total > 0 && (
                  <Button
                    component={Link}
                    to="/activity/suggestions"
                    color="rose"
                    onClick={() => {
                      setOpened(false);
                      reset();
                    }}
                  >
                    {hx('Review suggestions', 'Sujhaav dekhein')}
                  </Button>
                )}
                <Button variant="subtle" color="gray" onClick={() => reset()}>
                  {hx('Add another', 'Aur jodein')}
                </Button>
              </Group>
            </>
          )}
        </Stack>
      </Modal>
    </>
  );
}
