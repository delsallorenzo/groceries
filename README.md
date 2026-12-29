# Groceries

A shopping list for one person. The whole catalogue is on screen: click a word and it is on the list, click it again and it is off.

![The list on the left, the catalogue on the right](docs/list.png)

- **Several at once**: `milk, eggs x6, tofu`, or paste a list with one product per line. Unknown products join the catalogue.
- **Edit in place**: press Edit, click a word, rewrite it. Empty it to delete the product.
- **Notes**: a bulleted list of its own. Copy puts list and notes on the clipboard.
- **Clear taken, Clear all**: take off what is already bought, or empty the list. Notes and catalogue stay.
- **Pinch on the trackpad**: the words grow from 16 to 40 px and reflow. Lists scroll by whole rows, as in a terminal.
- **Works in a shop with no signal**: changes show at once and are sent when the connection is back. Only creating and deleting products needs the network.
- **The tab icon** is the number of products still to take.

| Pinched | On a phone, dark |
| --- | --- |
| <img src="docs/zoom.png" alt="The catalogue with bigger words" width="560"> | <img src="docs/phone.png" alt="The list on a phone" width="240"> |

The products in the screenshots and in `sample.sql` are invented.

## How it is made

One Cloudflare Worker (`src/worker.js`), one D1 database (`schema.sql`) and plain HTML, CSS and JavaScript (`public/`). No framework, no build step. The list lives in the database, so it is the same on every device; the browser keeps a copy for when there is no connection.

One key opens it. The browser then stays logged in for 400 days.

## Run it on your computer

```sh
npm install
echo "KEY=anything" > .dev.vars
npm run db     # creates the local database with the sample catalogue
npm run dev    # http://localhost:8791
npm test
```

## Put it online

```sh
npx wrangler d1 create groceries
npx wrangler d1 execute groceries --remote --file schema.sql
npx wrangler d1 execute groceries --remote --file sample.sql   # or your own products
npx wrangler deploy
npx wrangler secret put KEY                                    # long and random: it is the only lock
```

## Font

[SUSE Mono](https://github.com/SUSE/suse-font), SIL Open Font License (`public/suse-mono-OFL.txt`).
