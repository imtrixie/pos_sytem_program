<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/8950f5b8-7355-460c-803a-6f4a8dbc32b0

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

# POS System

Repository includes the original command-line Python POS and a React/Vite POS web application.

## React web app

**Requirements:** Node.js 20.19+ or 22.12+.

1. Install dependencies with `npm install --legacy-peer-deps` (Vite currently has a peer dependency constraint with the pinned esbuild version).
2. Copy `.env.example` to `.env.local` and configure any required secrets for your environment.
3. Start the development server with `npm run dev`.
4. Create a production build with `npm run build`.

The app uses Firebase configuration in `firebase-applet-config.json`. Review Firestore rules and Firebase project settings before deploying to production.

## Original Python program

`pos_sytem.py` is the original command-line POS system for products, customers, and order totals. Run it with Python 3.
