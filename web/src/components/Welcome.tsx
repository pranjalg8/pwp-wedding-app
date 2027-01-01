import { Link, useNavigate } from 'react-router-dom';
import { IconChevronRight } from '@tabler/icons-react';
import { useLanguage } from '../hooks/useLanguage';
import { usePlanFacts } from '../hooks/usePlanFacts';
import { daysUntil } from '../lib/planFacts';
import { Icon, type IconName } from './Icon';
import './welcome.css';

// Keep the private planning facts query out of the family shell.
function WeddingDate() {
  const {
    dates: { wedding },
  } = usePlanFacts();
  const { lang, t } = useLanguage();
  const days = daysUntil(wedding.start);
  const date = new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).formatRange(wedding.start, wedding.end);
  return (
    <p>
      {date}
      {days > 0 && <> · {t(days === 1 ? '1 day to go' : days + ' days to go', days + ' din baaki', days + ' दिन बाकी')}</>}
    </p>
  );
}

type Action = { to: string; icon: IconName; title: string; hint: string };

export function Welcome({ family }: { family: boolean }) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const actions: Action[] = [
    {
      to: '/transport',
      icon: 'car',
      title: t('Transport', 'Gaadi', 'गाड़ी'),
      hint: t('Pickups, drop-offs and drivers', 'Pickup, drop aur driver', 'पिकअप, ड्रॉप और ड्राइवर'),
    },
    {
      to: '/rooms',
      icon: 'stay',
      title: t('Rooms', 'Kamre', 'कमरे'),
      hint: t('Who is staying where?', 'Kaun kahaan rukega?', 'कौन कहाँ रुकेगा?'),
    },
    {
      to: '/check-in',
      icon: 'check',
      title: t('Check-in', 'Kaun aa gaya?', 'कौन आ गया?'),
      hint: t('Find guests and record arrivals', 'Mehmaan dhoondhein aur ginti likhein', 'मेहमान खोजें और गिनती लिखें'),
    },
    {
      to: '/guests?tab=households',
      icon: 'guests',
      title: t('Guest list', 'Mehmaan', 'मेहमान'),
      hint: t('Names, numbers and attendance', 'Naam, number aur kaun aa raha hai', 'नाम, नंबर और कौन आ रहा है'),
    },
    {
      to: '/functions?view=meals',
      icon: 'meals',
      title: t('Meals', 'Khaana', 'खाना'),
      hint: t('How many people will eat?', 'Kitne log khaayenge?', 'कितने लोग खाएँगे?'),
    },
    {
      to: '/family-actions',
      icon: 'outfits',
      title: t('Family tasks and outfits', 'Kaam aur kapde', 'काम और कपड़े'),
      hint: t('Who’s doing what and what to wear', 'Kiska kya kaam hai? Kya pehnein?', 'किसका क्या काम है? क्या पहनें?'),
    },
    {
      to: '/guests?tab=replies',
      icon: 'mailbox',
      title: t('Replies', 'Jawaab', 'जवाब'),
      hint: t('Review invitation replies', 'Nyote ke jawaab dekhein', 'न्योते के जवाब देखें'),
    },
    {
      to: '/guests/invitations',
      icon: 'cards',
      title: t('Pranjal’s invitations', 'Pranjal ke nyote', 'प्रांजल के निमंत्रण'),
      hint: t('WhatsApp links and PDFs', 'WhatsApp link aur PDF', 'WhatsApp लिंक और PDF'),
    },
    {
      to: '/guests?tab=invites',
      icon: 'mail',
      title: t('Invitations', 'Nyote', 'न्योते'),
      hint: t('Send cards and reminders', 'Card ya reminder bhejein', 'कार्ड या याद दिलाने का संदेश भेजें'),
    },
    {
      to: '/functions',
      icon: 'calendar',
      title: t('Schedule', 'Functions', 'कार्यक्रम'),
      hint: t('Dates, times and venues', 'Kab aur kahaan jaana hai?', 'कब और कहाँ जाना है?'),
    },
  ];
  if (!family)
    actions.push({
      to: '/shagun',
      icon: 'gift',
      title: t('Shagun', 'Shagun', 'शगुन'),
      hint: t('Private gift register', 'Sirf aap dono ke liye', 'सिर्फ़ आप दोनों के लिए'),
    });
  const search = t('Search', 'Dhoondhein', 'खोजें');
  return (
    <section className="wedding-welcome" aria-labelledby="welcome-title">
      <div className="welcome-banner">
        <div>
          <h1 id="welcome-title">{t('Wedding planner', 'Shaadi ki taiyaari', 'शादी की तैयारी')}</h1>
          {family ? <p>{t('Family home', 'Parivaar ke liye', 'परिवार के लिए')}</p> : <WeddingDate />}
        </div>
      </div>
      <form
        role="search"
        className="welcome-search"
        onSubmit={(event) => {
          event.preventDefault();
          const q = String(new FormData(event.currentTarget).get('q') ?? '').trim();
          navigate(q ? '/find?q=' + encodeURIComponent(q) : '/find');
        }}
      >
        <label>
          <Icon name="search" size={22} />
          <input
            type="search"
            name="q"
            enterKeyHint="search"
            aria-label={t('Guest name', 'Mehmaan ka naam', 'मेहमान का नाम')}
            placeholder={t('Guest name', 'Mehmaan ka naam', 'मेहमान का नाम')}
          />
        </label>
        <button type="submit">{search}</button>
      </form>
      <div className="welcome-actions">
        {actions.map((a) => (
          <Link key={a.to} to={a.to}>
            <span className="welcome-symbol">
              <Icon name={a.icon} size={26} />
            </span>
            <span>
              <strong>{a.title}</strong>
              <span>{a.hint}</span>
            </span>
            <IconChevronRight size={20} aria-hidden />
          </Link>
        ))}
      </div>
    </section>
  );
}
