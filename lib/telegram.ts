export interface TelegramLead {
  name: string;
  phone: string;
  country?: string | null;
  comment?: string | null;
  source?: string | null;
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Надсилає повідомлення про новий лід у Telegram-групу.
 * Не кидає виняток — повертає { ok, error? }.
 */
export async function pushLeadToTelegram(lead: TelegramLead): Promise<{
  ok: boolean;
  error?: string;
}> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    return { ok: false, error: 'TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID is not set' };
  }

  const lines = [
    '🔔 <b>Нова заявка з сайту</b>',
    `👤 <b>Ім'я:</b> ${escapeHtml(lead.name)}`,
    `📞 <b>Телефон:</b> ${escapeHtml(lead.phone)}`,
  ];
  if (lead.country) lines.push(`🌍 <b>Країна:</b> ${escapeHtml(lead.country)}`);
  if (lead.comment) lines.push(`💬 <b>Коментар:</b> ${escapeHtml(lead.comment)}`);
  if (lead.source) lines.push(`📍 <b>Джерело:</b> ${escapeHtml(lead.source)}`);

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: lines.join('\n'),
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      console.error('Telegram error', res.status, text);
      return { ok: false, error: `Telegram ${res.status}: ${text.slice(0, 200)}` };
    }
    return { ok: true };
  } catch (err) {
    console.error('Telegram network error', err);
    return { ok: false, error: String(err) };
  }
}
