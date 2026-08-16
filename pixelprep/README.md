# PixelPrep

A bulk image resizer for people who sell things online. Drop in product
photos, pick the marketplaces you sell on (Etsy, Shopify, Amazon, eBay,
Instagram...), get every required size back at once.

**Everything runs in the browser.** No server, no database, no accounts,
no upload. That's not a limitation — it's the pitch: your photos never
leave your computer, and it's free for you to host forever because there's
nothing running that could go down or cost money per user.

## Files

| File | What it does |
|---|---|
| `index.html` | The page structure and copy |
| `styles.css` | All styling |
| `app.js` | The actual logic — file handling, resizing, licensing, results |
| `zip.js` | A ~150-line hand-written ZIP file writer (no dependency) |
| `generate-keys.js` | Run on your own machine to mint Pro license keys |

Open `index.html` directly in a browser, or serve the folder with any
static file server (`python3 -m http.server`) — there's nothing to build
or install.

## How the free/paid split works

- **Free**: 5 photos per batch, one marketplace size at a time, download
  images one by one.
- **Pro ($9 one-time)**: unlimited photos, all sizes at once, one-click
  ZIP of everything.

Unlocking Pro means typing in a license key. The check happens entirely
in JavaScript (`verifyLicense()` in `app.js`) — it's a checksum, not a
database lookup.

**Be upfront with yourself about what this means:** anyone who opens dev
tools can bypass it. That's true of *any* check that runs in a browser
with no server. For a $9 utility sold to honest people, this is a normal
and common trade-off — the people who'd crack it were never going to pay
you $9. If PixelPrep ever takes off and you want harder enforcement, the
upgrade path is one small serverless function (Cloudflare Worker /
Vercel function) that checks a key against your payment provider's API
and returns yes/no — you'd replace the body of `verifyLicense()` with a
`fetch()` call to it. Nothing else in the file changes.

## Selling it — the actual plan

You don't need a payment integration to start. Use a service that already
handles cards, receipts, and tax for you:

1. **[Gumroad](https://gumroad.com)** or **[Payhip](https://payhip.com)** —
   free to list, they take a cut per sale (Gumroad ~10%, Payhip ~5% on the
   free plan). Create a $9 product called "PixelPrep Pro License".
2. Before listing, generate a batch of real keys on your own machine:
   ```
   node generate-keys.js 100 > keys.txt
   ```
   Keep `keys.txt` private. Each line is a working key.
3. **Cheapest way to start (no automation needed):** when a sale comes in,
   copy the next unused key from `keys.txt` into your reply/delivery email.
   At low volume this is completely fine — it's how most solo makers start.
4. Once you're making a few sales a week and it's annoying to do by hand,
   look at Gumroad's "content" field to auto-deliver the next key from a
   list, or move to the serverless-verification approach above.

### Where to actually find your first customers

Cold traffic to a random tool converts terribly. Go to where the people
who already have this problem hang out and are already asking about it:

- Reddit: r/EtsySellers, r/shopify, r/FulfillmentByAmazon, r/eBay — search
  for people complaining about resizing photos before you post; reply to
  those threads first, don't just drop a link.
- Etsy/Shopify seller Facebook groups.
- A short before/after demo video (drag in 10 photos, all sizes pop out)
  posted to TikTok/Reels/YouTube Shorts — this kind of tool is very
  screen-recording-friendly.

### Pricing sanity check

$9 once is deliberately low-friction — it's an impulse buy, not a
considered purchase. If people start asking for more sizes, batch presets
for their own brand, or background removal, that's your signal for a v2
at a higher price, not a reason to raise this one retroactively.

## What to change first

- `PRESETS` at the top of `app.js` — verify the exact pixel dimensions
  against each marketplace's current seller docs before you promote this.
  Marketplaces change these numbers over time; a wrong size is the
  fastest way to lose a customer's trust.
- `buyLink` in `index.html` — point it at your actual Gumroad/Payhip page
  once it exists (currently `#`).
- The Pro price shown in the copy, if you change it from $9.
