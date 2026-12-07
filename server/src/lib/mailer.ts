/**
 * Transactional email through Resend's HTTP API (no SDK dependency).
 *
 * Configure RESEND_API_KEY and MAIL_FROM to enable sending. Without them the
 * caller still succeeds, and the reason is logged instead of leaking whether an
 * address exists.
 */

interface MailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export function mailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
}

export async function sendMail({ to, subject, html, text }: MailInput): Promise<boolean> {
  if (!mailConfigured()) {
    console.warn('[mail] RESEND_API_KEY / MAIL_FROM are not set — email not sent.');
    return false;
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.MAIL_FROM,
        to: [to],
        subject,
        html,
        ...(text ? { text } : {}),
      }),
    });

    if (!response.ok) {
      console.error('[mail] Resend rejected the message:', response.status, await response.text());
      return false;
    }

    return true;
  } catch (error) {
    console.error('[mail] Unable to reach Resend:', error);
    return false;
  }
}
