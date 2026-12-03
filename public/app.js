const state={products:[]};
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=(v='')=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));
function productImage(p,variantId){return window.wildSageCartThumbnail.forProduct(p,variantId)}
function decorateInitialProduct(product,merch,content){const item=merch.get(String(product.id)),override=content.get(String(product.id))||{},customDescription=override.storefrontDescription||'',map=item?.mockupMap||{main:{},colors:{}},legacy=Array.isArray(item?.mockups)?item.mockups:[],front=map.main?.front||legacy[0]||'',back=map.main?.back||legacy[1]||'',custom=[];if(front)custom.push({src:front,variantIds:[],position:'custom-front'});if(back)custom.push({src:back,variantIds:[],position:'custom-back'});return{...product,title:override.displayName||product.title,description:customDescription?esc(customDescription).replace(/\n/g,'<br>'):product.description,storefrontDescription:customDescription,customMockups:{main:{front,back},colors:map.colors||{}},images:[...custom,...(product.images||[])]}}
async function loadProducts() {
  const status = $('#statusCard');
  try {
    const [catalogResponse, merch, names] = await Promise.all([
      fetch('/api/products'),
      fetch('/api/merchandising').then(r => r.ok ? r.json() : {}).catch(() => ({})),
      fetch('/api/product-names').then(r => r.ok ? r.json() : {}).catch(() => ({}))
    ]);
    const catalog = await catalogResponse.json();
    if (!catalogResponse.ok) throw new Error('Could not load catalog');
    const settings = new Map((merch.items || []).map(item => [String(item.productId), item]));
    const content = new Map((names.items || []).map(item => [String(item.productId), item]));
    state.products = (catalog.products || []).map(product =>
      decorateInitialProduct(product, settings, content)
    );
    window.__wildSageProducts = state.products;
    window.wildSageBag.setCatalog(state.products);
    for (const product of state.products) {
      const flags = settings.get(String(product.id));
      const card = document.createElement('article');
      card.className = 'product-card';
      card.dataset.productId = String(product.id);
      card.dataset.adminFeatured = String(flags?.featured === true);
      card.dataset.adminBestSeller = String(flags?.bestSeller === true);
      card.dataset.currentDrop = String(flags?.currentDrop === true);
      const image = productImage(product);
      const url = window.wildSageShopping.productUrl(product);
      card.innerHTML = `<a class="product-image-wrap" href="${url}" aria-label="${esc(product.title)}">${image ? `<img class="product-image" src="${esc(image)}" alt="" loading="lazy">` : ''}</a><div class="product-info"><h3 class="product-title">${esc(product.title)}</h3><p class="product-price">${window.wildSageShopping.price(product)}</p><div class="card-actions"><a class="details" href="${url}">Details</a><button class="quick-add" type="button">Quick add</button></div></div>`;
      $('#productGrid').appendChild(card);
    }
    status.textContent = 'No pieces are available right now.';
    status.hidden = state.products.length > 0;
    const requested = new URLSearchParams(location.search).get('product');
    if (requested) {
      const item = state.products.find(product => String(product.id) === requested);
      if (item) location.replace(window.wildSageShopping.productUrl(item));
    }
  } catch {
    status.textContent = 'Could not load products. Please refresh to try again.';
  }
}

$('#productGrid').closest('main').addEventListener('click', event => {
  const button = event.target.closest('.product-card .quick-add');
  if (!button) return;
  const item = state.products.find(product => String(product.id) === button.closest('article').dataset.productId);
  if (item) window.__wildSageOpenProduct(item);
});

$('.menu-toggle').onclick = event => {
  const open = $('.nav').classList.toggle('open');
  event.currentTarget.setAttribute('aria-expanded', String(open));
  event.currentTarget.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
};
$('#newsletterForm').onsubmit = event => {
  event.preventDefault();
  $('#newsletterMessage').textContent = 'You’re on the list ♡';
  event.currentTarget.reset();
};
const params=new URLSearchParams(location.search);if(params.get('checkout')==='success'){localStorage.removeItem('wildSageCart');window.wildSageBag.render();setTimeout(()=>{alert('Payment received. Thank you for shopping Wild Sage ♡');history.replaceState({},'',location.pathname)},250)}else if(params.get('checkout')==='cancelled')setTimeout(()=>{alert('Checkout was cancelled. Your bag is still saved.');history.replaceState({},'',location.pathname)},250);
loadProducts();
