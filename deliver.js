// Sends invites when an email or text service is set up. Returns false when it isn't,
// and the app then opens the moderator's own mail or messages app instead.
export async function deliver(invite, { inviter, group, link }, env, fetcher = fetch) {
  const words = `${inviter} invited you to join ${group} on bookd. Join here: ${link}`;
  try {
    if (invite.kind === 'email' && env.RESEND_API_KEY && env.MAIL_FROM) {
      const r = await fetcher('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(8000),
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: env.MAIL_FROM, to: [invite.to], subject: `Join ${group}`.replace(/[\r\n]+/g, ' '), text: words }),
      });
      return r.ok;
    }
    if (invite.kind === 'text' && env.TWILIO_SID && env.TWILIO_TOKEN && env.TWILIO_FROM) {
      const r = await fetcher(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_SID}/Messages.json`, {
        method: 'POST', signal: AbortSignal.timeout(8000),
        headers: { Authorization: `Basic ${Buffer.from(`${env.TWILIO_SID}:${env.TWILIO_TOKEN}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ From: env.TWILIO_FROM, To: invite.to, Body: words }).toString(),
      });
      return r.ok;
    }
  } catch (e) { console.error('Invite not sent:', e.message); }
  return false;
}
