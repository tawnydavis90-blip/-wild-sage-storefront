(() => {
  const grid = document.querySelector('#productGrid');
  if (!grid) return;
  const drop = document.querySelector('#drop');
  const tools = document.createElement('div');
  tools.className = 'catalog-tools';
  tools.innerHTML = '<div class="catalog-search-wrap"><span aria-hidden="true">⌕</span><input type="search" placeholder="Search all products" aria-label="Search products" aria-controls="productGrid"></div><select aria-label="Sort products"><option value="featured">Sort: Featured</option><option value="name">Name: A–Z</option><option value="price-low">Price: Low to High</option><option value="price-high">Price: High to Low</option></select>';
  grid.before(tools);
  const search = tools.querySelector('input');
  const sort = tools.querySelector('select');
  const empty = document.createElement('p');
  empty.className = 'status-card';
  empty.setAttribute('role', 'status');
  empty.hidden = true;
  grid.after(empty);
  let showSearch = false;
  const compare = {
    name: (a, b) => a.product.title.localeCompare(b.product.title),
    'price-low': (a, b) => a.product.minPrice - b.product.minPrice,
    'price-high': (a, b) => b.product.minPrice - a.product.minPrice,
    featured: (a, b) => Number(b.card.dataset.adminFeatured === 'true') - Number(a.card.dataset.adminFeatured === 'true') || a.index - b.index
  };

  const observer = new MutationObserver(() => {
    refresh();
    renderShowcases();
  });

  function items() {
    const products = window.__wildSageProducts || [];
    const byId = new Map(products.map((product, index) => [String(product.id), { product, index }]));
    return [...grid.querySelectorAll('.product-card')].map(card => ({ card, ...byId.get(card.dataset.productId) }));
  }

  function refresh() {
    const query = search.value.trim().toLowerCase();
    const all = items();
    const hasDrop = all.some(({ card }) => card.dataset.currentDrop === 'true');
    const searchMode = showSearch || Boolean(query);
    drop.hidden = all.length > 0 && !hasDrop && !searchMode;
    document.querySelector('#catalogTitle').textContent = searchMode ? 'Search the Shop' : 'The Current Drop';
    const allOrdered = [...all].sort(compare[sort.value]);
    let matches = 0;
    for (const { card, product } of allOrdered) {
      const haystack = `${product.title} ${(product.tags || []).join(' ')}`.toLowerCase();
      const visible = searchMode ? query.split(/\s+/).every(term => haystack.includes(term)) : card.dataset.currentDrop === 'true';
      card.hidden = !visible;
      if (visible) matches++;
    }
    if (allOrdered.some((entry, index) => entry.card !== all[index].card)) {
      observer.disconnect();
      grid.append(...allOrdered.map(entry => entry.card));
      observer.observe(grid, { childList: true });
    }
    empty.hidden = !query || matches > 0 || !all.length;
    if (!empty.hidden) empty.textContent = `No pieces match “${search.value.trim()}”. Try a product name, color, or category.`;
  }

  function renderShowcases() {
    const all = items().sort((a, b) => a.index - b.index);
    const lead = all.find(({ card }) => card.dataset.currentDrop === 'true');
    const heroProduct = document.querySelector('#heroProduct');
    if (lead && heroProduct.hidden) {
      document.querySelector('.hero-shop').href = '#drop';
      const link = document.createElement('a');
      link.href = window.wildSageShopping.productUrl(lead.product);
      const image = lead.card.querySelector('img')?.cloneNode();
      if (image) link.append(image);
      const title = document.createElement('span');
      title.textContent = `${lead.product.title} · ${window.wildSageShopping.price(lead.product)} →`;
      link.append(title);
      heroProduct.append(link);
      heroProduct.hidden = false;
    }
    let created = false;
    for (const [id, flag, title, caption] of [
      ['featuredSection', 'adminFeatured', 'Featured Pieces', 'HANDPICKED BY WILD SAGE'],
      ['bestSellerSection', 'adminBestSeller', 'Best Sellers', 'CUSTOMER FAVORITES']
    ]) {
      const featured = all.filter(({ card }) => card.dataset[flag] === 'true').slice(0, 4);
      if (!featured.length || document.getElementById(id)) continue;
      created = true;
      const section = document.createElement('section');
      section.id = id;
      section.className = 'showcase-section';
      section.innerHTML = `<div class="showcase-heading"><div><p class="eyebrow">${caption}</p><h2>${title}</h2></div><a class="text-button" href="/collections/all">All Products →</a></div><div class="showcase-grid"></div>`;
      const showcase = section.querySelector('.showcase-grid');
      for (const { card } of featured) {
        const copy = card.cloneNode(true);
        copy.hidden = false;
        copy.classList.add('showcase-card');
        showcase.append(copy);
      }
      if (id === 'featuredSection') drop.before(section);
      else drop.after(section);
    }
    if (created) window.dispatchEvent(new Event('wildsage:showcases-rendered'));
  }

  document.querySelector('#searchBtn').addEventListener('click', () => {
    showSearch = true;
    refresh();
    search.focus();
  });
  document.querySelector('.hero-shop').addEventListener('click', event => {
    if (event.currentTarget.hash !== '#drop') return;
    showSearch = false;
    search.value = '';
    refresh();
  });
  search.addEventListener('input', refresh);
  sort.addEventListener('change', refresh);
  observer.observe(grid, { childList: true });
})();
