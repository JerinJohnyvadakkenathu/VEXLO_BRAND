# VEXLO Apparel storefront

The VEXLO storefront is built with React and Vite. It currently features menswear essentials: T-shirts, hoodies, sweatshirts, and long-sleeve tops.

## Run locally

Install Node.js 18 or newer, then run:

```sh
npm install
npm run dev
```

Open the local address Vite prints in the terminal. To make a production build, run `npm run build`; the finished site is written to `dist/`.

The cart, saved pieces, and newsletter form currently use this browser's local storage. Checkout, accounts, inventory, and newsletter delivery still need backend integration.

## GitHub Pages

Pushing to `main` builds the React app and deploys it to GitHub Pages using the workflow in `.github/workflows/deploy.yml`. The Vite base path is configured for this repository's `/VEXLO_BRAND/` URL.
