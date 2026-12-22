import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { publicStoreUrl, printifyShippingWebhookUrl } from '../public-store-url.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

test('public storefront defaults to the branded domain', () => {
  assert.equal(publicStoreUrl({}), 'https://wildsageapparel.com');
  assert.equal(publicStoreUrl({ PUBLIC_STORE_URL: '   ' }), 'https://wildsageapparel.com');
});
test('explicit environment override supports staging and normalizes slashes', () => {
  assert.equal(publicStoreUrl({ PUBLIC_STORE_URL: ' https://staging.example.com/// ' }), 'https://staging.example.com');
});
test('existing configured and fallback Printify webhook destinations are unchanged', () => {
  assert.equal(printifyShippingWebhookUrl({ PUBLIC_STORE_URL: 'https://wildsageapparel.com/' }), 'https://wildsageapparel.com/api/webhooks/printify');
  assert.equal(printifyShippingWebhookUrl({}), 'https://wild-sage-storefront.onrender.com/api/webhooks/printify');
});
test('public links and admin links remain distinct in repeatable migration', () => {
  const sql = read('database/004_site_links.sql');
  assert.match(sql, /SET domain='https:\/\/wildsageapparel\.com',\s*dashboard_url='https:\/\/wild-sage-storefront\.onrender\.com\/admin'\s*WHERE slug='wild-sage-storefront';/);
  assert.match(sql, /SET domain='https:\/\/sageandemberholdings\.com',\s*dashboard_url='https:\/\/wild-sage-storefront\.onrender\.com\/holding'\s*WHERE slug='sage-ember-hq';/);
});
test('all three checkout handlers select the public URL rather than a request hostname', () => {
  for (const path of ['server.js', 'shipping-checkout.js', 'test-checkout.js']) {
    const source = read(path);
    assert.ok(source.includes('const origin=publicStoreUrl()'), path);
    assert.ok(!source.includes("process.env.PUBLIC_STORE_URL||\x60\x24{req.protocol}://\x24{req.get('host')}\x60"), path);
    assert.ok(source.includes('success_url:'), path);
    assert.ok(source.includes('cancel_url:'), path);
  }
});
test('SEO, email and automatic shipment hooks use their intended URL helpers', () => {
  assert.ok(read('seo-pages.js').includes('function base(){return publicStoreUrl();}'));
  assert.ok(read('server.js').includes('const base=publicStoreUrl;'));
  assert.ok(read('server.js').includes('url=printifyShippingWebhookUrl()'));
  assert.equal(read('transactional-email.js').split('publicStoreUrl(env)').length - 1, 2);
});

test('PostgreSQL migration applies twice without changing unrelated site or dashboard data', async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE TABLE sites (
      slug text PRIMARY KEY, domain text, dashboard_url text, name text, platform text, status text
    );
    INSERT INTO sites (slug, domain, dashboard_url, name, platform, status) VALUES
      ('wild-sage-storefront', 'https://wild-sage-storefront.onrender.com', 'https://wild-sage-storefront.onrender.com/admin', 'Wild Sage', 'render', 'active'),
      ('sage-ember-hq', 'https://wild-sage-storefront.onrender.com/holding', 'https://wild-sage-storefront.onrender.com/holding', 'Sage & Ember', 'render', 'active'),
      ('unrelated-site', 'https://example.com', 'https://example.com/admin', 'Other', 'external', 'active');`);
    const sql = read('database/004_site_links.sql');
    await db.exec(sql);
    const query = 'SELECT * FROM sites ORDER BY slug';
    const first = (await db.query(query)).rows;
    await db.exec(sql);
    assert.deepEqual((await db.query(query)).rows, first);
    const wild = first.find(row => row.slug === 'wild-sage-storefront');
    const hq = first.find(row => row.slug === 'sage-ember-hq');
    const other = first.find(row => row.slug === 'unrelated-site');
    assert.equal(wild.domain, 'https://wildsageapparel.com');
    assert.equal(wild.dashboard_url, 'https://wild-sage-storefront.onrender.com/admin');
    assert.equal(hq.domain, 'https://sageandemberholdings.com');
    assert.equal(hq.dashboard_url, 'https://wild-sage-storefront.onrender.com/holding');
    assert.deepEqual(other, {slug:'unrelated-site', domain:'https://example.com', dashboard_url:'https://example.com/admin', name:'Other',platform:'external',status:'active'});
  } finally { await db.close(); }
});
