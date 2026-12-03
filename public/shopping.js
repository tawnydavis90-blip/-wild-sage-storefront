(() => {
  const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  const available = product => (product.variants || []).filter(variant =>
    variant.available !== false && variant.is_available !== false && variant.is_enabled !== false
  );
  function price(product) {
    const prices = available(product).map(variant => Number(variant.price)).filter(Number.isFinite);
    if (!prices.length) return 'Unavailable';
    const min = Math.min(...prices);
    return `${prices.some(value => value !== min) ? 'From ' : ''}${currency.format(min)}`;
  }
  function productUrl(product) {
    const slug = String(product.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '').slice(0, 90) || 'item';
    return `/products/${encodeURIComponent(product.id)}/${slug}`;
  }

  window.wildSageShopping = { available, price, productUrl };
})();
