import {addDays} from '../tote-rental-model.js';
import {sendToteConfirmation} from '../tote-confirmation.js';
import test from 'node:test';import assert from 'node:assert/strict';import express from 'express';import crypto from 'crypto';import fs from 'node:fs/promises';import {PGlite} from '@electric-sql/pglite';import {registerToteRentalRoutes} from '../tote-rentals.js';
test('online booking: stock holds, $35 credit, $8 damage bill, cancellation refunds and expired holds',async()=>{
const pg=new PGlite();await pg.exec(`CREATE TABLE businesses(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),slug text UNIQUE,legal_name text,display_name text,business_type text,status text,updated_at timestamptz DEFAULT now());CREATE TABLE sites(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),business_id uuid,slug text UNIQUE,name text,domain text,dashboard_url text,platform text,status text);CREATE TABLE orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),business_id uuid,site_id uuid,external_order_id text,friendly_order_number text,status text,total numeric,fulfillment_provider text,fulfillment_status text,metadata jsonb,updated_at timestamptz DEFAULT now(),UNIQUE(business_id,external_order_id));`);for(const f of ['012_tote_rentals.sql','014_tote_payments.sql','015_tote_booking_deposits.sql','016_tote_cancellations.sql','017_tote_upfront_payment.sql','018_wild_roots_operations.sql','015_tote_booking_deposits.sql'])await pg.exec(await fs.readFile(new URL('../database/'+f,import.meta.url),'utf8'));
const sessions=new Map(),refunds=new Map(),refundAmounts=[];let n=0,refundCalls=0;const stripe={checkout:{sessions:{create:async params=>{const id='cs_test_'+(++n),s={id,url:'https://checkout.stripe.com/'+id,status:'open',payment_status:'unpaid',amount_total:params.line_items.reduce((v,x)=>v+x.price_data.unit_amount*x.quantity,0),currency:'usd',metadata:params.metadata,payment_intent:'pi_'+n};sessions.set(id,s);return s;},retrieve:async id=>sessions.get(id),expire:async id=>{sessions.get(id).status='expired';}}},refunds:{create:async p=>{refundCalls++;refundAmounts.push(p.amount);const r={id:'re_'+refundCalls,status:'succeeded',metadata:p.metadata};refunds.set(r.id,r);return r;},retrieve:async id=>refunds.get(id)}};
const adapter={query:(s,a)=>pg.query(s,a),connect:async()=>({query:(s,a)=>pg.query(s,a),release(){}})};process.env.ADMIN_SESSION_SECRET='booking-test';process.env.STRIPE_WEBHOOK_SECRET='booking-webhook';const app=express();app.use(express.json());const event=registerToteRentalRoutes(app,{database:adapter,paymentClient:stripe});const server=app.listen(0),base=`http://127.0.0.1:${server.address().port}`,payload=`${Date.now()+60000}.nonce`,cookie='wild_sage_admin='+payload+'.'+crypto.createHmac('sha256','booking-test').update(payload).digest('hex');const req=async(u,m='GET',b,auth=false)=>{const r=await fetch(base+u,{method:m,headers:{'Content-Type':'application/json',...(auth?{Cookie:cookie}:{})},...(b?{body:JSON.stringify(b)}:{})});return {status:r.status,data:await r.json()};};
try{const today=(await req('/api/totes/admin','GET',null,true)).data.today;await req('/api/totes/settings','PATCH',{brand:'Wild Roots QA',totalTotes:40,totalDollies:2,damagedTotes:0,damagedDollies:0,deliveryArea:'QA'},true);const body={name:'QA',email:'qa@example.test',phone:'8015550100',startDate:today,totes:20,dollies:1,weeks:1,delivery:true,deliveryAddress:'QA only',acceptTerms:true,paymentPlan:'full-upfront-v1'};
assert.equal((await req('/api/totes/reserve','POST',{...body,paymentPlan:undefined})).status,409);const a=await req('/api/totes/reserve','POST',body);assert.equal(a.status,201);const token=a.data.manageUrl.split('=')[1],first=sessions.get('cs_test_1');assert.equal(first.amount_total,13500);assert.equal(a.data.amountCents,13500);assert.equal((await req(`/api/totes/public-availability?startDate=${today}&weeks=1`)).data.totes,20);assert.equal((await req('/api/totes/reserve','POST',{...body,totes:30})).status,409);let b=(await pg.query('SELECT * FROM tote_rentals WHERE manage_token=$1',[token])).rows[0];assert.equal((await req('/api/totes/bookings/'+b.id,'PATCH',{status:'out'},true)).status,400);
first.payment_status='paid';first.status='complete';await event({type:'checkout.session.completed',data:{object:first}});await event({type:'checkout.session.completed',data:{object:first}});let view=(await req('/api/totes/manage/'+token)).data;assert.equal(view.paidCents,13500);assert.equal(view.balanceCents,0);assert.equal(view.payUpfront,true);
await req('/api/totes/bookings/'+b.id,'PATCH',{status:'out'},true);assert.equal(Number((await pg.query('SELECT total FROM orders WHERE external_order_id=$1',[b.id])).rows[0].total),135);await req('/api/totes/bookings/'+b.id,'PATCH',{status:'cleaning',returnedTotes:20,returnedDollies:1,damagedTotes:1,damagedDollies:0},true);view=(await req('/api/totes/manage/'+token)).data;assert.equal(view.damageCents,800);assert.equal(view.balanceCents,800);assert.equal((await req('/api/totes/bookings/'+b.id+'/final-balance','POST',{taxAmount:0,amountsReviewed:true},true)).status,200);const final=sessions.get('cs_test_2');assert.equal(final.amount_total,800);final.status='complete';final.payment_status='paid';await event({type:'checkout.session.completed',data:{object:final}});view=(await req('/api/totes/manage/'+token)).data;assert.equal(view.balanceCents,0);assert.equal(view.paidCents,14300);await req('/api/totes/bookings/'+b.id,'PATCH',{status:'completed'},true);assert.equal(Number((await pg.query('SELECT total FROM orders WHERE external_order_id=$1',[b.id])).rows[0].total),143);
const second=await req('/api/totes/reserve','POST',body);const t2=second.data.manageUrl.split('=')[1],s2=sessions.get('cs_test_3');await pg.query("UPDATE tote_rentals SET cancellation_policy='refundable-deposit-v1' WHERE manage_token=$1",[t2]);s2.payment_status='paid';s2.status='complete';await event({type:'checkout.session.completed',data:{object:s2}});assert.equal((await req('/api/totes/manage/'+t2+'/cancel','POST',{confirm:true,expectedRefundCents:13500,expectedFeeCents:0})).status,200);assert.equal((await req('/api/totes/manage/'+t2+'/cancel','POST',{confirm:true,expectedRefundCents:13500,expectedFeeCents:0})).status,200);assert.equal(refundCalls,1);view=(await req('/api/totes/manage/'+t2)).data;assert.equal(view.refundedCents,13500);assert.equal(view.balanceCents,0);assert.equal((await req(`/api/totes/public-availability?startDate=${today}&weeks=1`)).data.totes,39);
const third=await req('/api/totes/reserve','POST',body);const t3=third.data.manageUrl.split('=')[1];await pg.query("UPDATE tote_rentals SET hold_until=now()-interval '1 minute' WHERE manage_token=$1",[t3]);assert.equal((await req(`/api/totes/public-availability?startDate=${today}&weeks=1`)).data.totes,39);assert.equal((await req('/api/totes/manage/'+t3)).data.status,'cancelled');assert.equal((await req('/api/totes/manage/bad')).status,404);
const fourth=await req('/api/totes/reserve','POST',body);assert.equal(fourth.status,201);const t4=fourth.data.manageUrl.split('=')[1],s4=sessions.get('cs_test_5');s4.payment_status='paid';s4.status='complete';await event({type:'checkout.session.completed',data:{object:s4}});await pg.query("UPDATE tote_rentals SET rental_start_at=now()+interval '12 hours' WHERE manage_token=$1",[t4]);let preview=(await req('/api/totes/manage/'+t4+'/cancellation-preview')).data;assert.equal(preview.feeCents,3500);assert.equal(preview.refundCents,10000);assert.equal((await req('/api/totes/manage/'+t4+'/cancel','POST',{confirm:true,expectedRefundCents:13500,expectedFeeCents:0})).status,409);assert.equal((await req('/api/totes/manage/'+t4+'/cancel','POST',{confirm:true,expectedRefundCents:10000,expectedFeeCents:3500,reason:'Changed moving date'})).status,200);assert.equal((await req('/api/totes/manage/'+t4+'/cancel','POST',{confirm:true,expectedRefundCents:10000,expectedFeeCents:3500})).status,200);assert.equal(refundCalls,2);assert.equal(refundAmounts[1],10000);const b4=(await pg.query('SELECT * FROM tote_rentals WHERE manage_token=$1',[t4])).rows[0];assert.equal(b4.cancellation_fee_cents,3500);assert.equal(b4.cancellation_reason,'Changed moving date');assert.equal(Number((await pg.query('SELECT total FROM orders WHERE external_order_id=$1',[b4.id])).rows[0].total),35);assert.equal((await req(`/api/totes/public-availability?startDate=${today}&weeks=1`)).data.totes,39);
const fifth=await req('/api/totes/reserve','POST',body);assert.equal(fifth.status,201);const t5=fifth.data.manageUrl.split('=')[1],s5=sessions.get('cs_test_6');s5.payment_status='paid';s5.status='complete';await event({type:'checkout.session.completed',data:{object:s5}});await pg.query("UPDATE tote_rentals SET rental_start_at=now()+interval '12 hours' WHERE manage_token=$1",[t5]);const b5=(await pg.query('SELECT * FROM tote_rentals WHERE manage_token=$1',[t5])).rows[0];assert.equal((await req('/api/totes/bookings/'+b5.id+'/cancel-deposit-booking','POST',{confirm:true,businessCancellation:true,reason:'Equipment unavailable'},true)).status,200);view=(await req('/api/totes/manage/'+t5)).data;assert.equal(view.refundedCents,13500);assert.equal(view.cancellationFeeCents,0);assert.equal(refundCalls,3);assert.equal(refundAmounts[2],13500);

// A pre-migration $35 deposit booking still credits only $35 and bills the remaining rental.
const old=await req('/api/totes/reserve','POST',{...body,email:'legacy@example.test'});const oldToken=old.data.manageUrl.split('=')[1],oldSession=sessions.get('cs_test_7');await pg.query("UPDATE tote_rentals SET pay_upfront=false,deposit_cents=3500,cancellation_policy='refundable-deposit-v1' WHERE manage_token=$1",[oldToken]);await pg.query('UPDATE tote_booking_payments SET amount_cents=3500 WHERE session_id=$1',[oldSession.id]);oldSession.amount_total=3500;oldSession.payment_status='paid';oldSession.status='complete';await event({type:'checkout.session.completed',data:{object:oldSession}});view=(await req('/api/totes/manage/'+oldToken)).data;assert.equal(view.payUpfront,false);assert.equal(view.paidCents,3500);assert.equal(view.balanceCents,10000);assert.equal((await req('/api/totes/manage/'+oldToken+'/cancel','POST',{confirm:true,expectedRefundCents:3500,expectedFeeCents:0})).status,200);assert.equal(refundAmounts[3],3500);

// Scheduling controls, staff-created bookings, and confirmation delivery use isolated data.
const future = addDays(today, 150);
const settings = {deliveryZips:'84401, 84404',blackoutDates:addDays(future, 7),dailyDeliveryLimit:1,dailyPickupLimit:1};
assert.equal((await req('/api/totes/scheduling','PATCH',settings,false)).status,401);
assert.equal((await req('/api/totes/scheduling','PATCH',settings,true)).status,200);
assert.equal((await req('/api/totes/config')).data.delivery_zip_required,true);
const futureDelivery = {...body,email:'scheduling@example.test',startDate:future,deliveryZip:'84401'};
assert.equal((await req('/api/totes/reserve','POST',futureDelivery)).status,409);
assert.equal((await req('/api/totes/reserve','POST',{...futureDelivery,startDate:addDays(future,14),deliveryZip:'90210'})).status,400);
assert.equal((await req('/api/totes/reserve','POST',{...futureDelivery,startDate:addDays(future,14),pickupAddress:'Different location',pickupZip:'90210'})).status,400);
assert.equal((await req('/api/totes/scheduling','PATCH',{...settings,blackoutDates:''},true)).status,200);
const manualInput = {...futureDelivery,requestId:crypto.randomUUID(),staffNotes:'Phone booking'};
assert.equal((await req('/api/totes/admin/bookings','POST',manualInput,false)).status,401);
const manual = await req('/api/totes/admin/bookings','POST',manualInput,true);
assert.equal(manual.status,201);
assert.equal(manual.data.booking.total_cents,13500);
assert.equal((await req('/api/totes/admin/bookings','POST',manualInput,true)).data.booking.id,manual.data.booking.id);
assert.equal((await req('/api/totes/reserve','POST',futureDelivery)).status,409);
assert.equal((await req('/api/totes/reserve','POST',{...futureDelivery,totes:40,delivery:false})).status,409);
assert.equal((await req('/api/totes/reserve','POST',{...futureDelivery,startDate:addDays(future,-7),weeks:2})).status,409);
const datesUrl = '/api/totes/bookings/'+manual.data.booking.id+'/dates';
const move = {startDate:addDays(future,14),startTime:'12:00',weeks:2};
assert.equal((await req(datesUrl,'PATCH',move,false)).status,401);
const review = await req(datesUrl,'PATCH',move,true);
assert.equal(review.status,200);
assert.equal(review.data.changeCents,8500);
assert.equal((await req(datesUrl,'PATCH',{...move,expectedChangeCents:8500,expectedVersion:'stale'},true)).data.preview,true);
const moved = await req(datesUrl,'PATCH',{...move,expectedChangeCents:8500,expectedVersion:review.data.version},true);
assert.equal(moved.status,200);
assert.equal(moved.data.booking.total_cents,22000);
assert.equal(String(moved.data.booking.start_date).slice(0,10),move.startDate);

const online = await req('/api/totes/reserve','POST',{...futureDelivery,email:'confirm@example.test'});
assert.equal(online.status,201);
const onlineSession = sessions.get(online.data.url.split('/').at(-1));
const emails = [];
const emailOptions = {env:{RESEND_API_KEY:'test-key',ORDER_FROM_EMAIL:'Wild Sage <verified@example.test>'},
  fetchImpl:async (_url,options)=>{
    emails.push({message:JSON.parse(options.body),key:options.headers['Idempotency-Key']});
    return new Response(JSON.stringify({id:'mock-email'}));
  }};
const query = (sql,args)=>pg.query(sql,args);
await sendToteConfirmation({...onlineSession,livemode:true},query,emailOptions);
assert.equal(emails.length,0);
onlineSession.payment_status='paid';
await event({type:'checkout.session.completed',data:{object:onlineSession}});
await sendToteConfirmation({...onlineSession,livemode:true},query,emailOptions);
await sendToteConfirmation({...onlineSession,livemode:true},query,emailOptions);
assert.equal(emails.length,1);
assert.equal(emails[0].message.from,'Wild Roots Tote Rentals <verified@example.test>');
assert.equal(emails[0].message.to[0],'confirm@example.test');
assert.ok(emails[0].message.text.includes('$135.00'));
assert.ok(emails[0].message.text.includes(online.data.manageUrl));
assert.ok(emails[0].key.startsWith('wild-roots-confirmation-'));
const onlineId = onlineSession.metadata.booking_id;
const onlineDates = '/api/totes/bookings/'+onlineId+'/dates';
assert.equal((await req(onlineDates,'PATCH',{startDate:future,startTime:'10:00',weeks:2},true)).status,409);
const extension = {startDate:addDays(future,-1),startTime:'10:00',weeks:2};
const extensionReview = await req(onlineDates,'PATCH',extension,true);
assert.equal(extensionReview.data.changeCents,8500);
const extended = await req(onlineDates,'PATCH',{...extension,expectedChangeCents:8500,expectedVersion:extensionReview.data.version},true);
assert.equal(extended.status,200);
const updatedView = await req(online.data.manageUrl.replace('/totes/manage.html?token=','/api/totes/manage/'));
assert.equal(updatedView.data.paidCents,13500);
assert.equal(updatedView.data.balanceCents,8500);
assert.equal(updatedView.data.endDate,addDays(future,13));


}finally{server.close();await pg.close();}
});
