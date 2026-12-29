import { sharedCopy } from '../lib/sharedCopy';
import { useHinglish } from '../hooks/useLanguage';
import { useRef, useState } from 'react';
import { Alert, Button, Group, Image, NumberInput, Select, Stack, Switch, Text, TextInput, Textarea } from '@mantine/core';
import { supabase } from '../lib/supabase';
import { useDirty } from '../hooks/useDirty';
import { FormModal } from './FormModal';
import { CATEGORIES, isWebAddress, parsePrice, shrinkPicture, storeOf, type WishItem } from '../lib/wishlist';

type Found = {
  ok: boolean;
  partial?: boolean;
  reason?: string;
  store?: string | null;
  title?: string | null;
  image?: string | null;
  price_min?: number | null;
  price_max?: number | null;
  empty?: boolean;
};

// Add or change a wishlist item. "Fill from link" reads the product page and fills what is still blank;
// everything can also be typed in by hand, and a picture can be a web address or a photo from this device.
export function WishlistEditor({
  item,
  opened,
  onClose,
  onSaved,
}: {
  item: WishItem | null;
  opened: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const hx = useHinglish();

  const [url, setUrl] = useState(item?.url ?? '');
  const [title, setTitle] = useState(item?.title ?? '');
  const [category, setCategory] = useState(item?.category ?? 'Other');
  const [note, setNote] = useState(item?.note ?? '');
  const [imageUrl, setImageUrl] = useState(item?.image_url ?? '');
  const [priceMin, setPriceMin] = useState<string | number>(item?.price_min ?? '');
  const [priceMax, setPriceMax] = useState<string | number>(item?.price_max ?? '');
  const [quantity, setQuantity] = useState<string | number>(item?.quantity ?? 1);
  const [hidden, setHidden] = useState(item?.hidden ?? false);
  const [filling, setFilling] = useState(false);
  const [fillNote, setFillNote] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const dirty = useDirty([url, title, category, note, imageUrl, priceMin, priceMax, quantity, hidden]);

  const min = priceMin === '' ? null : parsePrice(String(priceMin));
  const max = priceMax === '' ? null : parsePrice(String(priceMax));
  const qty = Number(quantity);
  const problem = !title.trim()
    ? hx('Give the gift a name.', 'Gift ka naam likhein.')
    : url.trim() && !isWebAddress(url)
      ? hx('The link needs to start with http:// or https://.', 'Link http:// ya https:// se shuru hona chahiye.')
      : imageUrl.trim() && !isWebAddress(imageUrl)
        ? hx(
            'The picture address needs to start with http:// or https://.',
            'Photo ka link http:// ya https:// se shuru hona chahiye.',
          )
        : min != null && max != null && max < min
          ? hx('The highest price is lower than the lowest.', 'Sabse zyaada daam kam se kam daam se chhota hai.')
          : !Number.isInteger(qty) || qty < 1 || qty > 20
            ? hx('How many: pick a number from 1 to 20.', '1 se 20 tak ginti chunein.')
            : null;

  async function fillFromLink() {
    setFillNote(null);
    if (!isWebAddress(url)) {
      setFillNote(hx('Paste a product link first (it should start with https://).', 'Pehle https:// waala product link daalein.'));
      return;
    }
    setFilling(true);
    const { data, error: err } = await supabase.functions.invoke('wishlist-fetch', { body: { url: url.trim() } });
    setFilling(false);
    const found = data as Found | null;
    if (err || !found?.ok) {
      setFillNote(
        found?.reason ?? hx('Could not read that link. Fill the details in by hand.', 'Link nahi khula. Jaankari khud bharein.'),
      );
      return;
    }
    const got: string[] = [];
    if (found.title && !title.trim()) {
      setTitle(found.title);
      got.push('name');
    }
    if (found.image && !imageUrl.trim()) {
      setImageUrl(found.image);
      got.push('picture');
    }
    if (found.price_min != null && min == null && max == null) {
      setPriceMin(found.price_min);
      setPriceMax(found.price_max ?? found.price_min);
      got.push('price');
    }
    setFillNote(
      got.length === 0
        ? found.empty
          ? hx('The shop did not share any details. Fill them in by hand.', 'Dukaan se jaankari nahi mili. Khud bharein.')
          : hx('Nothing new to fill: the name, picture and price are already there.', 'Naam, photo aur daam pehle hi bhare hain.')
        : `Filled in the ${got.join(', ')}${found.partial ? hx('. The shop did not share everything, so please check the rest.', '. Dukaan se poori jaankari nahi mili. Baaki check karein.') : hx('. Please check them.', '. Ek baar check karein.')}`,
    );
  }

  async function upload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const blob = await shrinkPicture(file);
      const path = `${crypto.randomUUID()}.jpg`;
      const up = await supabase.storage.from('wishlist').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
      if (up.error) throw new Error(up.error.message);
      setImageUrl(supabase.storage.from('wishlist').getPublicUrl(path).data.publicUrl);
    } catch (e) {
      setError(`Could not upload that picture: ${e instanceof Error ? e.message : hx('try another one', 'doosra dekhein')}`);
    }
    setUploading(false);
    if (picker.current) picker.current.value = '';
  }

  async function save(): Promise<boolean> {
    if (problem) {
      setError(problem);
      return false;
    }
    setSaving(true);
    setError(null);
    const payload = {
      title: title.trim(),
      note: note.trim() || null,
      category,
      url: url.trim() || null,
      image_url: imageUrl.trim() || null,
      price_min: min ?? max,
      price_max: max ?? min,
      quantity: qty,
      hidden,
    };
    const res = item
      ? await supabase.from('wishlist_items').update(payload).eq('id', item.id)
      : await supabase.from('wishlist_items').insert(payload);
    setSaving(false);
    if (res.error) {
      setError(res.error.message);
      return false;
    }
    onSaved();
    onClose();
    return true;
  }

  const store = storeOf(url.trim());

  return (
    <FormModal
      opened={opened}
      onClose={onClose}
      title={item ? hx('Edit gift', 'Gift badlein') : hx('Add a gift', 'Gift jodein')}
      onSubmit={save}
      canSubmit={!problem}
      submitting={saving || uploading}
      dirty={dirty}
      successMessage={item ? hx('Gift saved', 'Gift save hua') : hx('Gift added to the list', 'Gift list mein jod diya')}
      error={error}
    >
      <TextInput
        label={hx('Link to the product', 'Product ka link')}
        description={hx(
          'Amazon, Flipkart or any shop. Optional if you only have a picture.',
          'Amazon, Flipkart ya kisi dukaan ka link. Sirf photo ho toh zaroori nahi.',
        )}
        placeholder="https://www.amazon.in/..."
        value={url}
        onChange={(e) => setUrl(e.currentTarget.value)}
        inputMode="url"
      />
      <Group gap="sm">
        <Button variant="light" onClick={() => void fillFromLink()} loading={filling} disabled={!url.trim()}>
          {hx('Fill from link', 'Link se bharein')}
        </Button>
        {store && (
          <Text size="sm" c="dimmed">
            {hx('Store:', 'Dukaan')} {store}
          </Text>
        )}
      </Group>
      {fillNote && (
        <Alert color="gray" variant="light">
          {fillNote}
        </Alert>
      )}
      <TextInput
        label="Gift"
        placeholder={hx('e.g. Non-stick cookware set', 'Jaise non-stick bartan ka set')}
        value={title}
        onChange={(e) => setTitle(e.currentTarget.value)}
        data-autofocus
        maxLength={160}
        required
      />
      <Group grow align="flex-start">
        <NumberInput
          label={hx('Lowest price (₹)', 'Kam se kam daam (₹)')}
          placeholder="1,200"
          value={priceMin}
          onChange={setPriceMin}
          min={0}
          thousandSeparator=","
          hideControls
        />
        <NumberInput
          label={hx('Highest price (₹)', 'Zyaada se zyaada daam (₹)')}
          placeholder="1,800"
          value={priceMax}
          onChange={setPriceMax}
          min={0}
          thousandSeparator=","
          hideControls
        />
      </Group>
      <Group grow align="flex-start">
        <Select
          label={hx('Room or kind', 'Kamra ya kism')}
          data={CATEGORIES.map((value) => ({ value, label: sharedCopy(hx, value) }))}
          value={category}
          onChange={(v) => setCategory(v ?? 'Other')}
          allowDeselect={false}
        />
        <NumberInput
          label={hx('How many we need', 'Kitne chahiye?')}
          description={hx('Friends can take this many', 'Dost itne chun sakte hain')}
          value={quantity}
          onChange={setQuantity}
          min={1}
          max={20}
          allowDecimal={false}
        />
      </Group>
      <Textarea
        label={hx('Note for friends', 'Doston ke liye baat')}
        description={hx('Colour, size or anything that helps. Optional.', 'Rang, size ya aur kuch. Zaroori nahi.')}
        value={note}
        onChange={(e) => setNote(e.currentTarget.value)}
        autosize
        minRows={2}
        maxLength={500}
      />
      <Stack gap={6}>
        <TextInput
          label={hx('Picture', 'Photo')}
          description={hx('A web address, or upload a photo below.', 'Link daalein ya neeche photo upload karein.')}
          placeholder="https://…"
          value={imageUrl}
          onChange={(e) => setImageUrl(e.currentTarget.value)}
          inputMode="url"
        />
        <Group gap="sm">
          <Button variant="default" size="xs" onClick={() => picker.current?.click()} loading={uploading}>
            {hx('Upload a picture', 'Photo upload karein')}
          </Button>
          {imageUrl && (
            <Button variant="subtle" size="xs" color="gray" onClick={() => setImageUrl('')}>
              {hx('Remove picture', 'Photo hataayein')}
            </Button>
          )}
          <input
            ref={picker}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={(e) => void upload(e.currentTarget.files?.[0])}
          />
        </Group>
        {imageUrl && isWebAddress(imageUrl) && (
          <Image src={imageUrl} alt="" h={140} w="auto" fit="contain" radius="sm" style={{ alignSelf: 'flex-start' }} />
        )}
      </Stack>
      <Switch
        label={hx('Hide from friends for now', 'Abhi doston ko na dikhaayein')}
        description={hx('A draft: you can see it here, friends cannot.', 'Draft sirf aap dekh sakte hain.')}
        checked={hidden}
        onChange={(e) => setHidden(e.currentTarget.checked)}
      />
    </FormModal>
  );
}
