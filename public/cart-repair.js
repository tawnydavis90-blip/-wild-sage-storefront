(() => {
  const key = 'wildSageCart';
  const maxQuantity = 10; // Matches the checkout limit per variant.
  const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  const host = document.querySelector('#bagItems');
  const drawer = document.querySelector('#bagDrawer');
  if (!host || !drawer) return;
  const backdrop = document.querySelector('#drawerBackdrop');
  const closeButton = document.querySelector('#closeBag');
  const bagButton = document.querySelector('#bagBtn');
  const checkout = document.querySelector('#checkoutBtn');
  const subtotal = document.querySelector('#bagSubtotal');
  const count = document.querySelector('#bagCount');
  let returnFocus;
  const itemKey = item => `${item.productId}:${item.variantId}`;
  const quantity = item => Math.max(1, Math.trunc(Number(item.quantity)) || 1);
  const write = cart => localStorage.setItem(key, JSON.stringify(cart));
  function read() {
    try {
      const cart = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(cart) ? cart.filter(item => item?.productId && item?.variantId) : [];
    } catch {
      return [];
    }
  }

  function render() {
    const cart = read();
    count.textContent = cart.reduce((sum, item) => sum + quantity(item), 0);
    subtotal.textContent = currency.format(cart.reduce((sum, item) => sum + Number(item.price || 0) * quantity(item), 0));
    checkout.disabled = cart.length === 0;
    host.replaceChildren();
    if (!cart.length) {
      const empty = document.createElement('p');
      empty.textContent = 'Your bag is waiting for a little chaos.';
      host.append(empty);
      return;
    }
    for (const item of cart) {
      const row = document.createElement('div');
      row.className = 'bag-item';
      const title = item.title || 'Wild Sage item';
      const image = document.createElement('img');
      image.alt = '';
      if (item.image) image.src = item.image;
      const copy = document.createElement('div');
      copy.className = 'bag-item-copy';
      const heading = document.createElement('h4');
      heading.textContent = title;
      const variant = document.createElement('p');
      variant.textContent = item.variantTitle || '';
      const price = document.createElement('p');
      price.textContent = currency.format(Number(item.price || 0));
      const controls = document.createElement('div');
      controls.className = 'bag-quantity';
      const value = document.createElement('span');
      value.textContent = quantity(item);
      value.setAttribute('aria-live', 'polite');
      const less = makeButton('−', `Decrease quantity for ${title}`, -1);
      const more = makeButton('+', `Increase quantity for ${title}`, 1);
      const remove = makeButton('×', `Remove ${title}`, 0);
      remove.className = 'bag-remove';
      less.disabled = quantity(item) <= 1;
      more.disabled = quantity(item) >= maxQuantity;
      controls.append(less, value, more);
      copy.append(heading, variant, price, controls);
      row.append(item.image ? image : document.createElement('span'), copy, remove);
      host.append(row);

      function makeButton(text, label, delta) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = text;
        button.setAttribute('aria-label', label);
        button.onclick = () => {
          const cart = read();
          const index = cart.findIndex(entry => itemKey(entry) === itemKey(item));
          if (index < 0) return render();
          if (delta === 0) cart.splice(index, 1);
          else cart[index].quantity = Math.max(1, quantity(cart[index]) + delta);
          write(cart);
          render();
          const replacement = [...host.querySelectorAll('button')].find(control => control.getAttribute('aria-label') === label && !control.disabled);
          (replacement || closeButton).focus();
        };
        return button;
      }
    }
  }

  function setCatalog(products) {
    const catalog = new Map(products.map(product => [String(product.id), product]));
    const cart = read();
    let changed = false;
    for (const item of cart) {
      const product = catalog.get(String(item.productId));
      const variant = product?.variants?.find(option => String(option.id) === String(item.variantId));
      if (!variant) continue;
      const updated = {
        title: product.title,
        variantTitle: variant.title,
        price: variant.price,
        image: window.wildSageCartThumbnail.front(product.customMockups, variant.title)
          || item.image || window.wildSageCartThumbnail.forProduct(product, variant.id)
      };
      if (Object.keys(updated).some(field => updated[field] !== item[field])) {
        Object.assign(item, updated);
        changed = true;
      }
    }
    if (changed) write(cart);
    render();
  }

  window.addToCart = (product, variant, amount = 1) => {
    if (!variant) return;
    const cart = read();
    const entry = { key: `${product.id}:${variant.id}`, productId: product.id,
      variantId: variant.id, title: product.title, variantTitle: variant.title, price: variant.price,
      image: window.wildSageCartThumbnail.forProduct(product, variant.id) };
    const existing = cart.find(item => itemKey(item) === entry.key);
    entry.quantity = Math.min(maxQuantity, (existing ? quantity(existing) : 0) + quantity({ quantity: amount }));
    if (existing) Object.assign(existing, entry);
    else cart.push(entry);
    write(cart);
    render();
    window.dispatchEvent(new CustomEvent('wildsage:cart-added', { detail: { productId: String(product.id) } }));
  };
  window.openBag = () => {
    returnFocus = document.activeElement;
    render();
    drawer.inert = false;
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    backdrop.hidden = false;
    closeButton.focus();
  };
  window.closeBag = () => {
    drawer.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
    drawer.inert = true;
    backdrop.hidden = true;
    if (returnFocus instanceof HTMLElement && returnFocus.getClientRects().length) returnFocus.focus();
    else bagButton.focus();
  };
  window.wildSageBag = { setCatalog, render };
  drawer.inert = true;
  bagButton.addEventListener('click', window.openBag);
  closeButton.addEventListener('click', window.closeBag);
  backdrop.addEventListener('click', window.closeBag);
  document.addEventListener('keydown', event => {
    if (!drawer.classList.contains('open')) return;
    if (event.key === 'Escape') window.closeBag();
    if (event.key !== 'Tab') return;
    const controls = [...drawer.querySelectorAll('button:not(:disabled), a[href]')];
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  });
  window.addEventListener('storage', event => { if (event.key === key || event.key === null) render(); });
  render();
})();
