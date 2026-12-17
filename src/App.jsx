import { useEffect, useMemo, useRef, useState } from 'react';
import brandLogo from '../assets/vexlo-apparel-logo.png';

const currencyFormatter = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const money = paise => currencyFormatter.format(Number(paise || 0) / 100);
const configuredApiBase = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const API_BASE = configuredApiBase.endsWith('/api') ? configuredApiBase : `${configuredApiBase}/api`;
const API_ORIGIN = API_BASE.startsWith('http') ? new URL(API_BASE).origin : '';
const photo = (image, width = 900) => {
  if (!image) return '';
  if (image.startsWith('/uploads/')) return `${API_ORIGIN}${image}`;
  if (image.startsWith('http') || image.startsWith('/')) return image;
  return `https://images.unsplash.com/${image}?auto=format&fit=crop&w=${width}&q=84`;
};
const socials = [['INSTAGRAM', import.meta.env.VITE_INSTAGRAM_URL], ['FACEBOOK', import.meta.env.VITE_FACEBOOK_URL], ['YOUTUBE', import.meta.env.VITE_YOUTUBE_URL]].filter(([, url]) => url);

async function api(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      credentials: 'include',
      ...options,
      headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
    });
  } catch {
    throw new Error('The VEXLO service is offline. Start the backend with “cd backend” then “go run .”.');
  }
  if (response.status === 204) return null;
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || (response.status >= 500 ? 'The VEXLO service is offline or unavailable. Start the backend with “cd backend” then “go run .”.' : 'Something went wrong. Please try again.'));
  return body;
}

function Icon({ type }) {
  if (type === 'search') return <svg viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.2 4.2"/></svg>;
  if (type === 'heart') return <svg viewBox="0 0 24 24"><path d="M20.5 8.8c0 4.2-8.5 10-8.5 10s-8.5-5.8-8.5-10a4.4 4.4 0 0 1 8.5-1.5 4.4 4.4 0 0 1 8.5 1.5Z"/></svg>;
  return <svg viewBox="0 0 24 24"><path d="M5 8h14l1 13H4L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></svg>;
}

function App() {
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState([]);
  const [saved, setSaved] = useState([]);
  const [user, setUser] = useState(null);
  const [activeFilter, setActiveFilter] = useState('All');
  const [sort, setSort] = useState('featured');
  const [product, setProduct] = useState(null);
  const [selectedSize, setSelectedSize] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' });
  const [verificationCode, setVerificationCode] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const productDialog = useRef(null);
  const searchDialog = useRef(null);
  const toastTimer = useRef(null);

  function notify(message) {
    setToastMessage(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMessage(''), 2800);
  }

  async function refreshAccount() {
    try {
      const account = await api('/auth/me');
      setUser(account);
      const [bag, savedPieces] = await Promise.all([api('/cart'), api('/saved')]);
      setCart(bag.items || []);
      setSaved(savedPieces.productIds || []);
      return account;
    } catch {
      setUser(null);
      setCart([]);
      setSaved([]);
      return null;
    }
  }

  useEffect(() => {
    Promise.all([api('/products'), refreshAccount()])
      .then(([catalog]) => setProducts(catalog.products || []))
      .catch(error => notify(error.message))
      .finally(() => setLoading(false));
    return () => clearTimeout(toastTimer.current);
  }, []);
  useEffect(() => {
    const dialog = productDialog.current;
    if (product && dialog && !dialog.open) dialog.showModal();
    else if (!product && dialog?.open) dialog.close();
  }, [product]);
  useEffect(() => {
    const dialog = searchDialog.current;
    if (searchOpen && dialog && !dialog.open) dialog.showModal();
    else if (!searchOpen && dialog?.open) dialog.close();
  }, [searchOpen]);
  useEffect(() => {
    document.body.classList.toggle('no-scroll', cartOpen || authOpen);
    return () => document.body.classList.remove('no-scroll');
  }, [cartOpen, authOpen]);

  const filters = useMemo(() => {
    const categories = [...new Set(products.map(item => item.category))];
    return [['All', 'All pieces', products.length], ['New in', 'New in', products.filter(item => item.isNew).length], ...categories.map(category => [category, category, products.filter(item => item.category === category).length])];
  }, [products]);
  const visibleProducts = useMemo(() => {
    const result = products.filter(item => activeFilter === 'All' || (activeFilter === 'New in' ? item.isNew : item.category === activeFilter));
    if (sort === 'low') result.sort((a, b) => a.pricePaise - b.pricePaise);
    if (sort === 'high') result.sort((a, b) => b.pricePaise - a.pricePaise);
    if (sort === 'newest') result.sort((a, b) => Number(b.isNew) - Number(a.isNew));
    return result;
  }, [products, activeFilter, sort]);
  const searchResults = useMemo(() => products.filter(item => (!savedOnly || saved.includes(item.id)) && (!query || `${item.name} ${item.category} ${item.type}`.toLowerCase().includes(query.toLowerCase()))), [products, query, saved, savedOnly]);
  const cartCount = cart.reduce((total, item) => total + item.quantity, 0);
  const subtotal = cart.reduce((total, item) => total + item.product.pricePaise * item.quantity, 0);

  function chooseFilter(value) {
    setActiveFilter(value);
    setMenuOpen(false);
    document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  async function toggleSaved(id) {
    if (!user) { notify('Sign in to save pieces to your account.'); setAuthMode('login'); setAuthOpen(true); return; }
    const removing = saved.includes(id);
    try {
      await api(`/saved/${id}`, { method: removing ? 'DELETE' : 'POST' });
      setSaved(current => removing ? current.filter(item => item !== id) : [...current, id]);
      notify(removing ? 'Removed from your saved pieces.' : 'Saved for later.');
    } catch (error) { notify(error.message); }
  }
  function openProduct(item) { setProduct(item); setSelectedSize(null); }
  async function addItem() {
    if (!selectedSize || !product) { notify('Choose a size to continue.'); return; }
    if (!user) { setProduct(null); setAuthMode('login'); setAuthOpen(true); notify('Sign in to add pieces to your bag.'); return; }
    try {
      const bag = await api('/cart/items', { method: 'POST', body: JSON.stringify({ variantId: selectedSize.id, quantity: 1 }) });
      setCart(bag.items || []);
      setProduct(null);
      notify(`${product.name} added to your bag.`);
    } catch (error) { notify(error.message); }
  }
  async function changeQuantity(item, amount) {
    try {
      const bag = amount <= -item.quantity
        ? await api(`/cart/items/${item.variantId}`, { method: 'DELETE' })
        : await api(`/cart/items/${item.variantId}`, { method: 'PUT', body: JSON.stringify({ quantity: item.quantity + amount }) });
      setCart(bag.items || []);
    } catch (error) { notify(error.message); }
  }
  function openSearch(forSaved = false) { setSavedOnly(forSaved); setQuery(''); setSearchOpen(true); }
  function closeSearch() { setSearchOpen(false); setQuery(''); }
  async function subscribe(event) {
    event.preventDefault();
    try {
      await api('/newsletter', { method: 'POST', body: JSON.stringify({ email: newsletterEmail }) });
      setNewsletterEmail('');
      notify('You’re on the list. Talk soon.');
    } catch (error) { notify(error.message); }
  }
  async function submitAuth(event) {
    event.preventDefault(); setAuthBusy(true);
    try {
      const endpoint = authMode === 'verify' ? '/auth/verify-email' : `/auth/${authMode === 'register' ? 'register' : 'login'}`;
      const credentials = authMode === 'verify'
        ? { email: authForm.email, code: verificationCode }
        : authMode === 'register' ? authForm : { email: authForm.email, password: authForm.password };
      const account = await api(endpoint, { method: 'POST', body: JSON.stringify(credentials) });
      if (authMode === 'register') {
        setAuthMode('verify');
        setAuthForm(current => ({ ...current, password: '' }));
        notify('Your six-digit verification code is on its way.');
        return;
      }
      setUser(account);
      const [bag, savedPieces] = await Promise.all([api('/cart'), api('/saved')]);
      setCart(bag.items || []); setSaved(savedPieces.productIds || []); setAuthOpen(false);
      setAuthForm({ name: '', email: '', password: '' });
      notify(`Welcome${account.name ? `, ${account.name}` : ' back'}.`);
    } catch (error) { notify(error.message); }
    finally { setAuthBusy(false); }
  }
  async function resendVerification() {
    setAuthBusy(true);
    try {
      await api('/auth/resend-verification', { method: 'POST', body: JSON.stringify({ email: authForm.email }) });
      notify('If the account needs verification, a new code has been sent.');
    } catch (error) { notify(error.message); }
    finally { setAuthBusy(false); }
  }
  async function signOut() {
    try { await api('/auth/logout', { method: 'POST' }); setUser(null); setCart([]); setSaved([]); setAuthOpen(false); notify('You’re signed out.'); }
    catch (error) { notify(error.message); }
  }
  function selectSearchProduct(item) { closeSearch(); openProduct(item); }

  return <>
    <svg className="logo-filter-defs" aria-hidden="true"><filter id="logo-paper-removal" colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  -.75 -.75 -.75 0 1.85"/></filter></svg>
    <div className="announcement"><span>VEXLO APPAREL &nbsp; / &nbsp; MENSWEAR, CONSIDERED</span><a href="#shop">EXPLORE THE FIRST DROP <b>↗</b></a><span className="announcement-right">MADE FOR MEN. MADE TO BE WORN.</span></div>
    <header className="site-header">
      <button className="mobile-menu icon-control" aria-label="Open menu" onClick={() => setMenuOpen(!menuOpen)}><span></span><span></span></button>
      <a className="brand-logo-link" href="#top" aria-label="VEXLO Apparel home"><span className="logo-crop header-logo"><img src={brandLogo} alt="VEXLO Apparel logo" /></span></a>
      <nav className={`main-nav ${menuOpen ? 'open' : ''}`} aria-label="Main navigation"><a href="#shop" onClick={() => chooseFilter('All')}>Shop all</a>{filters.slice(2).map(([value]) => <a href="#shop" key={value} onClick={() => chooseFilter(value)}>{value}</a>)}<a href="#story" onClick={() => setMenuOpen(false)}>Our story</a></nav>
      <div className="header-actions"><button className="icon-control search-trigger" aria-label="Search" onClick={() => openSearch()}><Icon type="search"/><span className="action-label">Search</span></button><button className="icon-control saved-trigger" aria-label="Saved items" onClick={() => openSearch(true)}><Icon type="heart"/><span className="action-label">Saved</span>{saved.length > 0 && <i className="action-count">{saved.length}</i>}</button><button className="icon-control" aria-label={user ? 'Account' : 'Sign in'} onClick={() => { setAuthMode('login'); setAuthOpen(true); }}><span className="action-label">{user ? user.name.split(' ')[0] : 'Account'}</span></button><button className="icon-control bag-trigger" aria-label="Open shopping bag" onClick={() => setCartOpen(true)}><Icon type="bag"/><span className="action-label">Bag</span><i className="bag-count">{cartCount}</i></button></div>
    </header>

    <main id="top">
      <section className="hero" aria-label="VEXLO menswear campaign"><img className="hero-image" src="https://images.unsplash.com/photo-1523398002811-999ca8dec234?auto=format&fit=crop&w=2200&q=88" alt="Men’s streetwear layered in deep neutral tones"/><div className="hero-grain"></div><div className="hero-index"><span>VEXLO APPAREL &nbsp; / &nbsp; DROP 01</span><span>MADE FOR MEN. MADE TO BE WORN.</span></div><div className="hero-copy"><span className="eyebrow light">A STUDY IN EVERYDAY DRESS</span><h1>GOOD<br/>CLOTHES.<br/><em>NO NOISE.</em></h1><p>Considered essentials for men. Made to earn their place in your everyday.</p><a className="button button-acid" href="#shop">DISCOVER THE COLLECTION <span>↗</span></a></div><div className="hero-foot"><span>VEXLO APPAREL — MENSWEAR, CONSIDERED.</span><a href="#story">OUR POINT OF VIEW <span>↓</span></a><span className="hero-pagination"><b>01</b> / 01</span></div><span className="hero-side-note">VEXLO APPAREL — FIRST COLLECTION</span></section>
      <section className="ticker" aria-label="Brand statement"><div className="ticker-track"><span>MADE FOR MEN</span><i>✦</i><span>BUILT FOR EVERY DAY</span><i>✦</i><span>LESS, BUT BETTER</span><i>✦</i><span>MADE FOR MEN</span><i>✦</i><span>BUILT FOR EVERY DAY</span><i>✦</i><span>LESS, BUT BETTER</span></div></section>
      <section className="shop-section" id="shop">
        <div className="section-heading"><div><span className="eyebrow">01 / THE FIRST COLLECTION</span><h2>Everyday <em>essentials.</em></h2></div><button className="underlink" onClick={() => setActiveFilter('All')}>VIEW ALL <span>↗</span></button></div>
        <div className="shop-toolbar"><div className="filter-list" role="group" aria-label="Filter menswear">{filters.map(([value, label, count]) => <button key={value} className={`filter-chip ${activeFilter === value ? 'active' : ''}`} onClick={() => setActiveFilter(value)}>{label} <span>{String(count).padStart(2, '0')}</span></button>)}</div><label className="sort-control"><span>SORT</span><select aria-label="Sort products" value={sort} onChange={event => setSort(event.target.value)}><option value="featured">Featured</option><option value="newest">Newest</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select><span className="select-caret">⌄</span></label></div>
        <div className="product-grid" aria-live="polite">{visibleProducts.map(item => <article className="product-card" key={item.id}><div className="product-visual" role="button" tabIndex="0" onClick={() => openProduct(item)} onKeyDown={event => event.key === 'Enter' && openProduct(item)}><img src={photo(item.image)} alt={item.alt || item.name} loading="lazy"/><span className={`product-badge ${item.tag === 'CORE PIECE' ? 'sold' : ''}`}>{item.tag || (item.isNew ? 'JUST ADDED' : 'VEXLO')}</span><button className={`favorite-button ${saved.includes(item.id) ? 'is-saved' : ''}`} onClick={event => { event.stopPropagation(); toggleSaved(item.id); }} aria-label={`${saved.includes(item.id) ? 'Remove from' : 'Add to'} saved pieces`}><Icon type="heart"/></button><button className="quick-add" onClick={event => { event.stopPropagation(); openProduct(item); }}><span>CHOOSE YOUR SIZE</span><span>＋</span></button></div><div className="product-info"><span className="product-name">{item.name}</span><span className="product-price">{money(item.pricePaise)}</span><span className="product-type">{item.type || item.category}</span><span className="swatches">{(item.colors || []).map(color => <i className={`swatch ${color}`} title={color} key={color}/>)}</span></div></article>)}{!loading && visibleProducts.length === 0 && <div className="empty-result">The collection is being prepared. New pieces will appear here soon.</div>}</div>
        <div className="shop-bottom"><span>{String(visibleProducts.length).padStart(2, '0')} ESSENTIAL PIECES.</span><button className="button button-dark" onClick={() => { document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); notify('You’re all caught up on this collection.'); }}>EXPLORE THE COLLECTION <span>↗</span></button><span>01 — {String(visibleProducts.length).padStart(2, '0')}</span></div>
      </section>
      <section className="manifesto" id="story"><div className="manifesto-image"><img src="https://images.unsplash.com/photo-1523398002811-999ca8dec234?auto=format&fit=crop&w=1200&q=85" alt="A look from the VEXLO menswear collection" loading="lazy"/><span>STUDY 02 / THE EVERYDAY UNIFORM</span></div><div className="manifesto-copy"><span className="eyebrow">02 / OUR POINT OF VIEW</span><h2>Wear well.<br/><em>Live well.</em></h2><p>We make menswear that feels considered, wears easily, and stays in rotation. A focused first collection of tees, hoodies, and everyday layers. Nothing extra. Nothing to prove.</p><a className="underlink" href="#newsletter">STAY CLOSE TO VEXLO <span>↗</span></a><div className="manifesto-note"><span>VEXLO APPAREL<br/>MADE FOR EVERY DAY.</span><span>V / 2026</span></div></div></section>
      <section className="newsletter" id="newsletter"><div className="newsletter-symbol">V<span>✦</span></div><div className="newsletter-copy"><span className="eyebrow">NOTES FROM VEXLO</span><h2>Stay <em>informed.</em></h2><p>First access to new pieces and the occasional note from us.</p></div><form className="newsletter-form" onSubmit={subscribe}><label htmlFor="email-input">YOUR EMAIL ADDRESS</label><div><input id="email-input" type="email" placeholder="you@example.com" value={newsletterEmail} onChange={event => setNewsletterEmail(event.target.value)} required/><button type="submit" aria-label="Subscribe">↗</button></div><small>OCCASIONAL EMAILS. ALWAYS WORTH OPENING.</small></form></section>
    </main>
    <footer className="site-footer"><a className="brand-logo-link footer-logo-link" href="#top" aria-label="VEXLO Apparel home"><span className="logo-crop footer-logo"><img src={brandLogo} alt="VEXLO Apparel"/></span></a><span className="footer-center">MENSWEAR, CONSIDERED. &nbsp; / &nbsp; VEXLO APPAREL</span><div className="footer-links">{socials.map(([label, url]) => <a key={label} href={url} target="_blank" rel="noreferrer">{label} ↗</a>)}<a href="mailto:hello@vexlo.apparel">CONTACT ↗</a><span>© VEXLO 2026</span></div></footer>

    {cartOpen && <><div className="overlay open" onClick={() => setCartOpen(false)}></div><aside className="cart-drawer open" aria-label="Shopping bag"><div className="drawer-head"><div><span className="eyebrow">YOUR SELECTION</span><h2>Shopping bag <span>({cartCount})</span></h2></div><button className="close-control" onClick={() => setCartOpen(false)} aria-label="Close bag">×</button></div><div className="cart-lines">{cart.map(item => <div className="cart-line" key={item.variantId}><img src={photo(item.product.image, 220)} alt={item.product.alt || item.product.name}/><div className="cart-line-info"><strong>{item.product.name}</strong><small>{item.product.type || item.product.category}</small><span className="line-size">SIZE / {item.size}</span><div className="quantity-control"><button onClick={() => changeQuantity(item, -1)} aria-label="Decrease quantity">−</button><span>{item.quantity}</span><button onClick={() => changeQuantity(item, 1)} aria-label="Increase quantity">+</button></div></div><div className="cart-line-end"><strong>{money(item.product.pricePaise * item.quantity)}</strong><button className="remove-line" onClick={() => changeQuantity(item, -item.quantity)}>REMOVE</button></div></div>)}</div>{cartCount === 0 && <div className="cart-empty show"><span className="empty-orbit">V</span><strong>Nothing in here. Yet.</strong><p>Your next favorite is only a few turns away.</p><button className="underlink" onClick={() => setCartOpen(false)}>KEEP EXPLORING ↗</button></div>}{cartCount > 0 && <div className="cart-bottom"><div className="cart-subtotal"><span>SUBTOTAL</span><strong>{money(subtotal)}</strong></div><p>Shipping and payment details will be available at checkout.</p><button className="checkout-button" onClick={() => notify('Online checkout will be added after choosing a payment provider.')}>CONTINUE TO CHECKOUT <span>↗</span></button><div className="payment-note">INDIA &nbsp; · &nbsp; PRICES IN INR</div></div>}</aside></>}

    <dialog className="product-modal" ref={productDialog} onClose={() => setProduct(null)} onClick={event => { if (event.target === productDialog.current) setProduct(null); }}><button className="modal-x" onClick={() => setProduct(null)} aria-label="Close product details">×</button>{product && <><div className="modal-product-image"><img src={photo(product.image, 1000)} alt={product.alt || product.name}/><span className="modal-image-label">VEXLO / {String(product.id).padStart(2, '0')}</span></div><div className="modal-product-info"><span className="eyebrow">{product.category.toUpperCase()} / {String(product.id).padStart(2, '0')}</span><h2>{product.name}</h2><p className="modal-price">{money(product.pricePaise)}</p><p className="modal-description">{product.description}</p><span className="size-heading">SELECT SIZE <span>SIZE GUIDE ↗</span></span><div className="size-picker">{product.sizes.map(size => <button type="button" disabled={size.stock < 1} className={selectedSize?.id === size.id ? 'selected' : ''} onClick={() => setSelectedSize(size)} key={size.id}>{size.size}</button>)}</div><button className="add-to-bag" onClick={addItem}>ADD TO BAG <span>{money(product.pricePaise)}</span><b>↗</b></button><div className="modal-detail-list"><div><span>01</span> DESIGNED FOR EVERYDAY WEAR</div><div><span>02</span> INDIA PRICING, SHOWN IN INR</div><div><span>03</span> STOCK UPDATED FROM THE STORE</div></div></div></>}</dialog>

    <dialog className="search-modal" ref={searchDialog} onClose={() => setSearchOpen(false)} onClick={event => { if (event.target === searchDialog.current) closeSearch(); }}><div className="search-modal-head"><span className="eyebrow">{savedOnly ? 'YOUR SAVED PIECES' : 'FIND YOUR NEXT FAVORITE'}</span><button className="close-control" onClick={closeSearch} aria-label="Close search">×</button></div><div className="search-box"><Icon type="search"/><input type="search" placeholder="Search tees, hoodies..." autoComplete="off" value={query} onChange={event => setQuery(event.target.value)}/><kbd>ESC</kbd></div>{!savedOnly && <div className="search-suggestions"><span>TRY SEARCHING</span>{['oversized tee', 'hoodie', 'sweatshirt'].map(term => <button key={term} onClick={() => setQuery(term)}>{term.toUpperCase()}</button>)}</div>}<div className="search-results">{searchResults.map(item => <button className="search-hit" key={item.id} onClick={() => selectSearchProduct(item)}><img src={photo(item.image, 120)} alt=""/><span><strong>{item.name}</strong><small>{item.category.toUpperCase()} · {money(item.pricePaise)}</small></span></button>)}{searchResults.length === 0 && <div className="empty-result">{savedOnly ? 'No saved pieces yet. Tap a heart to keep something close.' : 'Nothing found. Try a different search.'}</div>}</div></dialog>

    {authOpen && <div className="auth-overlay" role="presentation" onMouseDown={event => event.target === event.currentTarget && setAuthOpen(false)}><section className="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title"><button className="close-control" onClick={() => setAuthOpen(false)} aria-label="Close account window">×</button><span className="eyebrow">VEXLO ACCOUNT</span><h2 id="auth-title">{user ? `Welcome, ${user.name}` : authMode === 'verify' ? 'Check your inbox.' : authMode === 'register' ? 'Create your account.' : 'Good to have you.'}</h2>{user ? <><p>Signed in as {user.email}</p>{user.isAdmin && <a className="admin-entry-link" href={`${import.meta.env.BASE_URL}admin`}>OPEN PRODUCT STUDIO ↗</a>}<button className="checkout-button" onClick={signOut}>SIGN OUT</button></> : <><p>{authMode === 'verify' ? `Enter the six-digit code we sent to ${authForm.email}. It expires in 10 minutes.` : authMode === 'register' ? 'Join VEXLO to keep your bag and saved pieces.' : 'Sign in to access your bag and saved pieces.'}</p><form className="auth-form" onSubmit={submitAuth}>{authMode === 'register' && <label>YOUR NAME<input autoComplete="name" required maxLength="100" value={authForm.name} onChange={event => setAuthForm({ ...authForm, name: event.target.value })}/></label>}{authMode !== 'verify' ? <><label>EMAIL ADDRESS<input type="email" autoComplete="email" required value={authForm.email} onChange={event => setAuthForm({ ...authForm, email: event.target.value })}/></label><label>PASSWORD<input type="password" autoComplete={authMode === 'register' ? 'new-password' : 'current-password'} minLength="8" required value={authForm.password} onChange={event => setAuthForm({ ...authForm, password: event.target.value })}/></label></> : <><label>EMAIL ADDRESS<input type="email" autoComplete="email" required value={authForm.email} onChange={event => setAuthForm({ ...authForm, email: event.target.value })}/></label><label>VERIFICATION CODE<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength="6" required value={verificationCode} onChange={event => setVerificationCode(event.target.value.replace(/\D/g, '').slice(0, 6))}/></label></>}<button className="checkout-button" type="submit" disabled={authBusy}>{authBusy ? 'PLEASE WAIT…' : authMode === 'verify' ? 'VERIFY EMAIL' : authMode === 'register' ? 'CREATE ACCOUNT' : 'SIGN IN'} <span>↗</span></button></form>{authMode === 'verify' ? <div className="auth-verification-actions"><button className="auth-switch" onClick={resendVerification} disabled={authBusy}>Resend code</button><button className="auth-switch" onClick={() => { setAuthMode('register'); setVerificationCode(''); }}>Change email</button></div> : <button className="auth-switch" onClick={() => { setAuthMode(authMode === 'register' ? 'login' : 'register'); setAuthForm({ name: '', email: authForm.email, password: '' }); }}>{authMode === 'register' ? 'Already have an account? Sign in' : 'New to VEXLO? Create an account'}</button>}</>}</section></div>}
    <div className={`toast ${toastMessage ? 'show' : ''}`} role="status" aria-live="polite">{toastMessage}</div>
  </>;
}

export default App;
