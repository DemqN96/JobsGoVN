/**
 * Приводить телефон до міжнародного формату +380XXXXXXXXX.
 * Українські номери без коду доповнюються до +380; іноземні (з "+" або "00")
 * зберігаються як є. Повертає null, якщо номер неповний/некоректний.
 */
export function normalizePhone(raw: string): string | null {
  const trimmed = String(raw).trim();
  let digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;

  const hasPlus = trimmed.startsWith('+');

  if (!hasPlus && digits.startsWith('00')) {
    digits = digits.slice(2); // 0048... → 48...
  } else if (!hasPlus) {
    // Український номер, введений без міжнародного коду
    if (digits.length === 12 && digits.startsWith('380')) {
      // 380XXXXXXXXX — ок
    } else if (digits.length === 11 && digits.startsWith('80')) {
      digits = '3' + digits; // 80XXXXXXXXX
    } else if (digits.length === 10 && digits.startsWith('0')) {
      digits = '38' + digits; // 0XXXXXXXXX
    } else if (digits.length === 9) {
      digits = '380' + digits; // XXXXXXXXX
    }
    // інакше — вважаємо, що це іноземний номер, введений без "+"
  }

  // Міжнародний номер: 8–15 цифр (E.164)
  if (digits.length < 8 || digits.length > 15) return null;
  // Український номер має рівно 12 цифр
  if (digits.startsWith('380') && digits.length !== 12) return null;

  return `+${digits}`;
}
