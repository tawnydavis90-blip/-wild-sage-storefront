import { emailConfig, sendResendEmail } from './transactional-email.js';
import { day } from './tote-rental-model.js';

export function toteConfirmationConfigured(env = process.env) {
  const config = emailConfig(env);
  return Boolean(config.apiKey && (env.WILD_ROOTS_FROM_EMAIL?.trim() || config.from));
}

export async function sendToteConfirmation(session, query, { env = process.env, fetchImpl = fetch } = {}) {
  if (session.livemode !== true || session.payment_status !== 'paid' ||
      session.metadata?.kind !== 'deposit' || !toteConfirmationConfigured(env)) return;

  const { rows: [booking] } = await query(
    `SELECT b.* FROM tote_rentals b
     JOIN tote_booking_payments p ON p.booking_id=b.id
     WHERE p.session_id=$1 AND p.paid=true AND p.refunded_cents=0 AND b.pay_upfront=true
       AND b.status IN ('confirmed','out') AND b.confirmation_email_sent_at IS NULL`, [session.id]
  );
  if (!booking) return;
  const time = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'full', timeStyle: 'short', timeZone: 'America/Denver'
  }).format(new Date(booking.rental_start_at));
  const returnDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'full', timeZone: 'UTC' })
    .format(new Date(day(booking.end_date) + 'T12:00:00Z'));
  const paid = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
    .format(session.amount_total / 100);
  const privateLink = 'https://sageandemberholdings.com/totes/manage.html?token=' + booking.manage_token;
  const configuredSender = emailConfig(env).from;
  const mailbox = configuredSender.match(/<([^>]+)>/)?.[1] || configuredSender;
  const res = await sendResendEmail({
    from: env.WILD_ROOTS_FROM_EMAIL?.trim() || 'Wild Roots Tote Rentals <' + mailbox + '>',
    reply_to: 'tawny@sageandemberholdings.com',
    to: [booking.email],
    subject: 'Wild Roots booking ' + booking.reference + ' confirmed',
    text: [
      'Hi ' + booking.name + ',', 'Your Wild Roots Tote Rentals booking is confirmed.',
      'Booking number: ' + booking.reference, 'Rental payment received: ' + paid,
      'Equipment: ' + booking.totes + ' totes and ' + booking.dollies + ' dollies.',
      'Starts: ' + time + ' Mountain Time.', 'Returns: ' + returnDate + '.',
      booking.delivery ? 'Delivery: ' + booking.delivery_address + '\nPickup: ' + booking.pickup_address +
        '\nWe’ll confirm handoff arrangements with you.' : 'Customer pickup and return. We’ll confirm the handoff arrangements with you.',
      'Cancel at least 24 hours before the booked start for a full refund. Inside 24 hours, we retain up to $35. After equipment goes out, unused time is not automatically refundable. Damaged totes cost $8 each. Any applicable tax is confirmed separately.',
      'View payment or cancel using your private booking link:\n' + privateLink
    ].join('\n\n')
  }, { env, fetchImpl: (url, options) => fetchImpl(url, { ...options, signal: AbortSignal.timeout(6000) }),
    idempotencyKey: 'wild-roots-confirmation-' + booking.id });
  if (!res.id) throw new Error('Wild Roots confirmation email did not receive a delivery ID.');
  await query('UPDATE tote_rentals SET confirmation_email_sent_at=now() WHERE id=$1', [booking.id]);
}
