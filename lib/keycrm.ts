const KEYCRM_BASE = 'https://openapi.keycrm.app/v1';

export interface KeyCrmLead {
  name: string;
  phone: string;
  country?: string | null;
  comment?: string | null;
  source?: string | null;
  utm?: Partial<Record<UtmKey, string>>;
}

export const UTM_KEYS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
] as const;
export type UtmKey = (typeof UTM_KEYS)[number];

const last9 = (v: unknown) => String(v ?? '').replace(/\D/g, '').slice(-9);

/**
 * Шукає покупця в KeyCRM за телефоном (перевіряє кілька форматів запису:
 * +380…, 380…, 0…), щоб не створювати дубль. Повертає id або null.
 * Помилки пошуку не критичні — тоді просто створюється новий контакт.
 */
async function findBuyerId(phone: string, apiKey: string): Promise<number | null> {
  const digits = phone.replace(/\D/g, '');
  const variants = [phone, digits];
  if (digits.startsWith('380')) variants.push('0' + digits.slice(3));

  for (const v of variants) {
    try {
      const res = await fetch(
        `${KEYCRM_BASE}/buyer?filter[buyer_phone]=${encodeURIComponent(v)}&limit=5`,
        { headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' } }
      );
      if (!res.ok) continue;
      const data = await res.json();
      // Страхуємось від надто «м'якого» фільтра: порівнюємо останні 9 цифр.
      const match = (data?.data ?? []).find((b: { phone?: unknown }) => {
        const phones = Array.isArray(b.phone) ? b.phone : [b.phone];
        return phones.some((p) => last9(p) === last9(phone));
      });
      if (match?.id) return Number(match.id);
    } catch (err) {
      console.warn('KeyCRM buyer lookup failed', err);
    }
  }
  return null;
}

/**
 * Створює картку у KeyCRM (POST /pipelines/cards).
 * Не кидає виняток — повертає { ok, id?, error? }, щоб збій CRM
 * не блокував збереження ліда в локальній БД.
 */
export async function pushLeadToKeyCrm(lead: KeyCrmLead): Promise<{
  ok: boolean;
  id?: number;
  error?: string;
}> {
  const apiKey = process.env.KEYCRM_API_KEY;
  if (!apiKey) {
    return { ok: false, error: 'KEYCRM_API_KEY is not set' };
  }

  const pipelineId = Number(process.env.KEYCRM_PIPELINE_ID || 1);
  const statusId = Number(process.env.KEYCRM_STATUS_ID || 1);
  const sourceId = Number(process.env.KEYCRM_SOURCE_ID || 20);

  const title = `Заявка з сайту ${lead.phone}`;

  const payload: Record<string, unknown> = {
    title,
    pipeline_id: pipelineId,
    status_id: statusId,
    source_id: sourceId,
  };

  // Дубль: якщо покупець із цим номером уже є — прив'язуємо картку до нього
  const buyerId = await findBuyerId(lead.phone, apiKey);
  if (buyerId) {
    payload.contact = { client_id: buyerId };
  } else {
    payload.contact = { full_name: lead.name, phone: lead.phone };
  }

  // Замітка: країна й коментар з форми одним текстом (країна першим рядком)
  const noteLines: string[] = [];
  if (lead.country) noteLines.push(lead.country);
  if (lead.comment) noteLines.push(lead.comment);
  if (noteLines.length) {
    payload.note = noteLines.join('\n');
  }

  // UTM-мітки у відповідні поля картки
  for (const key of UTM_KEYS) {
    const v = lead.utm?.[key];
    if (v) payload[key] = v;
  }

  try {
    const res = await fetch(`${KEYCRM_BASE}/pipelines/cards`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const text = await res.text();
      console.error('KeyCRM error', res.status, text);
      return { ok: false, error: `KeyCRM ${res.status}: ${text.slice(0, 200)}` };
    }

    const data = await res.json();
    return { ok: true, id: data?.id };
  } catch (err) {
    console.error('KeyCRM network error', err);
    return { ok: false, error: String(err) };
  }
}
