import { useEffect, useState } from 'react';
import brandLogo from '../assets/vexlo-apparel-logo.png';
import './Admin.css';

const configuredApiBase = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const API_BASE = configuredApiBase.endsWith('/api') ? configuredApiBase : `${configuredApiBase}/api`;
const API_ORIGIN = API_BASE.startsWith('http') ? new URL(API_BASE).origin : '';
const imageSource = image => image?.startsWith('/uploads/') ? `${API_ORIGIN}${image}` : image;

async function adminApi(path, options = {}) {
  const headers = { ...options.headers };
  if (options.body && !(options.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  const response = await fetch(`${API_BASE}${path}`, { credentials: 'include', ...options, headers });
  const body = response.status === 204 ? null : await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(body?.error || 'Could not complete that request.'), { status: response.status });
  return body;
}

const blankForm = () => ({ slug: '', name: '', category: 'T-shirts', type: '', description: '', price: '', tag: 'FIRST DROP', isNew: true, image: '', alt: '', colors: '', isActive: false, sizes: [{ size: 'S', sku: '', stock: 0 }, { size: 'M', sku: '', stock: 0 }, { size: 'L', sku: '', stock: 0 }, { size: 'XL', sku: '', stock: 0 }] });
const inr = paise => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(paise / 100);

export default function Admin() {
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [finance, setFinance] = useState({ orderCount: 0, paidOrders: 0, pendingOrders: 0, paidTotalPaise: 0 });
  const [ready, setReady] = useState(false);
  const [denied, setDenied] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blankForm);
  const [busy, setBusy] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [notice, setNotice] = useState('');

  async function loadProducts() {
    try {
      const response = await adminApi('/admin/products');
      setProducts(response.products || []);
      const [customerResponse, financeResponse] = await Promise.all([adminApi('/admin/users'), adminApi('/admin/finance')]);
      setCustomers(customerResponse.users || []);
      setFinance(financeResponse);
    } catch {
      // Fail closed: don't render admin controls if access can't be confirmed.
      setDenied(true);
    } finally { setReady(true); }
  }
  useEffect(() => { loadProducts(); }, []);

  function startNew() { setEditing(null); setForm(blankForm()); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  function startEdit(product) {
    setEditing(product.id);
    setForm({ slug: product.slug, name: product.name, category: product.category, type: product.type || '', description: product.description || '', price: (product.pricePaise / 100).toFixed(2), tag: product.tag || '', isNew: product.isNew, image: product.image || '', alt: product.alt || '', colors: (product.colors || []).join(', '), isActive: product.isActive, sizes: product.sizes.length ? product.sizes.map(item => ({ size: item.size, sku: item.sku || '', stock: item.stock })) : [{ size: 'S', sku: '', stock: 0 }] });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function update(name, value) { setForm(current => ({ ...current, [name]: value })); }
  function updateSize(index, name, value) { setForm(current => ({ ...current, sizes: current.sizes.map((row, rowIndex) => rowIndex === index ? { ...row, [name]: value } : row) })); }
  function addSize() { setForm(current => ({ ...current, sizes: [...current.sizes, { size: '', sku: '', stock: 0 }] })); }
  function removeSize(index) { setForm(current => ({ ...current, sizes: current.sizes.filter((_, rowIndex) => rowIndex !== index) })); }

  async function uploadImage(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setImageBusy(true);
    const data = new FormData(); data.append('image', file);
    try { const result = await adminApi('/admin/images', { method: 'POST', body: data }); update('image', result.url); setNotice('Image uploaded. Save the product to keep it.'); }
    catch (error) { setNotice(error.message); }
    finally { setImageBusy(false); event.target.value = ''; }
  }

  async function saveProduct(event) {
    event.preventDefault(); setBusy(true);
    const payload = { ...form, pricePaise: Math.round(Number(form.price) * 100), colors: form.colors.split(',').map(color => color.trim()).filter(Boolean), sizes: form.sizes.map(item => ({ ...item, stock: Number(item.stock) })) };
    delete payload.price;
    try {
      await adminApi(editing ? `/admin/products/${editing}` : '/admin/products', { method: editing ? 'PUT' : 'POST', body: JSON.stringify(payload) });
      setNotice(editing ? 'Product updated.' : 'Product created.'); startNew(); await loadProducts();
    } catch (error) { setNotice(error.message); }
    finally { setBusy(false); }
  }

  async function archiveProduct(product) {
    if (!window.confirm(`Archive “${product.name}”? It will be hidden from the shop.`)) return;
    try { await adminApi(`/admin/products/${product.id}`, { method: 'DELETE' }); setNotice('Product archived.'); await loadProducts(); }
    catch (error) { setNotice(error.message); }
  }

  async function setCustomerSuspended(customer) {
    try {
      await adminApi(`/admin/users/${customer.id}`, { method: 'PATCH', body: JSON.stringify({ suspended: !customer.isSuspended }) });
      setCustomers(current => current.map(item => item.id === customer.id ? { ...item, isSuspended: !item.isSuspended } : item));
      setNotice(customer.isSuspended ? 'Customer account restored.' : 'Customer sessions revoked and account suspended.');
    } catch (error) { setNotice(error.message); }
  }

  if (!ready) return <div className="admin-gate">Checking access…</div>;
  if (denied) return <main className="admin-gate"><img src={brandLogo} alt="VEXLO"/><span>404 / PAGE NOT FOUND</span><h1>This page isn’t available.</h1><p>Return to the VEXLO storefront.</p><a href={import.meta.env.BASE_URL}>BACK TO VEXLO ↗</a></main>;

  return <main className="admin-shell">
    <header className="admin-topbar"><a href={import.meta.env.BASE_URL} aria-label="Back to storefront"><img src={brandLogo} alt="VEXLO Apparel"/></a><div><span>PRIVATE WORKSPACE</span><a href={import.meta.env.BASE_URL}>VIEW STOREFRONT ↗</a></div></header>
    <div className="admin-content">
      <div className="admin-heading"><div><span className="admin-kicker">VEXLO / MERCHANDISE</span><h1>Product <em>studio.</em></h1><p>Manage your first collection, product details, and size stock.</p></div><div className="admin-total"><b>{String(products.length).padStart(2, '0')}</b><span>PRODUCTS</span></div></div>
      <section className="admin-finance"><div><span>ORDERS</span><b>{finance.orderCount}</b></div><div><span>AWAITING PAYMENT</span><b>{finance.pendingOrders}</b></div><div><span>PAID ORDERS</span><b>{finance.paidOrders}</b></div><div><span>PAID TOTAL</span><b>{inr(finance.paidTotalPaise)}</b></div><small>Totals update from recorded orders. Online payments are not connected yet.</small></section>
      {notice && <div className="admin-notice" role="status">{notice}<button type="button" onClick={() => setNotice('')}>×</button></div>}
      <section className="admin-editor"><div className="admin-section-head"><div><span className="admin-kicker">{editing ? 'EDIT PRODUCT' : 'NEW PRODUCT'}</span><h2>{editing ? 'Refine the details.' : 'Add a new piece.'}</h2></div>{editing && <button className="admin-text-button" type="button" onClick={startNew}>CANCEL EDITING</button>}</div>
        <form onSubmit={saveProduct}>
          <div className="admin-form-grid">
            <label>PRODUCT NAME<input required maxLength="180" value={form.name} onChange={e => update('name', e.target.value)}/></label>
            <label>PRODUCT URL SLUG<input required pattern="[a-zA-Z0-9-]+" maxLength="120" placeholder="heavyweight-tee" value={form.slug} onChange={e => update('slug', e.target.value)}/></label>
            <label>CATEGORY<select value={form.category} onChange={e => update('category', e.target.value)}>{['T-shirts', 'Hoodies', 'Sweatshirts', 'Long sleeves'].map(category => <option key={category}>{category}</option>)}</select></label>
            <label>FABRIC / FIT<input maxLength="180" placeholder="240 GSM cotton · Washed black" value={form.type} onChange={e => update('type', e.target.value)}/></label>
            <label>PRICE IN RUPEES<input required type="number" min="0.01" step="0.01" value={form.price} onChange={e => update('price', e.target.value)}/></label>
            <label>BADGE<input maxLength="40" placeholder="FIRST DROP" value={form.tag} onChange={e => update('tag', e.target.value)}/></label>
            <label className="admin-full">DESCRIPTION<textarea rows="3" value={form.description} onChange={e => update('description', e.target.value)}/></label>
            <label className="admin-full">PRODUCT IMAGE<input type="url" placeholder="https://… or upload below" value={form.image.startsWith('/uploads/') ? '' : form.image} onChange={e => update('image', e.target.value)}/><span className="admin-help">Upload a JPG, PNG, or WebP image (up to 8 MB), or paste an HTTPS image URL.</span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadImage} disabled={imageBusy}/>{imageBusy && <span className="admin-help">Uploading…</span>}{form.image && <img className="admin-image-preview" src={imageSource(form.image)} alt="Product preview"/>}</label>
            <label className="admin-full">IMAGE DESCRIPTION<input maxLength="250" value={form.alt} onChange={e => update('alt', e.target.value)}/></label>
            <label className="admin-full">COLORS<input placeholder="black, espresso" value={form.colors} onChange={e => update('colors', e.target.value)}/><span className="admin-help">Separate colors with commas.</span></label>
          </div>
          <div className="admin-size-head"><div><span className="admin-kicker">SIZE & STOCK</span><p>Set how many units you have for each size.</p></div><button type="button" className="admin-text-button" onClick={addSize}>＋ ADD SIZE</button></div>
          <div className="admin-size-rows">{form.sizes.map((item, index) => <div className="admin-size-row" key={index}><label>SIZE<input required maxLength="12" placeholder="M" value={item.size} onChange={e => updateSize(index, 'size', e.target.value)}/></label><label>SKU <span className="admin-optional">OPTIONAL</span><input maxLength="80" placeholder="VXL-TEE-M" value={item.sku} onChange={e => updateSize(index, 'sku', e.target.value)}/></label><label>STOCK<input required type="number" min="0" step="1" value={item.stock} onChange={e => updateSize(index, 'stock', e.target.value)}/></label><button type="button" className="admin-remove-size" onClick={() => removeSize(index)} aria-label="Remove size">×</button></div>)}</div>
          <div className="admin-publish-options"><label><input type="checkbox" checked={form.isNew} onChange={e => update('isNew', e.target.checked)}/> Mark as new</label><label><input type="checkbox" checked={form.isActive} onChange={e => update('isActive', e.target.checked)}/> Show on storefront</label></div>
          <button className="admin-save" type="submit" disabled={busy || imageBusy}>{busy ? 'SAVING…' : editing ? 'SAVE PRODUCT' : 'CREATE PRODUCT'} <span>↗</span></button>
        </form>
      </section>
      <section className="admin-inventory"><div className="admin-section-head"><div><span className="admin-kicker">CUSTOMER ACCOUNTS</span><h2>Customer management.</h2></div><span className="admin-total">{customers.length} USERS</span></div>
        {customers.length ? <div className="admin-product-list">{customers.map(customer => <article className="admin-product-row" key={customer.id}><div className="admin-product-title"><strong>{customer.name}</strong><span>{customer.email} · {customer.orderCount} paid orders · {inr(customer.totalSpentPaise)}</span></div><span className={`admin-status ${!customer.isSuspended ? 'published' : ''}`}>{customer.isSuspended ? 'SUSPENDED' : 'ACTIVE'}</span><div className="admin-row-actions"><button type="button" onClick={() => setCustomerSuspended(customer)}>{customer.isSuspended ? 'RESTORE' : 'SUSPEND'}</button></div></article>)}</div> : <div className="admin-empty">No customer accounts yet.</div>}
      </section>
      <section className="admin-inventory"><div className="admin-section-head"><div><span className="admin-kicker">CURRENT CATALOG</span><h2>Your products.</h2></div><button type="button" className="admin-text-button" onClick={startNew}>＋ ADD PRODUCT</button></div>
        {products.length ? <div className="admin-product-list">{products.map(item => <article className="admin-product-row" key={item.id}><div className="admin-product-thumb">{item.image && <img src={imageSource(item.image)} alt=""/>}</div><div className="admin-product-title"><strong>{item.name}</strong><span>{item.category} · {inr(item.pricePaise)}</span></div><div className="admin-product-stock">{item.sizes.map(size => <span key={size.id}>{size.size} <b>{size.stock}</b></span>)}</div><span className={`admin-status ${item.isActive ? 'published' : ''}`}>{item.isActive ? 'LIVE' : 'DRAFT'}</span><div className="admin-row-actions"><button type="button" onClick={() => startEdit(item)}>EDIT</button><button type="button" onClick={() => archiveProduct(item)} disabled={!item.isActive}>ARCHIVE</button></div></article>)}</div> : <div className="admin-empty">Your product list is empty. Add your first piece above.</div>}
      </section>
      <footer className="admin-footer">VEXLO APPAREL <span>PRIVATE PRODUCT MANAGEMENT</span></footer>
    </div>
  </main>;
}
