import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ParsedCategory } from './menu-import.parser';

export type ImportPreview = {
  rawText: string;
  categories: ParsedCategory[];
};

const PROMPT = `You are reading a restaurant menu photo. Extract every menu item that has a price.
Return ONLY JSON in this exact shape:
{"categories":[{"name":"Starters","items":[{"name":"Paneer Tikka","price":180,"isVeg":true}]}]}
Rules:
- price is a number in rupees with no currency symbol. Skip items that have no price.
- If an item has half and full prices, use the first price.
- isVeg is true only for vegetarian dishes. Set false for chicken, mutton, lamb, fish, egg, prawn, beef, pork or any other non-veg dish.
- Use the category headings printed on the menu. If there are none, use "Menu".
- Keep item names as printed, at most 80 characters.`;

type GeminiResponse = {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
};

type RawCategories = {
  categories?: {
    name?: unknown;
    items?: { name?: unknown; price?: unknown; isVeg?: unknown }[];
  }[];
};

@Injectable()
export class MenuImportService {
  private readonly logger = new Logger(MenuImportService.name);

  constructor(private readonly config: ConfigService) {}

  /**
   * Sends the menu photo to Google Gemini (free tier) and returns a preview.
   * Nothing is saved here. The owner reviews the preview first.
   */
  async extractPreview(image: Buffer, mimeType: string): Promise<ImportPreview> {
    const apiKey = this.config.get<string>('GEMINI_API_KEY');
    if (!apiKey) {
      throw new ServiceUnavailableException(
        'Menu import is not set up yet. Add GEMINI_API_KEY to the backend .env file.',
      );
    }
    const model = this.config.get<string>('GEMINI_MODEL') ?? 'gemini-flash-latest';

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: PROMPT },
                { inline_data: { mime_type: mimeType, data: image.toString('base64') } },
              ],
            },
          ],
          generationConfig: { responseMimeType: 'application/json', temperature: 0 },
        }),
      },
    );

    if (res.status === 429) {
      throw new ServiceUnavailableException(
        'Too many menu scans right now. Please try again in a minute.',
      );
    }
    if (!res.ok) {
      this.logger.error(`Gemini error ${res.status}: ${await res.text()}`);
      throw new BadGatewayException('The menu reader is unavailable right now. Please try again later.');
    }

    const data = (await res.json()) as GeminiResponse;
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    const categories = this.toCategories(text);
    this.logger.log(`Menu scan found ${categories.length} categories`);
    return { rawText: text, categories };
  }

  private toCategories(text: string): ParsedCategory[] {
    let parsed: RawCategories;
    try {
      parsed = JSON.parse(text) as RawCategories;
    } catch {
      this.logger.warn('Gemini did not return valid JSON');
      return [];
    }

    const result: ParsedCategory[] = [];
    for (const cat of parsed.categories ?? []) {
      const name =
        typeof cat.name === 'string' && cat.name.trim() ? cat.name.trim().slice(0, 60) : 'Menu';

      const items = (cat.items ?? []).flatMap((i) => {
        const itemName = typeof i.name === 'string' ? i.name.trim().slice(0, 80) : '';
        const price = Number(i.price);
        if (!itemName || !Number.isFinite(price) || price < 1 || price > 100000) return [];
        return [
          {
            name: itemName,
            pricePaise: Math.round(price * 100),
            // Only mark veg when the model says so. Unsure items default to non-veg.
            isVeg: i.isVeg === true,
          },
        ];
      });

      if (items.length > 0) result.push({ name, items });
    }
    return result;
  }
}
