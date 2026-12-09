export type ParsedItem = {
  name: string;
  pricePaise: number | null;
  isVeg: boolean;
};

export type ParsedCategory = {
  name: string;
  items: ParsedItem[];
};

// Lines like "Paneer Tikka ........ 180", "Dal Makhani - Rs 220", "Chai 40/-"
const PRICE_AT_END =
  /^(.*?)[\s.\-–:|]*(?:₹|rs\.?|inr)?\s*(\d{2,5})(?:\.\d{1,2})?\s*(?:\/-)?$/i;

const NON_VEG =
  /\b(chicken|mutton|lamb|fish|prawns?|eggs?|beef|pork|bacon|keema|seekh|non[- ]?veg)\b/i;

/**
 * Turns raw OCR text into categories and priced items.
 * Lines that end in a price become items. ALL-CAPS lines (or lines ending
 * in ":") become category headings. Everything else is ignored.
 */
export function parseMenuText(text: string): ParsedCategory[] {
  const categories: ParsedCategory[] = [];
  let current: ParsedCategory = { name: 'Menu', items: [] };

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  for (const line of lines) {
    const match = line.match(PRICE_AT_END);

    if (match && /[a-z]/i.test(match[1]) && match[1].replace(/[^a-z]/gi, '').length >= 2) {
      const price = Number(match[2]);
      const name = match[1].replace(/[.\-–:|]+$/, '').trim();

      if (price >= 1 && price <= 100000 && name.length >= 2) {
        current.items.push({
          name: name.slice(0, 80),
          pricePaise: price * 100,
          isVeg: !NON_VEG.test(name),
        });
        continue;
      }
    }

    const looksLikeHeading =
      !/\d/.test(line) &&
      line.length <= 40 &&
      (line === line.toUpperCase() && /[A-Z]/.test(line) || line.endsWith(':'));

    if (looksLikeHeading) {
      if (current.items.length > 0) categories.push(current);
      current = { name: toTitle(line.replace(/:$/, '')), items: [] };
    }
  }

  if (current.items.length > 0) categories.push(current);
  return categories;
}

function toTitle(s: string): string {
  return s
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .slice(0, 60);
}
