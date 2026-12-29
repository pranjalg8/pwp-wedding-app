import { useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { Button, Menu } from '@mantine/core';
import { LanguageContext, languages, translate, useLanguage, type Language, type ReadingSize } from '../hooks/useLanguage';
import { Icon } from './Icon';
import './access.css';

function read<T extends string>(key: string, allowed: T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key) as T;
    return allowed.includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* The preference still applies for this session. */
  }
}
const sizes: ReadingSize[] = ['normal', 'large', 'extra'];
const tags = { en: 'en-IN', hinglish: 'hi-Latn-IN', hi: 'hi-IN' };
export function LanguageProvider({ account, family, children }: { account: string; family: boolean; children: ReactNode }) {
  const prefix = 'pwp.reader.' + account + '.';
  const values = Object.keys(languages) as Language[];
  const [lang, change] = useState(() => read(prefix + 'lang', values, read('pwp.reader.login.lang', values, 'en')));
  const [size, resize] = useState(() =>
    read(prefix + 'size', sizes, family ? 'large' : read('pwp.reader.login.size', sizes, 'normal')),
  );
  const t = useMemo(() => translate(lang), [lang]);
  useLayoutEffect(() => {
    const root = document.documentElement,
      prev = root.lang;
    root.lang = tags[lang];
    root.dataset.reader = size;
    if (size !== 'normal') root.dataset.large = '';
    return () => {
      root.lang = prev;
      delete root.dataset.reader;
      delete root.dataset.large;
    };
  }, [lang, size]);
  return (
    <LanguageContext.Provider
      value={{
        lang,
        size,
        t,
        setLang: (v) => {
          save(prefix + 'lang', v);
          change(v);
        },
        setSize: (v) => {
          save(prefix + 'size', v);
          resize(v);
        },
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function ReadingMenu() {
  const { lang, size, t, setLang, setSize } = useLanguage();
  const labels = {
    normal: t('Normal', 'Normal', 'सामान्य'),
    large: t('Large', 'Bada', 'बड़ा'),
    extra: t('Extra large', 'Aur bada', 'और बड़ा'),
  };
  return (
    <Menu position="bottom-end" width={245} withinPortal>
      <Menu.Target>
        <Button
          className="reading-choice"
          variant="light"
          aria-label={languages[lang] + ' · ' + t('Language and text size', 'Bhasha aur text size', 'भाषा और अक्षर का आकार')}
          rightSection={<Icon name="down" size={14} />}
        >
          {languages[lang]} · Aa
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>{t('Language', 'Bhasha', 'भाषा')}</Menu.Label>
        {(Object.keys(languages) as Language[]).map((k) => (
          <Menu.Item
            key={k}
            lang={tags[k]}
            onClick={() => setLang(k)}
            rightSection={lang === k ? <Icon name="check" /> : null}
            aria-label={languages[k] + (lang === k ? t(' selected', ' chuna hua', ' चुनी गई') : '')}
          >
            {languages[k]}
          </Menu.Item>
        ))}
        <Menu.Divider />
        <Menu.Label>{t('Text size', 'Text size', 'अक्षर का आकार')}</Menu.Label>
        {sizes.map((k) => (
          <Menu.Item
            key={k}
            onClick={() => setSize(k)}
            rightSection={k === size ? <Icon name="check" /> : null}
            aria-label={labels[k] + (k === size ? t(' selected', ' chuna hua', ' चुना गया') : '')}
          >
            {labels[k]}
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
}
