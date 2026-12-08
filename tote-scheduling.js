import crypto from 'node:crypto';
import { addDays, capacity, day, quote, validateDates } from './tote-rental-model.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const clean = (value, length) => String(value ?? '').trim().slice(0, length);
const times = ['08:00', '10:00', '12:00', '14:00', '16:00'];

export function rentalTime(value = '10:00') {
  if (!times.includes(value)) throw fail('Choose a rental start time.');
  return value;
}

export function checkDeliveryZips(settings, zip, pickupZip) {
  const allowed = settings.delivery_zips || [];
  if (allowed.length && (!allowed.includes(zip) || !allowed.includes(pickupZip))) {
    throw fail('Both ZIP codes must be in our delivery area. Choose customer pickup or contact our team.');
  }
}

export function deliveryAddresses(settings, input) {
  if (!input.delivery) return { deliveryAddress: '', pickupAddress: '' };
  if (!settings.delivery_area.trim()) throw fail('Delivery service is not configured. Please contact our team.');
  const address = clean(input.deliveryAddress, 480);
  const pickup = clean(input.pickupAddress, 480);
  const zip = clean(input.deliveryZip, 12);
  const pickupZip = clean(input.pickupZip, 12) || (pickup ? '' : zip);
  if (!address) throw fail('Enter a delivery address.');
  checkDeliveryZips(settings, zip, pickupZip);
  const withZip = (street, postal) => postal && !street.endsWith(postal) ? street + ', ' + postal : street;
  return { deliveryAddress: withZip(address, zip), pickupAddress: withZip(pickup || address, pickupZip) };
}

export function checkHandoffs(settings, bookings, { start, end, delivery, id, previousStart, previousEnd }) {
  const closed = settings.blackout_dates || [];
  if ((start !== previousStart && closed.includes(start)) || (end !== previousEnd && closed.includes(end))) {
    throw fail('The start or return date is unavailable. Choose a different rental period.', 409);
  }
  if (!delivery) return;
  const checks = [
    [start, previousStart, 'start_date', settings.daily_delivery_limit, 'delivery'],
    [end, previousEnd, 'end_date', settings.daily_pickup_limit, 'pickup']
  ];
  for (const [date, previous, field, limit, label] of checks) {
    if (date === previous || !limit) continue;
    if (bookings.filter(booking => booking.id !== id && booking.delivery &&
      ['confirmed', 'out'].includes(booking.status) && day(booking[field]) === date).length >= limit) {
      throw fail('The ' + label + ' limit has been reached for ' + date + '.', 409);
    }
  }
}

function checked(run) {
  try { return run(); } catch (error) { throw fail(error.message); }
}

function requireStock(settings, bookings, start, end, today, equipment, id) {
  const stock = capacity(settings, bookings, start, addDays(end, 1), today, id);
  if (stock.totes < equipment.totes || stock.dollies < equipment.dollies) {
    throw fail('There is not enough clean equipment available for those dates.', 409);
  }
}

function list(value, pattern, label) {
  const items = [...new Set(String(value || '').trim().split(/[\s,]+/).filter(Boolean))];
  if (items.length > 366 || items.some(item => !pattern(item))) throw fail('Check the ' + label + ' list.');
  return items.sort();
}

export function registerToteScheduling(app, { transaction, active, admin, sameOrigin, wrap, today, syncOrder }) {
  app.patch('/api/totes/scheduling', sameOrigin, admin, wrap(async (req, res) => {
    const input = req.body || {};
    const zips = list(input.deliveryZips, zip => /^\d{5}$/.test(zip), 'delivery ZIP code');
    const dates = list(input.blackoutDates, date => {
      const parsed = new Date(date + 'T12:00:00Z');
      return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(+parsed) && day(parsed) === date;
    }, 'blackout date');
    const limits = [Number(input.dailyDeliveryLimit), Number(input.dailyPickupLimit)];
    if (limits.some(limit => !Number.isInteger(limit) || limit < 0 || limit > 500)) {
      throw fail('Enter daily limits from 0 to 500. Zero means no limit.');
    }
    await transaction(client => client.query(
      'UPDATE tote_rental_settings SET delivery_zips=$1,blackout_dates=$2,daily_delivery_limit=$3,daily_pickup_limit=$4,updated_at=now() WHERE id=1',
      [zips, dates, ...limits]
    ));
    res.json({ saved: true });
  }));

  app.post('/api/totes/admin/bookings', sameOrigin, admin, wrap(async (req, res) => {
    const input = req.body || {};
    const start = clean(input.startDate, 10);
    const requestId = clean(input.requestId, 36);
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(requestId)) {
      throw fail('Reopen the booking form and try again.');
    }
    const startTime = rentalTime(input.startTime);
    const equipment = { totes: Number(input.totes), dollies: Number(input.dollies), weeks: Number(input.weeks), delivery: input.delivery === true };
    const price = checked(() => quote(equipment));
    const currentDate = today();
    const end = checked(() => validateDates(start, equipment.weeks, currentDate));
    const name = clean(input.name, 120), email = clean(input.email, 254), phone = clean(input.phone, 50);
    if (!name || !/^\S+@\S+\.\S+$/.test(email) || phone.length < 7) throw fail('Enter the customer’s name, email, and phone.');
    const booking = await transaction(async (client, settings) => {
      const { rows: [existing] } = await client.query('SELECT * FROM tote_rentals WHERE id=$1', [requestId]);
      if (existing) return existing;
      const addresses = deliveryAddresses(settings, { ...input, delivery: equipment.delivery });
      const bookings = await active(client);
      checkHandoffs(settings, bookings, { start, end, delivery: equipment.delivery });
      requireStock(settings, bookings, start, end, currentDate, equipment);
      const { rows: [record] } = await client.query(
        `INSERT INTO tote_rentals
         (reference,name,email,phone,delivery_address,pickup_address,delivery,start_date,end_date,totes,dollies,weeks,total_cents,status,payment_status,staff_notes,rental_start_at,id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'confirmed',$14,$15,($8::date+$16::time) AT TIME ZONE 'America/Denver',$17) RETURNING *`,
        ['TR-' + crypto.randomBytes(5).toString('hex').toUpperCase(), name, email, phone,
          addresses.deliveryAddress, addresses.pickupAddress, equipment.delivery, start, end,
          equipment.totes, equipment.dollies, equipment.weeks, price.totalCents,
          input.paid === true ? 'paid' : 'unpaid', clean(input.staffNotes, 4000), startTime, requestId]
      );
      await syncOrder(client, record);
      return record;
    });
    res.status(201).json({ booking });
  }));

  app.patch('/api/totes/bookings/:id/dates', sameOrigin, admin, wrap(async (req, res) => {
    const input = req.body || {};
    const weeks = Number(input.weeks);
    const startTime = rentalTime(input.startTime);
    const currentDate = today();
    const booking = await transaction(async (client, settings) => {
      const { rows: [record] } = await client.query(
        'SELECT * FROM tote_rentals WHERE id::text=$1 FOR UPDATE', [req.params.id]
      );
      if (!record || !['confirmed', 'out'].includes(record.status)) throw fail('Only confirmed or active rentals can be changed.');
      if (record.booking_deposit_plan && !record.deposit_paid) throw fail('Wait for checkout to finish or cancel the unpaid booking.');
      const start = record.status === 'out' ? day(record.start_date) : clean(input.startDate, 10);
      const price = checked(() => quote({ ...record, weeks }));
      const end = record.status === 'out' ? addDays(start, weeks * 7) : checked(() => validateDates(start, weeks, currentDate));
      if (record.status === 'out' && (weeks <= record.weeks || day(record.end_date) < currentDate)) {
        throw fail('Only extensions made before the rental is overdue are available for equipment already out.');
      }
      if (weeks !== record.weeks && !record.pay_upfront && (record.stripe_session_id || record.payment_status !== 'unpaid' || record.booking_deposit_plan)) {
        throw fail('For this payment arrangement, handle changes to rental length with the original payment before creating a revised booking.');
      }
      const centsPerWeek = Math.round((record.total_cents - (record.delivery ? price.deliveryCents : 0)) / record.weeks);
      const addedCents = centsPerWeek * (weeks - record.weeks);
      if (record.pay_upfront && addedCents < 0) throw fail('For a shorter prepaid rental, cancel and rebook under the accepted refund terms.');
      const bookings = await active(client);
      checkHandoffs(settings, bookings, {
        start, end, delivery: record.delivery, id: record.id,
        previousStart: day(record.start_date), previousEnd: day(record.end_date)
      });
      requireStock(settings, bookings, start < currentDate ? currentDate : start, end, currentDate, record, record.id);
      const version = new Date(record.updated_at).toISOString();
      if (Number(input.expectedChangeCents) !== addedCents || input.expectedVersion !== version) {
        return { preview: true, version, changeCents: addedCents, totalCents: record.total_cents + addedCents };
      }
      const { rows: [updated] } = await client.query(
        `UPDATE tote_rentals SET start_date=$2,end_date=$3,weeks=$4,total_cents=total_cents+$5,
         rental_start_at=CASE WHEN status='out' THEN rental_start_at ELSE ($2::date+$6::time) AT TIME ZONE 'America/Denver' END,
         updated_at=now() WHERE id=$1 RETURNING *`,
        [record.id, start, end, weeks, addedCents, startTime]
      );
      await syncOrder(client, updated);
      return updated;
    });
    res.json(booking.preview ? booking : { booking });
  }));
}
