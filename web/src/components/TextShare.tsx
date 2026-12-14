import { Button, Group } from '@mantine/core';
import { notifications } from '@mantine/notifications';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

// Copy a plain-text list for WhatsApp, or print it (or save it as a PDF from the print dialog).
export function TextShare({ title, text, disabled = false, label = 'list' }: { title: string; text: string; disabled?: boolean; label?: string }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      notifications.show({ color: 'teal', message: `The ${label} is copied. Paste it in WhatsApp.`, autoClose: 3000 });
    } catch {
      notifications.show({ color: 'red', message: 'Could not copy. Use Print instead.' });
    }
  }
  function print() {
    const w = window.open('', '_blank');
    if (!w) {
      notifications.show({ color: 'red', message: 'Allow pop-ups to print, or use Copy instead.' });
      return;
    }
    w.document.write(
      `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font:16px/1.5 system-ui,sans-serif;margin:24px}pre{white-space:pre-wrap;font:inherit}</style></head><body><pre>${esc(text)}</pre></body></html>`,
    );
    w.document.close();
    w.focus();
    w.print();
  }
  return (
    <Group gap="xs">
      <Button size="compact-sm" variant="light" disabled={disabled} onClick={() => void copy()}>
        Copy {label}
      </Button>
      <Button size="compact-sm" variant="subtle" disabled={disabled} onClick={print}>
        Print
      </Button>
    </Group>
  );
}
