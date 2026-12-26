# Portfolio

German Vinokurov's portfolio: a lathe in the browser. The whole page is one steel bar. Scrolling cuts it: first a shaft with one section for every job, then one piece for every project, and at the end the visitor cuts a bar of their own and gets a receipt for it. English at `/`, Russian at `/ru/`.

## Run it

```sh
npm install
npm run dev      # http://localhost:4610
npm run build    # static site in build/, any web host can serve it
```

Build with the final address so search engines and link previews get full links and the share picture:

```sh
VITE_SITE=https://example.com npm run build
```

## Change it

- **Words:** `src/lib/text/en.ts` and `src/lib/text/ru.ts`. A test fails if one language has something the other lacks.
- **CV:** `static/German-Vinokurov-CV.pdf` is the public copy. Take private details out of the next version too, because anyone can download this file. A test fails for every new file until you update `checkedCv` in `test/plain.spec.ts` (`shasum -a 256` prints the value).
- **Order of the projects:** the order of `parts` in `src/lib/lathe/parts.ts`. Move an entry, and the bar, the words, the menu and the little outlines at the edge all follow.
- **What gets cut:** jobs are in `src/lib/lathe/profile.ts`, projects in `parts.ts`, camera positions in `poses.ts`, the order of events in `director.ts`. Sizes are in millimetres.
- **A project that is more than a turned shape** also has a model in `src/lib/files/things/<id>.glb` and a module in `src/lib/lathe/figures/<id>.ts` that gives it its materials and movement. Its outline for the edge of the page is in `src/lib/ui/icons.ts`.

## Put it online

A push to `master` puts it on https://germanprogq.github.io/portfolio/ (`.github/workflows/`). GitHub compresses by itself and sets its own headers, so the rest of this section is for another host.

Any static host works. Three things make the site quick and keep a release from breaking:

1. **Compression.** Beside every script and page lies the same file as `.br` and `.gz`. Let the server send those (`gzip_static on` in nginx, `precompressed br gzip` in Caddy), or let it compress these types itself. The models are packed already.
2. **Cache.** `/_app/immutable/`: `Cache-Control: public, max-age=31536000, immutable`, every name there changes with the content. Everything else: `Cache-Control: no-cache`, then browsers keep a file but ask each time whether it is still current.
3. **A new release.** Upload `_app/` first and the rest after it, and leave the old files in `_app/immutable/` for a few days. Somebody who has the page open still loads the later pieces from them.

The pages carry their own content policy. Set these headers at the host too:

```
Content-Security-Policy: frame-ancestors 'none'
X-Content-Type-Options: nosniff
Strict-Transport-Security: max-age=31536000
```

## Check it

```sh
npm run check                                     # types
npm test                                          # logic, with coverage
npx playwright install chromium webkit firefox    # once
npm run e2e                                       # the built site in three browser engines
```

## The 3D models

The finished models, pictures and sounds are in `machine/`, `things/` and `sound/` under `src/lib/files/`. The build gives them names that change with their content, and packs the models. You need `model/` only to change a shape. It holds the Blender and Python scripts they were made with:

- `machine/`: the chuck, the cutting tool and the tailstock point
- `raw.py`: the skin of the steel bar, joined from the pictures in `raw/`
- `traffic/`: the traffic light
- `marks/`: the Veltos sign and the padlock
- `things/`: the gift, the apartment house and the compasses
- `milky/`: the figure of the Milky girl and her face. The sculpture these scripts start from is too big for this folder
