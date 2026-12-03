import { useEffect, useMemo, useRef, useState } from 'react';
import brandLogo from '../assets/vexlo-apparel-logo.png';

const products = [
  { id: '01', name: 'The Heavyweight Tee', category: 'T-shirts', type: '280 GSM cotton · Washed black', price: 48, tag: 'FIRST DROP', isNew: true, image: 'photo-1583743814966-8936f5b7be1a', alt: 'Men’s heavyweight black T-shirt', colors: ['black', 'espresso'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], description: 'A confident everyday tee in substantial 280 GSM cotton. A relaxed shoulder, considered drape, and a washed finish that gets better with wear.' },
  { id: '02', name: 'The Essential Tee', category: 'T-shirts', type: '240 GSM cotton · Natural', price: 44, tag: 'FIRST DROP', isNew: true, image: 'photo-1521572163474-6864f9cf17ab', alt: 'Men’s premium cotton T-shirt in natural white', colors: ['cream', 'grey'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], description: 'Clean lines and premium midweight cotton. The one that works on its own or under everything else.' },
  { id: '03', name: 'The Everyday Hoodie', category: 'Hoodies', type: 'Brushed fleece · Deep olive', price: 98, tag: 'FIRST DROP', isNew: true, image: 'photo-1556821840-3a63f95609a7', alt: 'Men’s relaxed fit everyday hoodie', colors: ['olive', 'black'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], description: 'A soft, substantial fleece hoodie with an easy shape and a double-layer hood. Built for early starts and late finishes.' },
  { id: '04', name: 'The Studio Zip Hoodie', category: 'Hoodies', type: 'Heavyweight fleece · Charcoal', price: 112, tag: 'JUST ADDED', isNew: true, image: 'photo-1523398002811-999ca8dec234', alt: 'Men’s charcoal streetwear layers', colors: ['grey', 'black'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], description: 'A considered zip-through layer with a relaxed fit and tactile heavyweight fleece. Made to keep close, season after season.' },
  { id: '05', name: 'The Form Crewneck', category: 'Sweatshirts', type: 'Loopback cotton · Oat', price: 86, tag: 'CORE PIECE', isNew: false, image: 'photo-1578681994506-b8f463449011', alt: 'Men’s neutral everyday sweatshirt', colors: ['cream', 'brown'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], description: 'A clean crew neck in soft loopback cotton. Quiet detail, easy weight, and a shape that always feels right.' },
  { id: '06', name: 'The Longline Tee', category: 'Long sleeves', type: 'Rib cotton jersey · Stone', price: 58, tag: 'CORE PIECE', isNew: false, image: 'photo-1503341504253-dff4815485f1', alt: 'Men’s relaxed cotton long sleeve tee', colors: ['grey', 'cream'], sizes: ['S', 'M', 'L', 'XL', 'XXL'], description: 'A long-sleeved everyday layer in soft rib cotton. Designed to work alone or beneath your favorite hoodie.' },
];

const filters = [['All', 'All pieces', '06'], ['New in', 'New in', '04'], ['T-shirts', 'T-shirts', '02'], ['Hoodies', 'Hoodies', '02'], ['Sweatshirts', 'Sweatshirts', '01'], ['Long sleeves', 'Long sleeves', '01']];
const photo = (id, width = 900) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=84`;
const money = amount => `$${Number(amount).toFixed(0)}`;

function readStorage(key, fallback) {
  try { const value = JSON.parse(localStorage.getItem(key)); return value ?? fallback; }
  catch { return fallback; }
}

function Icon({ type }) {
  if (type === 'search') return <svg viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.2 4.2"/></svg>;
  if (type === 'heart') return <svg viewBox="0 0 24 24"><path d="M20.5 8.8c0 4.2-8.5 10-8.5 10s-8.5-5.8-8.5-10a4.4 4.4 0 0 1 8.5-1.5 4.4 4.4 0 0 1 8.5 1.5Z"/></svg>;
  return <svg viewBox="0 0 24 24"><path d="M5 8h14l1 13H4L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></svg>;
}

function App() {
  const [activeFilter, setActiveFilter] = useState('All');
  const [sort, setSort] = useState('featured');
  const [cart, setCart] = useState(() => readStorage('vexlo-cart', []).filter(item => products.some(product => product.id === item.id && product.sizes.includes(item.size))));
  const [saved, setSaved] = useState(() => readStorage('vexlo-saved', []).filter(id => products.some(product => product.id === id)));
  const [product, setProduct] = useState(null);
  const [selectedSize, setSelectedSize] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const productDialog = useRef(null);
  const searchDialog = useRef(null);
  const toastTimer = useRef(null);

  useEffect(() => { localStorage.setItem('vexlo-cart', JSON.stringify(cart)); }, [cart]);
  useEffect(() => { localStorage.setItem('vexlo-saved', JSON.stringify(saved)); }, [saved]);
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
    document.body.classList.toggle('no-scroll', cartOpen);
    return () => document.body.classList.remove('no-scroll');
  }, [cartOpen]);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const visibleProducts = useMemo(() => {
    const result = products.filter(item => activeFilter === 'All' || (activeFilter === 'New in' ? item.isNew : item.category === activeFilter));
    if (sort === 'low') result.sort((a, b) => a.price - b.price);
    if (sort === 'high') result.sort((a, b) => b.price - a.price);
    if (sort === 'newest') result.sort((a, b) => Number(b.isNew) - Number(a.isNew));
    return result;
  }, [activeFilter, sort]);
  const searchResults = useMemo(() => products.filter(item => (!savedOnly || saved.includes(item.id)) && (!query || `${item.name} ${item.category} ${item.type}`.toLowerCase().includes(query.toLowerCase()))), [query, saved, savedOnly]);
  const cartCount = cart.reduce((total, item) => total + item.quantity, 0);
  const subtotal = cart.reduce((total, item) => total + products.find(entry => entry.id === item.id).price * item.quantity, 0);

  function notify(message) {
    setToastMessage(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMessage(''), 2400);
  }
  function chooseFilter(value) {
    setActiveFilter(value);
    setMenuOpen(false);
    document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function toggleSaved(id) {
    const next = saved.includes(id) ? saved.filter(item => item !== id) : [...saved, id];
    setSaved(next);
    notify(next.includes(id) ? 'Saved for later.' : 'Removed from your saved pieces.');
  }
  function openProduct(item) { setProduct(item); setSelectedSize(''); }
  function addItem() {
    if (!selectedSize || !product) { notify('Choose a size to continue.'); return; }
    setCart(current => {
      const match = current.find(item => item.id === product.id && item.size === selectedSize);
      return match ? current.map(item => item === match ? { ...item, quantity: item.quantity + 1 } : item) : [...current, { id: product.id, size: selectedSize, quantity: 1 }];
    });
    setProduct(null);
    notify(`${product.name} added to your bag.`);
  }
  function changeQuantity(index, amount) {
    setCart(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: item.quantity + amount } : item).filter(item => item.quantity > 0));
  }
  function openSearch(forSaved = false) {
    setSavedOnly(forSaved);
    setQuery('');
    setSearchOpen(true);
  }
  function closeSearch() { setSearchOpen(false); setQuery(''); }
  function subscribe(event) {
    event.preventDefault();
    localStorage.setItem('vexlo-newsletter', newsletterEmail.trim());
    setNewsletterEmail('');
    notify('You’re on the list. Talk soon.');
  }
  function selectSearchProduct(item) { closeSearch(); openProduct(item); }

  return <>
    <svg className="logo-filter-defs" aria-hidden="true"><filter id="logo-paper-removal" colorInterpolationFilters="sRGB"><feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  -.75 -.75 -.75 0 1.85"/></filter></svg>
    <div className="announcement"><span>VEXLO APPAREL &nbsp; / &nbsp; MENSWEAR, CONSIDERED</span><a href="#shop">EXPLORE THE FIRST DROP <b>↗</b></a><span className="announcement-right">COMPLIMENTARY SHIPPING OVER $150</span></div>
    <header className="site-header">
      <button className="mobile-menu icon-control" aria-label="Open menu" onClick={() => setMenuOpen(!menuOpen)}><span></span><span></span></button>
      <a className="brand-logo-link" href="#top" aria-label="VEXLO Apparel home"><span className="logo-crop header-logo"><img src={brandLogo} alt="VEXLO Apparel logo" /></span></a>
      <nav className={`main-nav ${menuOpen ? 'open' : ''}`} aria-label="Main navigation"><a href="#shop" onClick={() => chooseFilter('All')}>Shop all</a><a href="#shop" onClick={() => chooseFilter('T-shirts')}>T-shirts</a><a href="#shop" onClick={() => chooseFilter('Hoodies')}>Hoodies <span className="nav-new">NEW</span></a><a href="#shop" onClick={() => chooseFilter('Sweatshirts')}>Sweatshirts</a><a href="#story" onClick={() => setMenuOpen(false)}>Our story</a></nav>
      <div className="header-actions"><button className="icon-control search-trigger" aria-label="Search" onClick={() => openSearch()}><Icon type="search"/><span className="action-label">Search</span></button><button className="icon-control saved-trigger" aria-label="Saved items" onClick={() => openSearch(true)}><Icon type="heart"/><span className="action-label">Saved</span>{saved.length > 0 && <i className="action-count">{saved.length}</i>}</button><button className="icon-control bag-trigger" aria-label="Open shopping bag" onClick={() => setCartOpen(true)}><Icon type="bag"/><span className="action-label">Bag</span><i className="bag-count">{cartCount}</i></button></div>
    </header>

    <main id="top">
      <section className="hero" aria-label="VEXLO menswear campaign">
        <img className="hero-image" src="https://images.unsplash.com/photo-1523398002811-999ca8dec234?auto=format&fit=crop&w=2200&q=88" alt="Men’s streetwear layered in deep neutral tones" />
        <div className="hero-grain"></div><div className="hero-index"><span>VEXLO APPAREL &nbsp; / &nbsp; DROP 01</span><span>MADE FOR MEN. MADE TO BE WORN.</span></div>
        <div className="hero-copy"><span className="eyebrow light">A STUDY IN EVERYDAY DRESS</span><h1>GOOD<br/>CLOTHES.<br/><em>NO NOISE.</em></h1><p>Considered essentials for men. Made to earn their place in your everyday.</p><a className="button button-acid" href="#shop">DISCOVER THE COLLECTION <span>↗</span></a></div>
        <div className="hero-foot"><span>VEXLO APPAREL — MENSWEAR, CONSIDERED.</span><a href="#story">OUR POINT OF VIEW <span>↓</span></a><span className="hero-pagination"><b>01</b> / 01</span></div><span className="hero-side-note">VEXLO APPAREL — FIRST COLLECTION</span>
      </section>
      <section className="ticker" aria-label="Brand statement"><div className="ticker-track"><span>MADE FOR MEN</span><i>✦</i><span>BUILT FOR EVERY DAY</span><i>✦</i><span>LESS, BUT BETTER</span><i>✦</i><span>MADE FOR MEN</span><i>✦</i><span>BUILT FOR EVERY DAY</span><i>✦</i><span>LESS, BUT BETTER</span></div></section>
      <section className="shop-section" id="shop">
        <div className="section-heading"><div><span className="eyebrow">01 / THE FIRST COLLECTION</span><h2>Everyday <em>essentials.</em></h2></div><button className="underlink" onClick={() => setActiveFilter('All')}>VIEW ALL <span>↗</span></button></div>
        <div className="shop-toolbar"><div className="filter-list" role="group" aria-label="Filter menswear">{filters.map(([value, label, count]) => <button key={value} className={`filter-chip ${activeFilter === value ? 'active' : ''}`} onClick={() => setActiveFilter(value)}>{label} <span>{count}</span></button>)}</div><label className="sort-control"><span>SORT</span><select aria-label="Sort products" value={sort} onChange={event => setSort(event.target.value)}><option value="featured">Featured</option><option value="newest">Newest</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select><span className="select-caret">⌄</span></label></div>
        <div className="product-grid" aria-live="polite">{visibleProducts.map(item => <article className="product-card" key={item.id}><div className="product-visual" role="button" tabIndex="0" onClick={() => openProduct(item)} onKeyDown={event => event.key === 'Enter' && openProduct(item)}><img src={photo(item.image)} alt={item.alt} loading="lazy"/><span className={`product-badge ${item.tag === 'CORE PIECE' ? 'sold' : ''}`}>{item.tag}</span><button className={`favorite-button ${saved.includes(item.id) ? 'is-saved' : ''}`} onClick={event => { event.stopPropagation(); toggleSaved(item.id); }} aria-label={`${saved.includes(item.id) ? 'Remove from' : 'Add to'} saved pieces`}><Icon type="heart"/></button><button className="quick-add" onClick={event => { event.stopPropagation(); openProduct(item); }}><span>CHOOSE YOUR SIZE</span><span>＋</span></button></div><div className="product-info"><span className="product-name">{item.name}</span><span className="product-price">{money(item.price)}</span><span className="product-type">{item.type}</span><span className="swatches">{item.colors.map(color => <i className={`swatch ${color}`} title={color} key={color}/>)}</span></div></article>)}</div>
        <div className="shop-bottom"><span>{String(visibleProducts.length).padStart(2, '0')} ESSENTIAL PIECES.</span><button className="button button-dark" onClick={() => { document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); notify('You’re all caught up on this first collection.'); }}>EXPLORE THE COLLECTION <span>↗</span></button><span>01 — {String(visibleProducts.length).padStart(2, '0')}</span></div>
      </section>
      <section className="manifesto" id="story"><div className="manifesto-image"><img src="https://images.unsplash.com/photo-1523398002811-999ca8dec234?auto=format&fit=crop&w=1200&q=85" alt="A look from the VEXLO menswear collection" loading="lazy"/><span>STUDY 02 / THE EVERYDAY UNIFORM</span></div><div className="manifesto-copy"><span className="eyebrow">02 / OUR POINT OF VIEW</span><h2>Wear well.<br/><em>Live well.</em></h2><p>We make menswear that feels considered, wears easily, and stays in rotation. A focused first collection of tees, hoodies, and everyday layers. Nothing extra. Nothing to prove.</p><a className="underlink" href="#newsletter">STAY CLOSE TO VEXLO <span>↗</span></a><div className="manifesto-note"><span>VEXLO APPAREL<br/>MADE FOR EVERY DAY.</span><span>V / 2026</span></div></div></section>
      <section className="newsletter" id="newsletter"><div className="newsletter-symbol">V<span>✦</span></div><div className="newsletter-copy"><span className="eyebrow">NOTES FROM VEXLO</span><h2>Stay <em>informed.</em></h2><p>First access to new pieces and the occasional note from us.</p></div><form className="newsletter-form" onSubmit={subscribe}><label htmlFor="email-input">YOUR EMAIL ADDRESS</label><div><input id="email-input" type="email" placeholder="you@example.com" value={newsletterEmail} onChange={event => setNewsletterEmail(event.target.value)} required/><button type="submit" aria-label="Subscribe">↗</button></div><small>OCCASIONAL EMAILS. ALWAYS WORTH OPENING.</small></form></section>
    </main>
    <footer className="site-footer"><a className="brand-logo-link footer-logo-link" href="#top" aria-label="VEXLO Apparel home"><span className="logo-crop footer-logo"><img src={brandLogo} alt="VEXLO Apparel"/></span></a><span className="footer-center">MENSWEAR, CONSIDERED. &nbsp; / &nbsp; VEXLO APPAREL</span><div className="footer-links"><a href="#shop">INSTAGRAM ↗</a><a href="mailto:hello@vexlo.apparel">CONTACT ↗</a><span>© VEXLO 2026</span></div></footer>

    {cartOpen && <><div className="overlay open" onClick={() => setCartOpen(false)}></div><aside className="cart-drawer open" aria-label="Shopping bag"><div className="drawer-head"><div><span className="eyebrow">YOUR SELECTION</span><h2>Shopping bag <span>({cartCount})</span></h2></div><button className="close-control" onClick={() => setCartOpen(false)} aria-label="Close bag">×</button></div><div className="cart-lines">{cart.map((item, index) => { const entry = products.find(productItem => productItem.id === item.id); return <div className="cart-line" key={`${item.id}-${item.size}`}><img src={photo(entry.image, 220)} alt={entry.alt}/><div className="cart-line-info"><strong>{entry.name}</strong><small>{entry.type.split(' · ')[0]}</small><span className="line-size">SIZE / {item.size}</span><div className="quantity-control"><button onClick={() => changeQuantity(index, -1)} aria-label="Decrease quantity">−</button><span>{item.quantity}</span><button onClick={() => changeQuantity(index, 1)} aria-label="Increase quantity">+</button></div></div><div className="cart-line-end"><strong>{money(entry.price * item.quantity)}</strong><button className="remove-line" onClick={() => setCart(current => current.filter((_, row) => row !== index))}>REMOVE</button></div></div>; })}</div>{cartCount === 0 && <div className="cart-empty show"><span className="empty-orbit">V</span><strong>Nothing in here. Yet.</strong><p>Your next favorite is only a few turns away.</p><button className="underlink" onClick={() => setCartOpen(false)}>KEEP EXPLORING ↗</button></div>}{cartCount > 0 && <div className="cart-bottom"><div className="shipping-note">{subtotal < 150 ? <>You’re <strong>{money(150 - subtotal)}</strong> away from complimentary shipping.</> : <strong>You unlocked complimentary shipping.</strong>}</div><div className="shipping-track"><span style={{ width: `${Math.min(100, subtotal / 150 * 100)}%` }}/></div><div className="cart-subtotal"><span>SUBTOTAL</span><strong>{money(subtotal)}</strong></div><p>Taxes and shipping calculated at checkout.</p><button className="checkout-button" onClick={() => notify('Checkout will be connected in the next step.')}>CONTINUE TO CHECKOUT <span>↗</span></button><div className="payment-note">SECURE CHECKOUT &nbsp; · &nbsp; EASY RETURNS</div></div>}</aside></>}

    <dialog className="product-modal" ref={productDialog} onClose={() => setProduct(null)} onClick={event => { if (event.target === productDialog.current) setProduct(null); }}><button className="modal-x" onClick={() => setProduct(null)} aria-label="Close product details">×</button>{product && <><div className="modal-product-image"><img src={photo(product.image, 1000)} alt={product.alt}/><span className="modal-image-label">VEXLO / {product.id}</span></div><div className="modal-product-info"><span className="eyebrow">{product.category.toUpperCase()} / {product.id}</span><h2>{product.name}</h2><p className="modal-price">{money(product.price)}</p><p className="modal-description">{product.description}</p><span className="size-heading">SELECT SIZE <span>SIZE GUIDE ↗</span></span><div className="size-picker">{product.sizes.map(size => <button type="button" className={selectedSize === size ? 'selected' : ''} onClick={() => setSelectedSize(size)} key={size}>{size}</button>)}</div><button className="add-to-bag" onClick={addItem}>ADD TO BAG <span>{money(product.price)}</span><b>↗</b></button><div className="modal-detail-list"><div><span>01</span> DESIGNED FOR EVERYDAY WEAR</div><div><span>02</span> EASY RETURNS WITHIN 30 DAYS</div><div><span>03</span> COMPLIMENTARY SHIPPING OVER $150</div></div></div></>}</dialog>

    <dialog className="search-modal" ref={searchDialog} onClose={() => setSearchOpen(false)} onClick={event => { if (event.target === searchDialog.current) closeSearch(); }}><div className="search-modal-head"><span className="eyebrow">{savedOnly ? 'YOUR SAVED PIECES' : 'FIND YOUR NEXT FAVORITE'}</span><button className="close-control" onClick={closeSearch} aria-label="Close search">×</button></div><div className="search-box"><Icon type="search"/><input type="search" placeholder="Search tees, hoodies..." autoComplete="off" value={query} onChange={event => setQuery(event.target.value)}/><kbd>ESC</kbd></div>{!savedOnly && <div className="search-suggestions"><span>TRY SEARCHING</span>{['oversized tee', 'hoodie', 'sweatshirt'].map(term => <button key={term} onClick={() => setQuery(term)}>{term.toUpperCase()}</button>)}</div>}<div className="search-results">{searchResults.map(item => <button className="search-hit" key={item.id} onClick={() => selectSearchProduct(item)}><img src={photo(item.image, 120)} alt=""/><span><strong>{item.name}</strong><small>{item.category.toUpperCase()} · {money(item.price)}</small></span></button>)}{searchResults.length === 0 && <div className="empty-result">{savedOnly ? 'No saved pieces yet. Tap a heart to keep something close.' : 'Nothing found. Try a different search.'}</div>}</div></dialog>
    <div className={`toast ${toastMessage ? 'show' : ''}`} role="status" aria-live="polite">{toastMessage}</div>
  </>;
}

export default App;
