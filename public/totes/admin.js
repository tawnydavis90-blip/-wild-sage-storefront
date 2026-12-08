const $=s=>document.querySelector(s),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),money=c=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100),date=v=>String(v).slice(0,10);let state,selected;
async function api(url,options={}){const r=await fetch(url,{...options,headers:{'Content-Type':'application/json',...(options.headers||{})}});const d=await r.json();if(!r.ok){const e=new Error(d.error||'Unable to complete request.');e.status=r.status;throw e;}return d;}
async function load(){try{state=await api('/api/totes/admin');$('#login').classList.add('hidden');$('#workspace').classList.remove('hidden');$('#businessName').textContent=state.settings.brand;$('#globalMessage').textContent='';render();}catch(e){if(e.status===401){$('#workspace').classList.add('hidden');$('#login').classList.remove('hidden');}else $('#globalMessage').textContent=e.message;}}
function render(){const b=state.bookings,metrics=[['Ready today',`${state.ready.totes} totes`,`${state.ready.dollies} dollies`],['Requests',b.filter(x=>x.status==='requested').length,'Awaiting review'],['Out on rental',b.filter(x=>x.status==='out').reduce((n,x)=>n+x.totes,0),'Totes with customers'],['Needs cleaning',state.ready.cleaningTotes,`${state.ready.cleaningDollies} dollies`]];$('#metrics').innerHTML=metrics.map(([label,val,sub])=>`<div class="metric"><div class="help">${label}</div><strong>${esc(val)}</strong><span class="help">${esc(sub)}</span></div>`).join('');const form=$('#settingsForm');for(const [field,key]of Object.entries({brand:'brand',totalTotes:'total_totes',totalDollies:'total_dollies',damagedTotes:'damaged_totes',damagedDollies:'damaged_dollies',deliveryArea:'delivery_area'}))form.elements[field].value=state.settings[key];form.elements.depositAmount.value=(state.settings.deposit_cents||0)/100;form.elements.depositTerms.value=state.settings.deposit_terms||'';for(const name of ['depositAmount','depositTerms'])form.elements[name].closest('label').classList.toggle('hidden',!b.some(x=>!x.booking_deposit_plan&&x.stripe_session_id));$('#inventorySummary').textContent=`Owned: ${state.settings.total_totes} totes / ${state.settings.total_dollies} dollies. Damaged: ${state.settings.damaged_totes} totes / ${state.settings.damaged_dollies} dollies. Available today after reservations: ${state.ready.totes} totes / ${state.ready.dollies} dollies.`;$('#paymentConnection').textContent=state.paymentsConnected?'Stripe payment key and signed webhook are configured. Create a payment link inside a confirmed booking.':'Online payments are unavailable until the Stripe key and signed webhook are configured.';renderScheduling();renderBookings();const confirmed=b.filter(x=>x.status==='confirmed').sort((a,b)=>date(a.start_date).localeCompare(date(b.start_date))),out=b.filter(x=>x.status==='out').sort((a,b)=>date(a.end_date).localeCompare(date(b.end_date)));$('#deliveryList').innerHTML=confirmed.map(x=>card(x,x.start_date,x.delivery?'Deliver':'Customer pickup',x.delivery_address)).join('')||'<p class="help">No confirmed handoffs.</p>';$('#pickupList').innerHTML=out.map(x=>card(x,x.end_date,x.delivery?'Collect':'Customer return',x.pickup_address)).join('')||'<p class="help">No active returns.</p>';$('#cleaningList').innerHTML=b.filter(x=>x.status==='cleaning').map(x=>card(x,x.updated_at,'Clean & inspect',`${x.returned_totes-x.damaged_totes} totes · ${x.returned_dollies-x.damaged_dollies} dollies`)).join('')||'<p class="help">No equipment awaiting cleaning.</p>';}
function card(b,when,label,address){return `<article class="schedule-card"><div class="row"><strong>${esc(label)} · ${esc(date(when))}</strong><button data-booking="${b.id}" class="secondary">Open</button></div><p>${esc(b.name)} · ${esc(b.reference)}</p><p class="help">${b.totes} totes · ${b.dollies} dollies</p><p>${esc(address||'Confirm handoff location with customer')}</p><a href="tel:${esc(b.phone)}">${esc(b.phone)}</a>${b.status==='out'&&date(b.end_date)<state.today?'<p class="overdue">Overdue — equipment remains unavailable</p>':''}</article>`;}
function renderBookings(){const f=$('#filter').value,rows=state.bookings.filter(b=>f==='all'||f==='active'&&!['completed','cancelled','declined'].includes(b.status)||f==='history'&&['completed','cancelled','declined'].includes(b.status)||b.status===f);$('#bookingRows').innerHTML=rows.map(b=>`<tr><td><strong>${esc(b.reference)}</strong><div class="help">${date(b.created_at)}</div></td><td>${esc(b.name)}<div class="help">${esc(b.email)}</div></td><td>${date(b.start_date)}<br>${date(b.end_date)}${b.status==='out'&&date(b.end_date)<state.today?'<div class="overdue">Overdue</div>':''}</td><td>${b.totes} totes<br>${b.dollies} dollies</td><td>${money(b.total_cents)}</td><td>${esc(b.payment_status)}</td><td><span class="status ${esc(b.status)}">${esc(b.status)}</span></td><td><button data-booking="${b.id}" class="secondary">Open</button></td></tr>`).join('')||'<tr><td colspan="8">No bookings in this view.</td></tr>';}
function openBooking(id){selected=state.bookings.find(b=>b.id===id);if(!selected)return;const b=selected;$('#changeDates').classList.toggle('hidden',!['confirmed','out'].includes(b.status)||(b.booking_deposit_plan&&!b.deposit_paid));$('#detailTitle').textContent=b.reference;$('#detailBody').innerHTML=[['Customer',`${b.name} · ${b.email} · ${b.phone}`],['Rental',`${b.rental_start_at?new Date(b.rental_start_at).toLocaleString('en-US',{timeZone:'America/Denver'})+' Mountain Time · ':''}${date(b.start_date)} through ${date(b.end_date)} · ${b.weeks} week(s)`],['Equipment',`${b.totes} totes · ${b.dollies} dollies · ${money(b.total_cents)} estimate`],['Handoff',b.delivery?'Delivery and pickup':'Customer pickup and return'],['Delivery address',b.delivery_address||'Arrange with customer'],['Pickup address',b.pickup_address||'Arrange with customer'],['Customer notes',b.customer_notes||'None']].map(([label,value])=>`<div class="detail"><b>${label}</b>${esc(value)}</div>`).join('');const allowed={requested:['confirmed','declined','cancelled'],confirmed:['out','cancelled'],out:['cleaning'],cleaning:['completed'],completed:[],cancelled:[],declined:[]},labels={requested:'Requested',confirmed:'Confirm & reserve',out:'Delivered / collected by customer',cleaning:'Returned — awaiting cleaning',completed:'Cleaned & complete',declined:'Declined',cancelled:'Cancelled'},form=$('#detailForm');form.elements.status.innerHTML=[b.status,...allowed[b.status]].map(s=>`<option value="${s}">${labels[s]}</option>`).join('');form.elements.paymentStatus.value=b.payment_status;form.elements.paymentStatus.disabled=Boolean(b.stripe_session_id)||b.booking_deposit_plan;form.elements.staffNotes.value=b.staff_notes;form.elements.returnedTotes.value=b.totes;form.elements.returnedDollies.value=b.dollies;form.elements.damagedTotes.value=0;form.elements.damagedDollies.value=0;$('#returnFields').classList.add('hidden');$('#detailMessage').textContent='';$('#paymentSummary').textContent=`Rental: ${money(b.total_cents)} · Tax: ${money(b.tax_cents||0)} · Security deposit: ${money(b.deposit_cents||0)} · Payment: ${b.payment_status}${b.deposit_refund_id?' · Deposit refund: '+b.deposit_refund_status:''}`;$('#paymentTax').value=(b.tax_cents||0)/100;$('#paymentReviewed').checked=false;$('#businessCancellation').checked=false;$('#staffCancelReason').value=b.cancellation_reason||'';$('#paymentMessage').textContent='';$('#paymentLink').replaceChildren();if(b.checkout_url&&b.payment_status==='unpaid')showPaymentLink(b.checkout_url);$('#createPayment').disabled=!state.paymentsConnected||b.payment_status!=='unpaid'||!['confirmed','out'].includes(b.status);$('#refreshPayment').disabled=!state.paymentsConnected||!b.stripe_session_id;$('#voidPayment').disabled=!state.paymentsConnected||!b.stripe_session_id||b.payment_status!=='unpaid';$('#refundDeposit').disabled=!state.paymentsConnected||b.status!=='completed'||b.payment_status!=='paid'||!b.stripe_payment_intent||!b.deposit_cents||Boolean(b.deposit_refund_id)||Boolean(b.refunded_cents);if(b.booking_deposit_plan){$('#paymentSummary').textContent=`${b.pay_upfront?'Full rental upfront':'$35 credited booking deposit'} · Rental ${money(b.total_cents)} · Damage (${b.damaged_totes} × $8) ${money(b.damage_fee_cents)} · Tax ${money(b.tax_cents)} · Paid ${money(b.collected_cents)} · Balance ${money(b.status==='cancelled'?0:Math.max(0,b.total_cents+b.damage_fee_cents+b.tax_cents-b.collected_cents+b.refunded_cents))}`;$('#createPayment').textContent=b.pay_upfront?'Collect damage / remaining charges':'Create final balance link';$('#createPayment').disabled=!state.paymentsConnected||!['cleaning','completed'].includes(b.status);$('#refundDeposit').textContent='Preview & cancel booking';$('#paymentSummary').textContent+=b.cancelled_at?` · Cancelled ${b.cancelled_at} · Fee ${money(b.cancellation_fee_cents)} · Reason ${b.cancellation_reason||'None'}`:'';$('#refundDeposit').disabled=!['confirmed','cancelled'].includes(b.status)||Boolean(b.cancelled_at);$('#voidPayment').disabled=true;$('#refreshPayment').disabled=false;}else{$('#createPayment').textContent='Create / view payment link';$('#refundDeposit').textContent='Refund security deposit';}$('#detailDialog').showModal();}
$('#detailForm').elements.status.onchange=()=>$('#returnFields').classList.toggle('hidden',!($('#detailForm').elements.status.value==='cleaning'&&selected.status==='out'));
document.addEventListener('click',e=>{const b=e.target.closest('[data-booking]');if(b)openBooking(b.dataset.booking);});$('#filter').onchange=renderBookings;$('#closeDetail').onclick=()=>$('#detailDialog').close();$('#refresh').onclick=load;$('#lock').onclick=async()=>{await api('/api/admin/logout',{method:'POST'});location.reload();};document.querySelectorAll('[data-tab]').forEach(btn=>btn.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active',x===btn));document.querySelectorAll('.tab-panel').forEach(x=>x.classList.toggle('hidden',x.id!==btn.dataset.tab));});
$('#loginForm').onsubmit=async e=>{e.preventDefault();$('#loginMessage').textContent='';try{await api('/api/admin/login',{method:'POST',body:JSON.stringify({password:e.target.elements.password.value})});e.target.reset();await load();}catch(err){$('#loginMessage').textContent=err.message;}};
$('#settingsForm').onsubmit=async e=>{e.preventDefault();const msg=$('#settingsMessage');msg.textContent='Saving…';try{const b=Object.fromEntries(new FormData(e.target));for(const k of ['totalTotes','totalDollies','damagedTotes','damagedDollies'])b[k]=Number(b[k]);await api('/api/totes/settings',{method:'PATCH',body:JSON.stringify(b)});await load();msg.className='message success';msg.textContent='Settings saved.';}catch(err){msg.className='message error';msg.textContent=err.message;}};
$('#detailForm').onsubmit=async e=>{e.preventDefault();const btn=$('#saveBooking'),msg=$('#detailMessage');btn.disabled=true;msg.textContent='Saving…';try{const b=Object.fromEntries(new FormData(e.target));if(b.status==='cleaning'&&selected.status==='out'){for(const k of ['returnedTotes','returnedDollies','damagedTotes','damagedDollies'])b[k]=Number(b[k]);}else for(const k of ['returnedTotes','returnedDollies','damagedTotes','damagedDollies'])delete b[k];await api(`/api/totes/bookings/${selected.id}`,{method:'PATCH',body:JSON.stringify(b)});$('#detailDialog').close();await load();}catch(err){msg.className='message error';msg.textContent=err.message;}finally{btn.disabled=false;}};
load();

function showPaymentLink(url){const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener';a.textContent=url;$('#paymentLink').replaceChildren(a);$('#paymentLink').style.overflowWrap='anywhere';}
$('#availabilityForm').onsubmit=async e=>{e.preventDefault();const m=$('#availabilityMessage');m.textContent='Checking…';try{const p=new URLSearchParams(new FormData(e.target));const a=await api('/api/totes/availability?'+p);m.textContent=`${a.startDate} through ${a.endDate}: ${a.totes} totes and ${a.dollies} dollies available, including the cleaning turnaround. Stock is reserved when a booking is confirmed.`;}catch(err){m.textContent=err.message;}};
async function paymentAction(button,action,body){button.disabled=true;const msg=$('#paymentMessage');msg.textContent='Processing…';try{const result=await api(`/api/totes/bookings/${selected.id}/${action}`,{method:'POST',body:JSON.stringify(body)});const id=selected.id;await load();$('#detailDialog').close();openBooking(id);if(result.url){showPaymentLink(result.url);msg.textContent='Payment link ready. Share it with the customer.';}else msg.textContent=result.cancelled?'Booking cancelled. Refund status is available in the private booking page.':result.refund?`Deposit refund ${result.refund.status}. Stripe will update its status automatically.`:result.refreshed?'Stripe payment refreshed.':'Unpaid checkout voided.';}catch(err){msg.textContent=err.message;button.disabled=false;}}
$('#createPayment').onclick=()=>paymentAction($('#createPayment'),selected.booking_deposit_plan?'final-balance':'checkout',{taxAmount:$('#paymentTax').value,amountsReviewed:$('#paymentReviewed').checked});
$('#voidPayment').onclick=()=>paymentAction($('#voidPayment'),'void-checkout',{});
$('#refundDeposit').onclick=async()=>{if(!selected.booking_deposit_plan){if(confirm(`Refund the ${money(selected.deposit_cents)} security deposit?`))paymentAction($('#refundDeposit'),'refund-deposit',{confirm:true});return;}try{const p=await api('/api/totes/manage/'+selected.manage_token+'/cancellation-preview'),business=$('#businessCancellation').checked;const refund=business?p.refundCents+p.feeCents:p.refundCents,fee=business?0:p.feeCents;if(!p.allowed)throw new Error(p.reason);if(confirm(`${business?'Business cancellation: full refund.':p.reason}\nRefund ${money(refund)} · fee ${money(fee)}\nCancel booking?`))paymentAction($('#refundDeposit'),'cancel-deposit-booking',{confirm:true,businessCancellation:business,expectedRefundCents:refund,expectedFeeCents:fee,reason:$('#staffCancelReason').value});}catch(e){$('#paymentMessage').textContent=e.message;}};
$('#refreshPayment').onclick=async()=>{if(!selected.booking_deposit_plan)return paymentAction($('#refreshPayment'),'refresh-payment',{});try{await api('/api/totes/manage/'+selected.manage_token);const id=selected.id;await load();$('#detailDialog').close();openBooking(id);}catch(e){$('#paymentMessage').textContent=e.message;}};

function renderScheduling() {
  const form = $('#schedulingForm');
  form.elements.deliveryZips.value = (state.settings.delivery_zips || []).join(', ');
  form.elements.blackoutDates.value = (state.settings.blackout_dates || []).join('\n');
  form.elements.dailyDeliveryLimit.value = state.settings.daily_delivery_limit || 0;
  form.elements.dailyPickupLimit.value = state.settings.daily_pickup_limit || 0;
  $('#confirmationEmailStatus').textContent = state.confirmationEmailConfigured
    ? 'Paid online bookings are set to send a confirmation email.'
    : 'Automatic confirmations need a configured transactional email sender.';
}

$('#schedulingForm').onsubmit = async event => {
  event.preventDefault();
  const message = $('#schedulingMessage');
  try {
    await api('/api/totes/scheduling', { method: 'PATCH', body: JSON.stringify(Object.fromEntries(new FormData(event.target))) });
    await load();
    message.textContent = 'Scheduling settings saved.';
  } catch (error) { message.textContent = error.message; }
};

document.querySelectorAll('[data-close-ops]').forEach(button => {
  button.onclick = () => document.getElementById(button.dataset.closeOps).close();
});

const manualForm = $('#manualBookingForm');
let manualRequestId;
function updateManualForm() {
  const f = manualForm.elements, delivery = f.delivery.checked;
  $('#manualAddresses').classList.toggle('hidden', !delivery);
  const checkZips = delivery && Boolean(state.settings.delivery_zips?.length);
  f.deliveryAddress.required = delivery;
  f.deliveryZip.required = checkZips;
  f.pickupZip.required = checkZips && Boolean(f.pickupAddress.value.trim());
  $('#manualEstimate').textContent = 'Rental estimate: ' +
    money(Number(f.weeks.value) * (375 * Number(f.totes.value) + 1000 * Number(f.dollies.value)) + (delivery ? 5000 : 0));
}
$('#newManualBooking').onclick = () => {
  manualForm.reset();
  manualRequestId = crypto.randomUUID();
  manualForm.elements.startDate.min = state.today;
  $('#manualBookingMessage').textContent = '';
  updateManualForm();
  $('#manualBookingDialog').showModal();
};
manualForm.oninput = updateManualForm;
manualForm.onsubmit = async event => {
  event.preventDefault();
  const body = Object.fromEntries(new FormData(manualForm)), button = event.submitter;
  body.requestId = manualRequestId;
  body.delivery = manualForm.elements.delivery.checked;
  body.paid = manualForm.elements.paid.checked;
  button.disabled = true;
  try {
    const result = await api('/api/totes/admin/bookings', { method: 'POST', body: JSON.stringify(body) });
    $('#manualBookingDialog').close();
    await load();
    openBooking(result.booking.id);
  } catch (error) { $('#manualBookingMessage').textContent = error.message; }
  finally { button.disabled = false; }
};

const changeDatesForm = $('#changeDatesForm');
let changedBookingId;
$('#changeDates').onclick = () => {
  changedBookingId = selected.id;
  const f = changeDatesForm.elements, out = selected.status === 'out';
  f.startDate.min = out ? '' : state.today;
  f.startDate.value = date(selected.start_date);
  f.startDate.disabled = out;
  f.startTime.disabled = out;
  f.startTime.value = selected.rental_start_at ? new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Denver', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).format(new Date(selected.rental_start_at)) : '10:00';
  if (!f.startTime.value) f.startTime.value = '10:00';
  f.weeks.min = out ? selected.weeks + 1 : 1;
  f.weeks.value = out ? selected.weeks + 1 : selected.weeks;
  $('#changeDatesMessage').textContent = '';
  $('#detailDialog').close();
  $('#changeDatesDialog').showModal();
};
changeDatesForm.onsubmit = async event => {
  event.preventDefault();
  const body = Object.fromEntries(new FormData(changeDatesForm)), button = event.submitter;
  const save = () => api('/api/totes/bookings/' + changedBookingId + '/dates', { method: 'PATCH', body: JSON.stringify(body) });
  button.disabled = true;
  try {
    const preview = await save();
    const delta = preview.changeCents === 0 ? 'Price stays the same.' :
      'Rental price changes by ' + money(preview.changeCents) + '.';
    if (!confirm(delta + ' New rental total: ' + money(preview.totalCents) + '. Save the change?')) return;
    body.expectedChangeCents = preview.changeCents;
    body.expectedVersion = preview.version;
    const result = await save();
    if (result.preview) throw new Error('This booking changed during review. Review the dates and cost again.');
    $('#changeDatesDialog').close();
    await load();
    openBooking(result.booking.id);
  } catch (error) { $('#changeDatesMessage').textContent = error.message; }
  finally { button.disabled = false; }
};
