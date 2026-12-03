(() => {
  const grid = document.querySelector('.collection-grid');
  const productPage = document.querySelector('[data-product-page]');
  if (!grid && !productPage) return;
  const json = path => fetch(path).then(response => {
    if (!response.ok) throw new Error('Unable to load product information');
    return response.json();
  });
  const optional = path => json(path).catch(() => ({ items: [] }));

  function decorate(product, merch, names) {
    const item = merch.get(String(product.id));
    const content = names.get(String(product.id));
    const map = item?.mockupMap || {};
    const description = document.createElement('div');
    if (content?.storefrontDescription) description.textContent = content.storefrontDescription;
    return {
      ...product,
      title: content?.displayName || product.title,
      storefrontDescription: content?.storefrontDescription,
      description: content?.storefrontDescription ? description.innerHTML.replace(/\n/g, '<br>') : product.description,
      customMockups: {
        main: { front: map.main?.front || item?.mockups?.[0], back: map.main?.back || item?.mockups?.[1] },
        colors: map.colors || {}
      }
    };
  }

  async function hydrate() {
    try {
      const id = productPage?.dataset.productPage;
      const [data, merchandising, names] = await Promise.all([
        json(id ? `/api/products/${encodeURIComponent(id)}` : '/api/products'),
        optional('/api/merchandising'), optional('/api/product-names')
      ]);
      const merch = new Map((merchandising.items || []).map(item => [String(item.productId), item]));
      const nameMap = new Map((names.items || []).map(item => [String(item.productId), item]));
      const products = (id ? [data] : data.products || []).map(product => decorate(product, merch, nameMap));
      window.wildSageBag.setCatalog(products);
      if (productPage) {
        window.__wildSageOpenProduct(products[0], productPage);
        return;
      }
      const byId = new Map(products.map(product => [String(product.id), product]));
      grid.addEventListener('click', event => {
        const button = event.target.closest('.quick-add');
        const product = button && byId.get(button.closest('article').dataset.productId);
        if (product) window.__wildSageOpenProduct(product);
      });
      for (const card of grid.querySelectorAll('[data-product-id]')) {
        const product = byId.get(card.dataset.productId);
        if (product) card.querySelector('.quick-add').disabled = false;
      }
    } catch (error) {
      console.warn('Wild Sage product options unavailable', error);
      if (productPage) productPage.querySelector('.product-loading').textContent = 'Product options could not load. Please refresh to try again.';
    }
  }
  document.querySelector('#closeProduct')?.addEventListener('click', () => document.querySelector('#productDialog').close());
  hydrate();
})();
