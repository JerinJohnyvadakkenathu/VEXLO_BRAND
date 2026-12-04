# VEXLO Apparel storefront

VEXLO is a React storefront for menswear. Product listings, account registration and login, saved pieces, the cart, and newsletter signups use the Go API and PostgreSQL. Prices are stored in paise and shown as Indian rupees. The catalog starts empty so no placeholder prices are shown as real products.

## Run locally

Use Node.js 18 or newer and Go 1.24 or newer. PostgreSQL should be running and `backend/.env` should contain the local connection settings. Keep that file private; it is excluded from Git.

Start the API in one terminal:

```sh
cd backend
go run .
```

The API creates the required tables on first startup. Start the storefront in another terminal from the project folder:

```sh
npm install
npm run dev
```

Open the local address Vite prints. Its `/api` requests are proxied to the Go service on port 8080. `GET /api/health` reports whether PostgreSQL is reachable.

## Add a product

Use `psql -U postgres -d vexlo_store` and insert the product with its real launch price in paise (₹1 = 100 paise). Keep it inactive until its details and sizes are ready. Replace the example values; this does not create a demo item:

```sql
INSERT INTO products
  (slug, name, category, type, description, price_paise, tag, is_new, image, alt, colors, is_active, created_at, updated_at)
VALUES
  ('replace-with-product-slug', 'Replace with product name', 'T-shirts', 'Fabric and fit', 'Product description', 0, 'FIRST DROP', true, 'https://your-image-url', 'Image description', '["black"]'::jsonb, false, NOW(), NOW())
RETURNING id;
```

Use the returned `id` to add one row per size. Set stock to the number of units available, and update the product price and `is_active` after replacing the example values:

```sql
INSERT INTO product_variants (product_id, size, sku, stock, created_at, updated_at)
VALUES (PRODUCT_ID, 'M', 'YOUR-SKU-M', 0, NOW(), NOW());
```

Only active products appear in the shop. Categories control the shop filters, such as `T-shirts`, `Hoodies`, or `Sweatshirts`. Product images can be a full image URL.

## Private product studio

1. Create your customer account from the storefront.
2. In PowerShell, open the database with `psql -U postgres -d vexlo_store`.
3. Privately grant your account admin access (use the email you registered with):

   ```sql
   UPDATE users SET is_admin = TRUE WHERE email = 'your-email@example.com';
   ```

4. Sign out and back in, then open the account menu and choose **Open Product Studio**. The page is at `/VEXLO_BRAND/admin` in local Vite and `/admin` when hosted at a domain root.

Only accounts explicitly marked as admins in the database can load the catalog manager or use its API. Other visitors see a not-found page, and customer registration never grants admin access. The studio lets you create/edit product details and size stock, publish or draft products, archive them, and upload JPG, PNG, or WebP images up to 8 MB. Local uploads are stored under `backend/uploads/` and are excluded from Git. Keep that folder on persistent storage when hosting, or set `UPLOAD_DIR` to a persistent folder.

The admin area also lists customer accounts and paid-order totals, and lets you suspend or restore a customer. Sign-in is limited to five failed attempts per client IP in a 15-minute window. This in-memory limit is a basic local safeguard; production should add a shared rate limiter when running multiple API instances.

## Social links

Copy `.env.example` to `.env.local` and add the real Instagram, Facebook, or YouTube profile URLs. Vite reads these when it starts; only configured links are shown in the storefront footer. `.env.local` is ignored by Git.

## API scope

The current backend supports products and size stock, email-verified account registration and login, cookie sessions, saved pieces, the cart, and newsletter signups. Passwords and verification codes are hashed, and session tokens are stored as hashes. Online payment, shipping calculation, and order processing need to be connected when those providers and policies are chosen.

GitHub Pages can host the static frontend but not this Go API. The functional shop needs the API and site deployed together behind a server that routes `/api` requests to Go.

## Email verification

New accounts receive a six-digit email code that expires after 10 minutes. Configure `backend/.env` with an SMTP host, port, username, password, and sender before restarting the Go API. For Gmail, enable 2-Step Verification and use a Gmail App Password as `SMTP_PASSWORD`; do not use your regular account password. The configured `ADMIN_EMAIL` receives admin access only after registering and verifying that address. Local accounts and data were cleared for the fresh signup flow.
