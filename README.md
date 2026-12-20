# Fringe Benefits

Find the Edinburgh Festival Fringe shows that are selling out fastest, in the genres you like, on the days you're there.

Live at <https://mco.dev/fb/>. This is a prototype. It runs on made-up demo data until it has a permitted source of sold-out information (see below).

## How it works

Static HTML, CSS and JavaScript modules, with no build step.

- `score.js`: the heat score (0–100) for a show as of a given moment, its verdict for your trip (book now, seats on your dates, sold out on your dates) and the reasons behind it. Signals, in order of weight:
  - the share of dates sold out, weighted by room size and shrunk towards a prior, so a show with only a few dates needs more evidence;
  - how far ahead dates sell out;
  - momentum: dates that sold out in the last three days;
  - extra dates added during the run;
  - the act moving to a bigger room since its last Fringe.
- `app.js`: genre, trip and search filters, sorting and the cards. Each card has a strip with one cell per festival day: sold out, on sale, your trip, extra dates.
- `languages/`: all the text, in English, French, Spanish and German. `i18n.js` puts it on the page.
- `build/check-i18n.mjs`: finds missing or mismatched translations. Run it after changing any text.
- `data/demo.json`: a simulated Fringe with 720 made-up shows, built by `node build/demo.mjs`. Every show has a hidden level of demand. Demand builds towards each performance, with more at weekends, late in the run and after reviews. A date sells out when demand passes the room's capacity. The demo has an "as of" slider, so you can watch sales from on-sale day in June to the last night.
- `sw.js`: a network-first service worker that caches the app and the demo data, so it installs and opens offline. Bump `VERSION` whenever a cached file changes.
- `build/fetch.mjs`: pulls real listings from the [Edinburgh Festivals Listings API](https://api.edinburghfestivalcity.com) into `data/listings.json`, in the same shape. It signs requests with HMAC-SHA1. It records room capacity and the act's room size the year before, and marks performances that appear after a show was first listed as extra dates. Once that file exists, Settings → Data offers it.

```bash
FRINGE_KEY=… FRINGE_SECRET=… node build/fetch.mjs --festival demofringe
```

Live Fringe data needs a key approved for Fringe access. `demofringe` is the API's randomised test data.

## What's missing: sold-out data

The listings API doesn't say which dates are sold out, and the edfringe.com terms of use don't allow automated collection without written consent. `soldAt` in `listings.json` stays empty until there's a permitted source. That could be a feed from the Fringe, or a light, permitted poller that records when each performance is first seen sold out. Without it, real listings are scored only on extra dates and room upgrades.

Icons are rendered from `icons/icon.svg` and `build/icons/full-bleed.svg` with `bash build/icons/render.sh`.

## Tests

```bash
node --test test/*.test.mjs
```

Not an official Fringe app. Listings data provided courtesy of the Edinburgh Festivals Listings API.

## License

Code by Marc Cohen is licensed under the [Apache License 2.0](LICENSE). If you
redistribute it or build on it, keep the [NOTICE](NOTICE) file with your copy, as the
license requires. I'd also appreciate a credit in your README and on any website or app
you make from it, such as: *Based on [Fringe Benefits](https://github.com/mco-gh/fb) by Marc Cohen.*
Third-party code and data keep their own licenses, as noted above and in `vendor/`.

© 2026 Marc Cohen
