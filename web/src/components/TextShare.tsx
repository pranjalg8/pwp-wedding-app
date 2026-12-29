import { useLanguage } from '../hooks/useLanguage';
import { Button, Group } from '@mantine/core';
import { notifications } from '@mantine/notifications';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

// Copy a plain-text list for WhatsApp, or print it (or save it as a PDF from the print dialog).
export function TextShare({
  title,
  text,
  disabled = false,
  label = 'list',
}: {
  title: string;
  text: string;
  disabled?: boolean;
  label?: string;
}) {
  const { t } = useLanguage();
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      notifications.show({
        color: 'teal',
        message: t('Copied. Paste it in WhatsApp.', 'Copy ho gaya. WhatsApp mein paste karein.', 'कॉपी हो गया। व्हाट्सऐप में पेस्ट करें।'),
        autoClose: 3000,
      });
    } catch {
      notifications.show({
        color: 'red',
        message: t('Could not copy. Use Print instead.', 'Copy nahi hua. Print karein.', 'कॉपी नहीं हुआ। प्रिंट करें।'),
      });
    }
  }
  function print() {
    const w = window.open('', '_blank');
    if (!w) {
      notifications.show({
        color: 'red',
        message: t(
          'Allow pop-ups to print, or use Copy instead.',
          'Print ke liye pop-ups allow karein ya copy karein.',
          'प्रिंट के लिए पॉप-अप की अनुमति दें या कॉपी करें।',
        ),
      });
      return;
    }
    w.document.write(
      `<!doctype html><html lang="${t('en','hi-Latn','hi')}"><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font:16px/1.5 system-ui,sans-serif;margin:24px}pre{white-space:pre-wrap;font:inherit}</style></head><body><pre>${esc(text)}</pre></body></html>`,
    );
    w.document.close();
    w.focus();
    w.print();
  }
  return (
    <Group gap="xs">
      <Button size="md" mih={46} variant="light" disabled={disabled} onClick={() => void copy()}>
        {t('Copy ' + label, label + ' copy karein', label + ' कॉपी करें')}
      </Button>
      <Button size="md" mih={46} variant="subtle" disabled={disabled} onClick={print}>
        {t('Print', 'Print karein', 'प्रिंट करें')}
      </Button>
    </Group>
  );
}
