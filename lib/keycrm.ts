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
    contact: {
      full_name: lead.name,
      phone: lead.phone,
    },
  };

  // Замітка: усі додаткові поля форми
  const noteLines: string[] = [];
  if (lead.country) noteLines.push(`Країна: ${lead.country}`);
  if (lead.comment) noteLines.push(`Коментар: ${lead.comment}`);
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
