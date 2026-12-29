import {
  IconActivity, IconAlarm, IconAlertTriangle, IconArmchair, IconArrowBackUp, IconArrowUpRight, IconBed, IconBell, IconBolt, IconBook2,
  IconBuildingArch, IconCalendarEvent, IconCamera, IconCards, IconCar, IconChecklist, IconChevronDown, IconCheck,
  IconClipboardList, IconDiamond, IconDots, IconFileText, IconFlower, IconFolders, IconGift, IconHanger, IconHeart, IconHome,
  IconHourglass, IconKey, IconLeaf, IconLink, IconLock, IconLockOpen, IconLuggage, IconMailbox, IconMessageCircle, IconMusic, IconPaperclip, IconPhoto,
  IconPlane, IconReceipt, IconRefresh, IconSearch, IconShip, IconShoppingBag, IconTarget, IconTrash, IconUsers, IconWallet, IconBeach,
  IconToolsKitchen2, IconBus, IconBriefcase, IconGlassFull, IconMail, type Icon as TablerIcon,
} from '@tabler/icons-react';

// The one icon set for the app: one size scale, one stroke, always the colour of the text around it.
const ICONS = {
  activity: IconActivity, alarm: IconAlarm, alert: IconAlertTriangle, home: IconHome, tasks: IconChecklist, areas: IconFolders,
  functions: IconBuildingArch, guests: IconUsers, week: IconCalendarEvent, budget: IconWallet, vendors: IconBriefcase,
  knowledge: IconBook2, honeymoon: IconBeach, gift: IconGift, share: IconLink, bell: IconBell, feed: IconBolt, more: IconDots,
  lock: IconLock, unlock: IconLockOpen, search: IconSearch, receipt: IconReceipt, file: IconFileText, history: IconClipboardList,
  cards: IconCards, camera: IconCamera, car: IconCar, luggage: IconLuggage, mail: IconMail, mailbox: IconMailbox, photo: IconPhoto,
  paperclip: IconPaperclip, chat: IconMessageCircle, target: IconTarget, wait: IconHourglass, trash: IconTrash, undo: IconArrowBackUp,
  flip: IconRefresh, heart: IconHeart, check: IconCheck, down: IconChevronDown, out: IconArrowUpRight, key: IconKey,
  calendar: IconCalendarEvent, jewellery: IconDiamond, outfits: IconHanger, decor: IconFlower, mehndi: IconLeaf, dance: IconMusic,
  meals: IconToolsKitchen2, stay: IconBed, shopping: IconShoppingBag, reception: IconGlassFull, newHome: IconArmchair, flower: IconFlower,
  flight: IconPlane, transfer: IconBus, ferry: IconShip,
} satisfies Record<string, TablerIcon>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const C = ICONS[name];
  return <C size={size} stroke={1.5} aria-hidden style={{ flexShrink: 0, verticalAlign: '-0.18em' }} />;
}
