import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

test('the shared storefront bag records additions only after saving them', () => {
  const events = [];
  let persisted = null;
  let fail = false;
  class Node {
    append() {}
    replaceChildren() {}
    setAttribute() {}
    addEventListener() {}
  }
  const window = {
    addEventListener() {},
    dispatchEvent: event => events.push(event),
    wildSageCartThumbnail: { forProduct: () => '' }
  };
  vm.runInNewContext(readFileSync('public/cart-repair.js', 'utf8'), {
    window,
    document: {
      querySelector: () => new Node(),
      createElement: () => new Node(),
      addEventListener() {}
    },
    localStorage: {
      getItem: () => persisted,
      setItem: (_, value) => {
        if (fail) throw Error('Storage full');
        persisted = value;
      }
    },
    CustomEvent: class {
      constructor(type, { detail }) { this.type = type; this.detail = detail; }
    }
  });
  const shirt = { id: 'shirt', title: 'Shirt' };
  const variant = { id: 1, title: 'M', price: 25 };
  assert.equal(events.length, 0);
  window.addToCart(shirt, variant);
  assert.equal(events.length, 1);
  assert.equal(events[0].detail.productId, 'shirt');
  assert.equal(JSON.parse(persisted)[0].quantity, 1);
  fail = true;
  assert.throws(() => window.addToCart(shirt, variant), /Storage full/);
  assert.equal(events.length, 1);
  assert.equal(JSON.parse(persisted)[0].quantity, 1);
});
test('analytics ignores quick-add and checkout clicks until confirmed events arrive',()=>{
  const winEvents={},docEvents={},sent=[];
  const storage={getItem:()=>null,setItem:()=>{}};
  const context={window:{localStorage:storage,sessionStorage:storage,addEventListener:(t,f)=>winEvents[t]=f},document:{addEventListener:(t,f)=>docEvents[t]=f},navigator:{sendBeacon:(_url,blob)=>{sent.push(blob);return true;}},location:{pathname:'/'},Blob};
  vm.runInNewContext(readFileSync('public/analytics-client.js','utf8'),context);
  docEvents.click({target:{closest:selector=>selector==='.quick-add'||selector==='#checkoutBtn'?{}:null}});
  assert.equal(sent.length,1);
  winEvents['wildsage:cart-added']({detail:{productId:'shirt'}});
  winEvents['wildsage:checkout-ready']();
  return Promise.all(sent.map(b=>b.text())).then(rows=>{
    const events=rows.map(JSON.parse);
    assert.deepEqual(events.map(x=>x.type),['page_view','add_to_bag','checkout_start']);
    assert.equal(events[1].productId,'shirt');
    assert.equal(events[1].trackingVersion,2);
  });
});
