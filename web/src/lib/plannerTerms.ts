// Translate only planner vocabulary. Names, messages and editable values remain untouched.
const terms: Record<string, string> = {
  Focus: 'Dhyaan dein',
  Waiting: 'Intezaar',
  Later: 'Baad mein',
  DONE: 'HO GAYA',
  LATER: 'BAAD MEIN',
  FOCUS: 'DHYAAN DEIN',
  WAITING: 'INTEZAAR',
  Done: 'Ho gaya',
  'Waiting on someone': 'Kisi ke jawaab ka intezaar',
  'Wedding day': 'Shaadi ka din',
  Dance: 'Naach',
  'Photography and video': 'Photo aur video',
  Gifts: 'Tohfe',
  'Both of us': 'Hum dono',
  New: 'Naya',
  Improved: 'Behtar hua',
  Fixed: 'Theek hua',
  Type: 'Kis tarah ka',
  Title: 'Naam',
  Status: 'Haalaat',
  Detail: 'Jaankari',
  Amount: 'Rakam',
  'Kind of amount': 'Rakam ka prakaar',
  'Where the number comes from': 'Rakam kahaan se mili',
  Open: 'Baaki',
  'In progress': 'Chal raha hai',
  Paid: 'De diya',
  'Planned budget': 'Tay budget',
  Quote: 'Daam',
  Money: 'Paise',
  'No date': 'Tareekh nahi',
  Chosen: 'Chuna gaya',
  Shortlisted: 'Pasand aaya',
  Considering: 'Soch rahe hain',
  'On hold': 'Roka hua',
  Rejected: 'Mana kiya',
  Decided: 'Tay ho gaya',
  Snoozed: 'Baad ke liye rakha',
  'Queued for focus time': 'Dhyaan dene ke liye rakha',
  Dropped: 'Hata diya',
  Undone: 'Wapas kar diya',
  Wedding: 'Shaadi',
  Family: 'Parivaar',
  Personal: 'Niji',
  Decision: 'Faisla',
  Question: 'Sawaal',
  'To do': 'Kaam',
  Date: 'Tareekh',
  Info: 'Jaankari',
  'Due today': 'Aaj tak',
  'Due tomorrow': 'Kal tak',
  yesterday: 'Kal',
  'just now': 'Abhi',
  decision: 'Faisla',
  todo: 'Kaam',
  vendor: 'Vendor',
  budget_line: 'Budget ki entry',
  note: 'Note',
  open: 'Baaki',
  in_progress: 'Chal raha hai',
  decided: 'Tay ho gaya',
  done: 'Ho gaya',
  high: 'Zyaada',
  low: 'Kam',
  medium: 'Beech ka',
  INSERT: 'Joda',
  UPDATE: 'Badla',
  DELETE: 'Hataya',
  blank: 'Khaali',
};
export function plannerTerm(translate: (english: string, roman: string) => string, label: string) {
  if (!label) return label;
  const roman = Object.hasOwn(terms, label)
    ? terms[label]
    : label
        .replace(/^Overdue (\d+) days?$/, '$1 din ki deri')
        .replace(/^(\d+) d overdue/, '$1 din ki deri')
        .replace(/^Due in (\d+) (?:days|d)\b/, '$1 din mein')
        .replace(/^Due /, 'Tareekh ')
        .replace(/(\d+) d\)/, '$1 din)')
        .replace(/(\d+)h ago/, '$1 ghante pehle')
        .replace(/(\d+) days ago/, '$1 din pehle')
        .replace(/^today /, 'aaj ')
        .replace(/^tomorrow /, 'kal ');
  return translate(label, roman);
}
