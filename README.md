# Quiet Nod

A browser extension for Chrome and Edge. Open a profile on X and see which known investors and startup founders
you have already seen following it, their fund or company, and the stage they invest in. You can also write a private note.

Everything stays in your browser. There is no account, no server, no tracking and no link to any CRM.

![Quiet Nod in light and dark, in demo mode. Every person shown is invented.](docs/demo.png)

*Demo mode on a test page. Every person and company in this picture is invented.*

## Install

**Chrome**

1. Download [`dist/quiet-nod-0.1.0.zip`](dist/quiet-nod-0.1.0.zip) and unzip it. Put the folder somewhere you will keep it.
2. Type `chrome://extensions` in the address bar and press Enter.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and choose the unzipped folder, the one that contains `manifest.json`.
5. Open or reload any profile on x.com. The panel is above the Posts tab.

**Edge**: the same steps, starting at `edge://extensions`. Developer mode is on the left.

Do not delete the folder: the browser reads the extension from it. To look around with invented data,
open the extension's settings (Details, then Extension options) and turn on demo mode.

## How to use it

1. Press **Turn on** in the panel. Reading pages is off until you do.
2. Open a profile's Verified Followers or Followers you know list and scroll as usual.
   Known people are remembered with the date.
3. Or open the Following list of a known investor. Each profile they follow then shows them.
4. Go back to a profile to see who was found. Click a stage name to keep only investors at that stage.

Notes save as you type. Settings has export, import and delete.

## How it knows who follows whom

It learns only from pages **you** open. It never scrolls, clicks, or asks X for a page.

- **"None seen yet" does not mean "nobody follows".** The panel always says what it has read so far.
- Each follow has the date it was last seen. After 180 days it is marked "old". An unfollow is not detected.
- X's "Followed by" line often gives a name without a handle. That person is shown as "Maybe" and is not counted.

FrontRun, the crypto extension that inspired this one, shows results at once. Its public documents describe an index of
more than 11 million accounts. Quiet Nod has no index and no server, so it starts empty and gets better as you browse.

### Please know the risk

X's terms forbid scraping "in any form" without written permission, and X can limit accounts. Quiet Nod only reads what
is already on your screen, but X could still object. That is why it is off at first. The choice is yours.

## The directory

614 people: 471 investors and 143 founders. 73 are marked as Canadian, 7 of them in Montréal. Every row in
[`directory.json`](extension/data/directory.json) has the public page where the handle was read: fund team pages,
Y Combinator company pages, Wikidata, and 14 X profiles.

- On 23 December 2026 a script found 600 of the 614 handles on their source page. The 14 X profiles were read by eye
  in search results instead.
- That check covers the **handle**. Roles were read from the same pages but not checked one by one. People change jobs.
- Stages are what the fund says about itself. Unknown fields are blank or say "not listed".
- It is not a ranking, and many good investors are missing.

To be corrected or removed, open an issue on the repository.

## Optional: your own X API token

Off by default. If you have an X developer account, paste a bearer token in settings. A button then reads one page of
followers through the official API.

- Endpoints: `GET /2/users/by/username/:username` and `GET /2/users/:id/followers`.
- Cost: US$0.01 per account returned (X price page, 23 December 2026). 100 followers cost up to US$1.01. You pay X directly.
- The token is kept in this browser without encryption, is sent only to `api.x.com`, and is never in an export.
- **Untested with a real token.** It was built from X's documents and tested against a fake server.

## Permissions

| Permission | Why |
|---|---|
| Read `x.com` pages | To show the panel, and to read lists once you turn that on |
| `storage` | To keep notes, follows and settings in this browser |
| `api.x.com` (optional) | Asked for only if you add an X API token |

## What was tested

| Check | Where | Result |
|---|---|---|
| Parsing, matching, storage, API client | Node, 17 tests | Pass |
| Whole extension: navigation, lists, notes, themes, 614 matches, long names, narrow window | Chrome 154, clean profile, **test pages** that copy both X layouts | 18 of 18 on each |
| Same | Edge 159, clean profile, **test pages**, newer layout only | 18 of 18 |
| Finding the profile, the panel's place, the "Followed by" line and list rows | **Live X**, signed in, one profile and one list, dark theme, 23 December 2026 | Found |

**Not tested:** the installed extension on live X from start to finish. The live check ran the extension's own page-reading
and drawing code in a tab, with demo people. X's older layout, light and dim themes were not seen live.
Installing by hand from the zip was not tested either.

## Limits

- X changes its pages without warning. If the panel disappears, fix [`selectors.js`](extension/lib/selectors.js):
  every rule about X's pages is in that file.
- Interface in English only. Desktop only.
- The name was checked with a web search, not a trademark search.

## For developers

Node 22 or newer. `npm install`, then:

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npm run test:browser` | Loads the extension in your installed Chrome against both test layouts |
| `npm run check:directory` | Looks for each handle on its source page (uses the network) |
| `npm run build` | Writes the zip in `dist/` |

## Licence

[MIT](LICENSE) for the code. Quiet Nod is not connected to X Corp. or FrontRun.
