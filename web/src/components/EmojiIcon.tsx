import { Icon, type IconName } from './Icon';

// Trip plans store an emoji per line (some of them in the database). Show the matching line icon instead.
const FROM_EMOJI: Record<string, IconName> = {
  '✈': 'flight', '🛬': 'flight', '🛫': 'flight', '🚕': 'car', '🚗': 'car', '🛺': 'car', '🚐': 'transfer', '🚌': 'transfer', '⛴': 'ferry', '🚤': 'ferry', '⛵': 'ferry',
  '🏨': 'stay', '🛏': 'stay', '🏠': 'home', '🧳': 'luggage', '⏳': 'wait', '⏰': 'alarm', '📸': 'camera', '🍜': 'reception', '🥂': 'reception', '🍽': 'reception', '☕': 'reception',
  '💸': 'budget', '💰': 'budget', '⚠': 'alert', '💆': 'mehndi', '🗺': 'flight', '🧭': 'flight', '🎨': 'cards', '🖌': 'cards', '🏮': 'functions', '🫶': 'heart', '🏖': 'honeymoon', '🏝': 'honeymoon', '🌴': 'honeymoon', '🌅': 'honeymoon', '🌇': 'honeymoon',
};

export function EmojiIcon({ emoji, size = 18 }: { emoji?: string | null; size?: number }) {
  return <Icon name={FROM_EMOJI[(emoji ?? '').replace(/️/g, '')] ?? 'flower'} size={size} />;
}
