// Printed cards with a QR code, for households who would rather hold a card than open a WhatsApp link (mostly elders).
// Each card names only that household's days, and its QR opens the household's own personal link, so they can see the
// programme and reply on the invite site like everyone else. Pure functions, so the page and the tests agree.
import { greetingName, REPLY_BY, SIGN_OFF, type Lang, type Owner } from './invites';

const EN_WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const HI_WEEKDAY = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
const EN_MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const HI_MONTH = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];

// "2027-02-14" -> "Sunday 14 February" / "रविवार, 14 फ़रवरी"
export function cardDay(iso: string, lang: Lang) {
  const [y, m, d] = iso.split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return lang === 'hi' ? `${HI_WEEKDAY[wd]}, ${d} ${HI_MONTH[m - 1]}` : `${EN_WEEKDAY[wd]} ${d} ${EN_MONTH[m - 1]}`;
}

export type CardText = {
  couple: string;
  greeting: string;
  invite: string;
  days: string[]; // one line per invited day
  venue: string;
  scan: string; // the line beside the QR code
  sign: string;
};

// The words on one card. The reply-by date is left out once it has passed, as in the WhatsApp text.
export function cardText({
  lang,
  name,
  days,
  weddingOnly = false,
  sender,
  now = new Date(),
}: {
  lang: Lang;
  name: string;
  days: string[];
  weddingOnly?: boolean;
  sender: Owner;
  now?: Date;
}): CardText {
  const greet = greetingName(name);
  const sorted = [...days].sort();
  const by = now.getTime() <= new Date(`${REPLY_BY}T23:59:59+05:30`).getTime();
  const lastDay = sorted[sorted.length - 1];
  const dayLine = (iso: string) => {
    const base = cardDay(iso, lang);
    if (!weddingOnly || iso !== lastDay) return base;
    return lang === 'hi' ? `${base} (बारात से)` : `${base} (from the Baraat)`;
  };
  if (lang === 'hi') {
    return {
      couple: 'प्रांजल संग परिधि',
      greeting: `नमस्ते ${greet} जी`,
      invite: 'प्रांजल संग परिधि के शुभ विवाह में आप सपरिवार सादर आमंत्रित हैं।',
      days: sorted.map(dayLine),
      venue: 'रॉयल पेपर होटल्स एवं रिसॉर्ट्स, काठूवास (जयपुर–दिल्ली एक्सप्रेसवे)',
      scan: by
        ? `कोड स्कैन करके कार्यक्रम देखें और ${cardDay(REPLY_BY, 'hi')} तक बताएं कि कौन-कौन आ रहा है।`
        : 'कोड स्कैन करके कार्यक्रम देखें और बताएं कि कौन-कौन आ रहा है।',
      sign: SIGN_OFF.hi[sender],
    };
  }
  return {
    couple: 'Pranjal & Paridhi',
    greeting: `Namaste ${greet} ji`,
    invite: "With great joy we invite you and your family to Pranjal & Paridhi's wedding.",
    days: sorted.map(dayLine),
    venue: 'Royal Pepper Hotels & Resorts, Kathuwas (Jaipur–Delhi Expressway)',
    scan: by
      ? `Scan the code to see the programme and tell us who is coming, by ${cardDay(REPLY_BY, 'en')}.`
      : 'Scan the code to see the programme and tell us who is coming.',
    sign: SIGN_OFF.en[sender],
  };
}
