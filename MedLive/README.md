# MedLive 24/7

MedLive helps people find nearby pharmacies and check whether they are currently open. Pharmacy owners can manage their listings and closures, while admins can review and verify submissions.

## Features

- Search and filter pharmacy listings, including open-now and verified 24/7 filters
- Find nearby pharmacies with browser geolocation and a Leaflet map
- Owner registration, pharmacy management, and temporary closure updates
- Admin review, verification, rejection, and dashboard statistics
- Express API backed by MongoDB

## Requirements

- Node.js 20 or newer
- MongoDB

## Run locally

From this directory:

```sh
npm ci
```

Copy `.env.example` to `.env`, then set `MONGO_URI` and provide random values of at least 32 characters for `JWT_SECRET` and `ADMIN_KEY`. Keep `.env` private.

Start the app:

```sh
npm start
```

Open `http://localhost:5000`.

To load the sample pharmacies, set `SEED_OWNER_PASSWORD` in `.env` to a password of at least 12 characters, then run:

```sh
npm run seed
```

The demo owner email is `owner@medlive.test`; its password is the local `SEED_OWNER_PASSWORD` value.

Run the tests with:

```sh
npm test
```

The API integration test is skipped unless `TEST_URL`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` are configured.
