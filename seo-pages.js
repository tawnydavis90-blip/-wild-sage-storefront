import { publicStoreUrl } from './public-store-url.js';
import pg from 'pg';
import { registerParentDashboardRoutes } from './parent-dashboard-api.js';
import { isStorefrontProductVisible } from './storefront-product-visibility.js';
import { availableCollectionIds } from './collection-availability.js';
import { storefrontProductTitle } from './storefront-product-names.js';
const {Pool}=pg;const API='https://api.printify.com/v1';let pool=null,shopId=null;
function db(){if(!process.env.DATABASE_URL)return null;if(!pool)pool=new Pool({connectionString:process.env.DATABASE_URL,ssl:process.env.NODE_ENV==='production'?{rejectUnauthorized:false}:undefined});return pool;}
function base(){return publicStoreUrl();}
function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));}
function slug(s=''){return String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,90)||'item';}
function plain(s=''){return String(s).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();}
async function pf(path){const tok=process.env.PRINTIFY_API_TOKEN;if(!tok)throw new Error('Printify not configured');const r=await fetch(`${API}${path}`,{headers:{Authorization:`Bearer ${tok}`,'User-Agent':'WildSageApparel/0.1'}});if(!r.ok)throw Object.assign(new Error(`Printify ${r.status}`),{status:r.status===404?404:502});return r.json();}
async function shop(){if(shopId)return shopId;const d=await pf('/shops.json'),l=Array.isArray(d)?d:(d.data||[]),s=l.find(x=>String(x.title||x.name||'').trim().toLowerCase()==='wild sage apparel')||l[0];if(!s)throw new Error('No shop');return shopId=String(s.id);}
async function products(){const id=await shop(),d=await pf(`/shops/${id}/products.json?limit=50`),list=Array.isArray(d)?d:(d.data||[]);return list.filter(isStorefrontProductVisible);}
async function product(id){const s=await shop();const p=await pf(`/shops/${s}/products/${encodeURIComponent(id)}.json`);if(!isStorefrontProductVisible(p))throw Object.assign(new Error('Product not found'),{status:404});return p;}
async function assignments(){if(!db())return new Map();try{const {rows}=await db().query('SELECT product_id,collection_ids FROM product_collection_assignments');return new Map(rows.map(r=>[String(r.product_id),Array.isArray(r.collection_ids)?r.collection_ids:[]]));}catch{return new Map();}}
async function merchandising(){if(!db())return new Map();try{const {rows}=await db().query('SELECT product_id,mockup_urls,mockup_map FROM product_merchandising');return new Map(rows.map(r=>[String(r.product_id),{mockups:Array.isArray(r.mockup_urls)?r.mockup_urls:[],mockupMap:r.mockup_map&&typeof r.mockup_map==='object'?r.mockup_map:{}}]));}catch{return new Map();}}
async function displayNames(){if(!db())return new Map();try{const {rows}=await db().query("SELECT product_id,display_name FROM product_display_names WHERE display_name<>''");return new Map(rows.map(r=>[String(r.product_id),r.display_name]));}catch{return new Map();}}
function decorate(p,merch,names){const item=merch.get(String(p.id)),map=item?.mockupMap||{},legacy=item?.mockups||[],front=map.main?.front||legacy[0]||'',back=map.main?.back||legacy[1]||'',custom=[];if(front)custom.push({src:front,variantIds:[],position:'custom-front'});if(back)custom.push({src:back,variantIds:[],position:'custom-back'});return{...p,title:names.get(String(p.id))||storefrontProductTitle(p),customMockups:{main:{front,back},colors:map.colors||{}},images:[...custom,...(p.images||[])]};}
function shell({title,description,canonical,image,body,schema,extraHead='',bodyEnd=''}){return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#0b0d09"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${esc(canonical)}"><meta property="og:type" content="website"><meta property="og:site_name" content="Wild Sage Apparel"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${esc(canonical)}">${image?`<meta property="og:image" content="${esc(image)}">`:''}<meta name="twitter:card" content="summary_large_image"><script type="application/ld+json">${JSON.stringify(schema).replace(/</g,'\\u003c')}</script>${extraHead}<style>@import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Inter:wght@400;500;600&family=Italiana&display=swap');:root{--ink:#0b0d09;--panel:#12150f;--cream:#eee7dc;--muted:#aaa397;--rose:#b98277;--sage:#8f9980;--line:rgba(238,231,220,.16)}*{box-sizing:border-box}body{margin:0;background:linear-gradient(180deg,#0b0d09,#11140f 55%,#0b0d09);color:var(--cream);font-family:Inter,system-ui,sans-serif}.topbar{padding:10px 22px;border-bottom:1px solid var(--line);text-align:center;font:600 .7rem/1.4 "Cormorant Garamond",serif;letter-spacing:.24em;color:#d2c3b4}.seo{max-width:1180px;margin:auto;padding:32px 20px 90px}.brand{display:inline-flex;flex-direction:column;text-decoration:none;color:inherit;margin-bottom:34px}.brand strong{font-family:Italiana,serif;font-size:clamp(2rem,5vw,4rem);line-height:.9;color:#d6c1ae}.brand span{font-family:"Cormorant Garamond",serif;font-style:italic;color:var(--rose);font-size:1.25rem;margin-left:22%}.seo a{color:inherit}.kicker{font-size:.7rem;letter-spacing:.22em;text-transform:uppercase;color:#c4b5a6}.hero{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:44px;align-items:start}.hero img{width:100%;max-height:720px;object-fit:contain;background:#eee9e0;border:1px solid var(--line)}h1{font-family:"Cormorant Garamond",serif;font-size:clamp(3rem,8vw,6.4rem);line-height:.88;margin:.15em 0 .25em;font-weight:600}.lead{max-width:760px;color:#c7beb2;line-height:1.7}.price{font-size:1.3rem;color:#d7c2ab}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:20px;margin-top:34px}.card{display:block;text-decoration:none;background:#11140f;border:1px solid var(--line);padding:12px}.card img{width:100%;aspect-ratio:1/1;object-fit:contain;background:#eee9e0}.card h2{font:600 1.35rem/1.1 "Cormorant Garamond",serif;margin:14px 4px 6px}.back{display:inline-block;margin:24px 0 0;padding:11px 15px;border:1px solid var(--line);text-decoration:none;text-transform:uppercase;letter-spacing:.09em;font-size:.72rem}.muted{color:var(--muted)}@media(max-width:720px){.hero{grid-template-columns:1fr}.seo{padding-top:24px}.grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.card{padding:8px}.card h2{font-size:1.05rem}}@media(max-width:390px){.grid{grid-template-columns:1fr}}</style></head><body><div class="topbar">EARTHY MINDS ✦ WILDER SOULS ✦ HIGHER STANDARDS</div><main class="seo">${body}</main>${bodyEnd}<script src="/wild-sage-branding.js?v=1" defer></script></body></html>`;}
function pricesFor(product) {
  return (product.variants || [])
    .filter(variant => variant.is_enabled !== false && variant.is_available !== false)
    .map(variant => Number(variant.price) / 100)
    .filter(Number.isFinite);
}

function priceLabel(product) {
  const prices = pricesFor(product);
  if (!prices.length) return 'Unavailable';
  const min = Math.min(...prices);
  return `${prices.some(price => price !== min) ? 'From ' : ''}$${min.toFixed(2)}`;
}

function productPath(product) {
  return `/products/${encodeURIComponent(product.id)}/${slug(product.title)}`;
}

function storefrontHeader(collections) {
  const availability = collections ? ` data-available-collections="${esc(JSON.stringify(collections))}"` : '';
  return `<div class="collection-top"${availability}><a class="brand" href="/"><strong>WILD SAGE</strong><span>Apparel</span></a><button class="collection-bag-button" id="bagBtn" type="button" aria-label="Open bag">Bag <span id="bagCount">0</span></button></div>`;
}

async function productPage(req, res) {
  try {
    const [raw, merch, names] = await Promise.all([product(req.params.id), merchandising(), displayNames()]);
    const item = decorate(raw, merch, names);
    const image = item.customMockups?.main?.front || item.images?.[0]?.src || '';
    const prices = pricesFor(item);
    const description = plain(item.description) || `${item.title} from Wild Sage Apparel.`;
    const canonical = base(req) + productPath(item);
    const schema = {
      '@context': 'https://schema.org', '@type': 'Product', name: item.title, description,
      image: (item.images || []).map(image => image.src), brand: { '@type': 'Brand', name: 'Wild Sage Apparel' }
    };
    if (prices.length) schema.offers = {
      '@type': 'Offer', priceCurrency: 'USD', price: Math.min(...prices).toFixed(2),
      availability: 'https://schema.org/InStock', url: canonical
    };
    res.type('html').send(shell({
      title: `${item.title} | Wild Sage Apparel`, description: description.slice(0, 160), canonical, image, schema,
      extraHead: collectionHeadStyles(),
      body: `${storefrontHeader()}<p><a href="/collections/all">← All Products</a></p><article data-product-page="${esc(item.id)}" class="product-page"><div class="shopping-product">${image ? `<div class="shopping-gallery"><img src="${esc(image)}" alt="${esc(item.title)}"></div>` : ''}<div class="shopping-product-copy"><h1>${esc(item.title)}</h1><p class="shopping-price">${esc(priceLabel(item))}</p><p class="product-loading" role="status">Loading product options…</p><noscript><p>Enable JavaScript to choose options and add this piece to your bag.</p></noscript></div></div></article>`,
      bodyEnd: collectionBodyEnd()
    }));
  } catch (error) {
    res.status(error.status || 502).type('text').send(error.status === 404 ? 'Product not found' : 'Unable to load product');
  }
}
function collectionHeadStyles(){return `<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/modal-polish.css"><link rel="stylesheet" href="/shopping.css?v=1"><style>.seo{max-width:1240px}.collection-top{display:flex;justify-content:space-between;gap:20px;align-items:flex-start}.collection-bag-button{border:1px solid var(--line);background:transparent;color:var(--cream);padding:11px 15px;text-transform:uppercase;letter-spacing:.08em}.collection-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:20px;margin-top:34px}.collection-product-card{background:#11140f;border:1px solid var(--line);padding:12px}.collection-card-image{cursor:pointer}.collection-card-image img{width:100%;aspect-ratio:1/1;object-fit:contain;background:#eee9e0;display:block}.collection-product-card h2{font:600 1.35rem/1.1 "Cormorant Garamond",serif;margin:14px 4px 6px}.collection-product-card .product-price{margin:0 4px 14px;color:#d7c2ab}.collection-actions{display:grid;grid-template-columns:1fr 1fr;gap:8px}.collection-actions button,.collection-actions a{border:1px solid var(--line);background:transparent;color:var(--cream);padding:10px 8px;text-transform:uppercase;letter-spacing:.07em;font-size:.7rem}.collection-actions .quick-add{background:var(--cream);color:var(--ink)}.drawer{position:fixed;top:0;right:0;height:100%;width:min(430px,94vw);background:#10130e;border-left:1px solid var(--line);z-index:1000;transform:translateX(100%);transition:transform .2s ease;padding:18px;overflow-y:auto}.drawer.open{transform:translateX(0)}.drawer-backdrop{position:fixed;inset:0;background:rgba(0,0,0,.62);z-index:999}.drawer-head{display:flex;justify-content:space-between;align-items:center}.drawer-head button{background:none;border:0;color:var(--cream);font-size:2rem}.bag-item{display:grid;grid-template-columns:72px 1fr auto;gap:12px;align-items:center;padding:14px 0;border-bottom:1px solid var(--line)}.bag-item img{width:72px;height:72px;object-fit:contain;background:#eee9e0}.bag-item h4,.bag-item p{margin:2px 0}.bag-remove{border:0;background:none;color:var(--cream);font-size:1.4rem}.bag-summary{padding-top:18px}.bag-summary>div:first-child{display:flex;justify-content:space-between;font-size:1.05rem}.checkout-button{width:100%;padding:14px;border:0;background:var(--cream);color:var(--ink);text-transform:uppercase;letter-spacing:.09em;font-weight:700}dialog#productDialog{background:#10130e;color:var(--cream);border:1px solid var(--line);width:min(1050px,94vw);max-height:92vh}.dialog-close{position:absolute;right:12px;top:8px;z-index:20;background:none;border:0;color:var(--cream);font-size:2rem}@media(max-width:720px){.collection-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.collection-product-card{padding:8px}.collection-actions{grid-template-columns:1fr}.collection-top{align-items:center}h1{font-size:clamp(2.8rem,15vw,5rem)}}@media(max-width:390px){.collection-grid{grid-template-columns:1fr}}</style>`;}
function collectionBodyEnd() {
  return `<div class="drawer-backdrop" id="drawerBackdrop" hidden></div>
  <aside class="drawer" id="bagDrawer" aria-hidden="true" aria-labelledby="bagTitle">
    <div class="drawer-head"><h2 id="bagTitle">Your Bag</h2><button id="closeBag" type="button" aria-label="Close bag">×</button></div>
    <div id="bagItems" class="bag-items"></div>
    <div class="bag-summary"><div><span>Subtotal</span><strong id="bagSubtotal">$0.00</strong></div>
    <p>Most pieces are made to order and may ship separately. Shipping is calculated at checkout. <a href="/shipping.html">Shipping</a> · <a href="/returns.html">Returns</a></p>
    <button class="checkout-button" id="checkoutBtn" type="button">Continue to checkout</button><small id="checkoutMessage" role="status"></small></div>
  </aside>
  <dialog id="productDialog"><button class="dialog-close" id="closeProduct" type="button" aria-label="Close product">× Close</button><div id="productDialogContent"></div></dialog>
  <script src="/secondary-nav.js?v=storefront-audit-1" defer></script>
  <script src="/analytics-client.js?v=confirmed-cart-2" defer></script>
  <script src="/cart-thumbnail.js?v=1" defer></script>
  <script src="/shopping.js?v=1" defer></script>
  <script src="/cart-repair.js?v=storefront-audit-1" defer></script>
  <script src="/product-modal-v7.js?v=storefront-audit-1" defer></script>
  <script src="/collection-storefront.js?v=storefront-audit-1" defer></script>
  <script src="/printify-shipping.js?v=checkout-page-10" defer></script>`;
}
export function registerSeoRoutes(app){registerParentDashboardRoutes(app);app.get('/products/:id',productPage);app.get('/products/:id/:slug',productPage);app.get('/collections/:collection',async(req,res)=>{try{const id=decodeURIComponent(req.params.collection).toLowerCase(),[raw,a,merch,names]=await Promise.all([products(),assignments(),merchandising(),displayNames()]),all=raw.map(p=>decorate(p,merch,names)),list=all.filter(p=>{if(id==='all')return true;const manual=a.get(String(p.id));if(manual)return manual.includes(id);const h=`${p.title} ${(p.tags||[]).join(' ')}`.toLowerCase();if(id==='crops')return/crop|cropped/.test(h);if(id==='tanks')return/tank/.test(h);if(id==='tees')return/\b(?:tee|t-shirt|shirt)\b/.test(h);if(id==='hoodies')return/hoodie|sweatshirt|fleece/.test(h);if(id==='fall')return/fall|autumn|halloween|horror/.test(h);return h.includes(id)}),label=id==='all'?'All Products':id.replace(/[-_]/g,' ').replace(/\b\w/g,c=>c.toUpperCase()),canonical=`${base(req)}/collections/${encodeURIComponent(id)}`,desc=id==='all'?'Shop dark hippie tanks, crops, and weekenders from Wild Sage Apparel.':`Shop the ${label} collection from Wild Sage Apparel — dark hippie, boho and statement apparel for wild souls with higher standards.`,schema={'@context':'https://schema.org','@type':'CollectionPage',name:`${label} | Wild Sage Apparel`,url:canonical,mainEntity:{'@type':'ItemList',itemListElement:list.map((p,i)=>({'@type':'ListItem',position:i+1,url:`${base(req)}/products/${p.id}/${slug(p.title)}`,name:p.title}))}};const visibleCollections=availableCollectionIds(all,[...a].map(([productId,collections])=>({productId,collections})),['crops','tanks','tees','hoodies','pants','bags','dark hippie','fall']);const cards=list.map(p=>{const img=p.customMockups?.main?.front||p.images?.[0]?.src||'',url=esc(productPath(p));return `<article class="collection-product-card" data-product-id="${esc(p.id)}"><a class="collection-card-image" href="${url}" aria-label="${esc(p.title)}">${img?`<img src="${esc(img)}" alt="" loading="lazy">`:''}</a><h2 class="product-title">${esc(p.title)}</h2><p class="product-price">${esc(priceLabel(p))}</p><div class="collection-actions"><a class="details" href="${url}">Details</a><button class="quick-add" type="button" disabled>Quick add</button></div></article>`}).join('');res.type('html').send(shell({title:`${label} Collection | Wild Sage Apparel`,description:desc,canonical,image:list[0]?.customMockups?.main?.front||list[0]?.images?.[0]?.src||'',schema,extraHead:collectionHeadStyles(),body:`${storefrontHeader(visibleCollections)}<p class="kicker">COLLECTION</p><h1>${esc(label)}</h1><p class="lead">${esc(desc)}</p><div class="collection-grid">${cards||'<p class="muted">No pieces are assigned to this collection yet.</p>'}</div><a class="back" href="/">← Back to Wild Sage</a>`,bodyEnd:collectionBodyEnd()}));}catch(err){console.error(err);res.status(500).send('Unable to load collection');}});app.get('/sitemap.xml',async(req,res)=>{try{const all=await products(),a=await assignments(),cols=new Set();for(const p of all){for(const c of(a.get(String(p.id))||p.tags||[]))cols.add(String(c).toLowerCase())}const urls=['','/collections/all','/shipping.html','/returns.html','/privacy.html','/terms.html',...all.map(p=>`/products/${encodeURIComponent(p.id)}/${slug(p.title)}`),...[...cols].map(c=>`/collections/${encodeURIComponent(c)}`)];res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(u=>`<url><loc>${esc(base(req)+u)}</loc></url>`).join('')}</urlset>`);}catch{res.status(500).send('Unable to generate sitemap')}});}
