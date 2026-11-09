# Jeffrey Tseng, portfolio

A static site built with React, TypeScript, and Vite.
The page is one native document of five chapters: the opening with Jeffrey Tseng, then Hackathons, Experience, Ventures, and About with Contact.
The opening fills the first viewport: the name and three identity lines, and one WebGL scene rendered with react-three-fiber.
The scene is one open silver 14-inch MacBook Pro of the 2021 generation, built from standard three.js extrusions and instanced keycaps, showing the Cornflower Glass WezTerm, tmux, and Neovim terminal from the previous landing page on its screen, with its lid carrying his actual sticker collection from a photograph of the machine.
The machine turns under the reader's hand: dragging across it, or the arrow keys once it is focused, rotate it freely through every angle, and Home brings the front back.
On desktop the opening pins with CSS sticky while the Hackathons chapter rises over it; the identity plane recedes ahead of the rising surface, the laptop turns modestly and travels up and right in between, and the scene stops rendering once covered.
Below the opening, native scrolling drives one choreography: Hackathons, Experience, and Ventures open as thresholds whose oversized chapter title resolves into the heading through an aperture, each hackathon picture arrives as a broad poster that turns into its evidence column before its title and award slide in, OpenCraft opens its coordination backend as a full-width interactive task trace under its introduction, each later chapter takes over with its first story on separate planes, and UPlate holds its three real screens as a fan.
Every fact, link, and project detail lives in semantic HTML and remains available without WebGL, without JavaScript animation, and on a keyboard.

## Local development

```sh
npm install
npm run dev          # Vite dev server
npm run build        # typecheck and production build into dist/
npm run preview      # serve dist/ on http://localhost:4173
```

The deployment base is read from `VITE_BASE` at build time, so the same source serves from `/` and from a project page:

```sh
VITE_BASE=/agent-coordinator-experiment/ npm run build
npm run build:subpath   # same thing into dist-subpath/
npm run preview:subpath # serve it on http://localhost:4174/agent-coordinator-experiment/
```

## Checks

```sh
npm run lint          # eslint and tsc
npm test              # vitest unit tests: content model and hygiene, scroll phases, fan and trace models, laptop body and keyboard, views, framing, lid artwork, terminal transcription
npm run test:browser  # builds both outputs, then Playwright in Google Chrome (channel "chrome")
npm run check         # lint, unit tests, then browser tests: the same sequence CI runs
npm run screenshots   # review captures into .context/screens/ (untracked)
```

Playwright runs isolated headless Chrome from the installed Google Chrome channel.
If Google Chrome is not installed, `npx playwright install --with-deps chrome` installs the stable channel system-wide.
WebGL tests are serialized on two workers because simultaneous contexts saturate the GPU.

## Dependency overrides

`package.json` overrides `minimatch` to a patched 11.x release under `@typescript-eslint/typescript-estree` only.
The parser declares `minimatch ^10.2.2`, which https://github.com/advisories/GHSA-g3hv-75wg-m249 affects; without the override that release would be installed as a development-only dependency, and with it in place `npm audit` reports no findings.
The parser's only use is the named `minimatch(filePath, pattern, { dot: true })` call behind `allowDefaultProject`, which 11.x keeps, and ESLint's separate `minimatch` 3.x is not touched.
Remove the override once `@typescript-eslint/typescript-estree` declares `minimatch` 11.0.1 or newer, then run `npm install` and `npm audit` to confirm the tree stays clean.

## Deployment

`.github/workflows/pages.yml` runs on every pull request, on every push to `main`, and on manual dispatch.
Its `check` job installs dependencies with `npm ci`, runs `npm run lint` and `npm test`, installs Google Chrome for Playwright, runs `npm run test:browser`, and uploads `dist-subpath/` as the Pages artifact.
Pull requests stop there; they never deploy.
On a push to `main`, or a manual run, the `deploy` job waits for `check` to pass and then publishes that artifact to GitHub Pages through the `github-pages` environment, so the site serves under `/agent-coordinator-experiment/`.
Deployments are serialized: a queued deploy waits for the one in progress rather than cancelling it.
The repository needs one setting before the first deploy: under Settings, Pages, set the source to GitHub Actions.
Every action in the workflow is pinned to a release commit SHA with the version in a trailing comment, so bump the SHA and the comment together.

## Real controls

- The intro has a visible Skip intro control from its first frame.
- The intro only waits for the two critical fonts and the first drawable scene frame, with a bounded deadline of 2.5 seconds, after which the static composition is shown and WebGL finishes loading behind it.
- Returning visits in the same session, direct section links such as `/#hackathons`, and `prefers-reduced-motion` bypass the intro.
- Native document scrolling drives everything: the opening handoff, the arrivals, and the chapter takeovers are functions of the scroll position, so they play forward on the way down and in reverse on the way back up.
  There is no scroll hijacking, no scroll snapping, and no dead scroll interval; the only pinned element is the opening during its short handoff, and Experience starts exactly where Hackathons ends.
- `src/lib/reveal.ts` writes `--reveal` on every `[data-reveal]` element as its top edge travels into the reading zone, `--takeover` on every `[data-takeover]` chapter (with `--covered` on the chapter beneath) as its surface rises, `--progress` on every `[data-progress]` element as the reader passes the reading line through it, and one named linear phase for every `[data-phase]` element: `--threshold` on a chapter, held at 0 until the chapter's top edge reaches 68% of the viewport and complete at 18%, and `--media` on a spread, measured on its media figure and written on the article, held until the figure's top edge reaches 60% and complete at 22%.
  The stylesheets read those variables with the settled value as fallback, so content is in place before the tracker runs, and only media planes recede: prose, awards, controls, and links stay fully opaque while they can be read.
- Each threshold chapter (Hackathons, Experience, Ventures; About stays calm) opens with its title as an oversized object: the heading's ink, a separate inline block, stands at 1.6 times its final size on desktop (1.15 on phones) on a plane tilted back five degrees, seen through a shallow aperture cut in the heading's own box that crops the top and foot of the letters; over the phase the aperture opens past the whole glyphs, the ink shrinks into the heading box and rises into its baseline, the plane settles flat, the rule under the label row is drawn from the left, the labels rise onto it, and last the content beneath the title is unmasked by a soft sweeping edge.
  Hackathons is the first threshold, resolving while the chapter rises over the pinned laptop, which keeps whatever orientation the reader gave it.
  The heading's box, the entry, and the chapter never transform, so anchors, the zone tracker, and the header land on the settled composition; the factual label text is never clipped, and any masked content is unmasked while it holds focus.
- Each hackathon picture sits on its own plane inside the stable media figure and arrives as a broad poster at one and a half times its column (1.18 on phones), hinged on the spread's outer edge and reaching across the spread under a letterbox mask while the title column is still blank; over the media phase it turns on that edge, up to twelve degrees at the middle with a restrained shadow along the hinge, shrinks into its column, and lands flat at its real aspect ratio with its caption, while on desktop the title block, award rule, and award titles arrive as the poster vacates their column, above the plane, so no readable word is ever covered.
  In one column the title block is above the picture and arrives on the spread's own reveal.
- In each hackathon spread the award arrives as one movement with its media: the hairline above the award draws from the text side toward the opening picture while the exact award titles settle a few pixels into their baseline, settling before the summary reaches the reading zone.
- Each Experience role is a reading position: a thin track beside the sticky employer rail fills through the role as the reader passes the reading line, and the next role's track stays empty until that role enters the reading zone.
  On phones the track is a compact in-flow mark on each role's own rule that draws as the role arrives, not a second sticky bar.
  The employer, role, and dates stay present and readable throughout, and reduced motion shows every marker static and full.
- Pointer movement over the opening turns the laptop by a few degrees, which sweeps the reflections across the deck and lid, and settles when the pointer leaves; the object never follows the cursor across the page.
  Touch devices get the same reveal and scroll transition without the pointer response.
- The scene renders on demand: one frame per scroll, pointer, rotation, or preference change, plus frames while a drag is in progress or a value is still easing and one per terminal state change, and none once everything has settled, the opening is covered, or the document is hidden.
  There is no idle animation loop.
- The laptop is turned directly. An invisible, focusable region over the area the object can occupy (and nothing else: the header and every link stay on top of it) owns dragging; a mouse or pen turns the machine about its vertical axis without limit, one sweep across the region being about 210 degrees, and tilts it within 12 degrees of the rest pitch, with a short finite easing and no inertia, snapping, or return on release.
  On touch the region declares `touch-action: pan-y pinch-zoom`, so a vertical gesture is native page scrolling from the first pixel; only a mostly horizontal movement past a small threshold becomes a drag, and a touch never tilts.
  The region has the `application` role with an accessible name and is described by the visible `Drag to rotate` hint; Arrow Left and Right turn it 15 degrees, Arrow Up and Down tilt it 3 degrees, and Home eases to the nearest front pose.
  The turned machine is re-framed toward the silhouette the rest pose occupies and shrinks only where a wider intermediate pose would exceed it, so the whole object stays inside its region through a full turn, and the orientation persists through the scroll handoff and back because the fold is a separate parent transform over it.
  The SVG poster reads the same yaw and pitch, so the fallback turns the same way.
- The terminal on the screen is an authored, looping mock transcribed from the old landing page, not a live shell: it cycles its four states every 2200 ms only while the opening is on screen, the tab is visible, and motion is allowed, and it repaints its texture only on those changes.
- AnimaLabs has three labelled contribution controls, a tablist with arrow-key, Home, and End support, that reveal one part of the work in a reserved area and highlight the matching steps of a named flow.
  The award, ownership sentence, figures, and proof links stay outside the controls.
- OpenCraft is two acts in one article: the introduction (the picture, the title, the award, the summary, the figures, and the source and demo links beside it) and, under it across the whole spread, the task trace.
  The trace keeps the same three contribution tabs and the same five labelled stages, drawn as an authored coordination map with orthogonal SVG traces from box edge to box edge, each restating a relationship the existing sentences already make; one ring marker travels to the selected stage in 350 ms, the edges reaching it draw dashed and the edges leaving it solid, and the explanation area shows the exact sentences of the contribution that names the stage with the stages feeding into and out of it written out.
  Tabs, stage buttons, and arrow keys drive one deterministic selection (the first contribution and its first stage on load; a tab keeps the stage if it names it, a stage keeps the contribution if it names it, otherwise the first that does).
  The map needs 1180 px of the trace's own width, measured with a ResizeObserver rather than taken from the viewport; with less room, including every phone and a 1024 px window, the stages are a vertical path with the explanation directly under the selected stage, and focus follows the selection so the chosen stage and its explanation stay on screen.
  Nothing in it is a live product: no requests, counters, or logs are simulated.
- The UPlate screens are a shallow fan: all three real screenshots stay in the document at their real aspect ratio, the selected one in front and straight, the other two behind it leaning eight degrees in opposite directions with enough edge exposed to read the set and to tap them forward.
  Previous and Next wrap, the counter and the front caption change at once while the planes travel for 420 ms, ArrowLeft and ArrowRight move the selection while focus is inside, the fan opens from a closed stack on the story's own arrival, and compact layouts show one flat readable screen with slivers of the others; there is no autoplay.
- The header takes the colour of the chapter under it and marks the current chapter with aria-current; the five destinations are real anchors that land on the chapter heading, cold or warm, under both deployment bases.
  Its field and type switch together the moment the zone changes, with no colour transition, so the links never pass through an unreadable intermediate palette; only their dimming and underline ease.
- Reduced motion keeps every chapter and control, unpins the opening, shows the complete laptop at rest with the terminal holding one readable state, applies every drag and key press to the object immediately without easing, removes every arrival, takeover, threshold, and poster so every chapter shows its flat final composition and every picture its settled evidence panel, shows the open fan, and switches the fan, the trace marker, and every control immediately; the tracker follows a live change of the preference in both directions without a reload.
- The opening is at least one full viewport, measured as `100lvh` with a floor for short screens, so no part of the Hackathons chapter shows at rest; when phone browser chrome collapses, the newly visible band is the opening's own margin.
- Chapter links land on the bottom edge of the solid header, so the arriving chapter meets it as one continuous surface with no strip of the previous one showing through; project headings, Contact, and the sticky rails stop a little further down.

Query parameters used by the test suite: `?intro=skip`, `?intro=play`, `?webgl=off`, `?scene=stall`, `?scene=fail`, `?scene=chunk-fail`.

## Artwork

`src/scene/laptop.ts` is pure math shared by the WebGL scene, the SVG poster, and the unit tests: the 14-inch 2021 MacBook Pro's dimensions with its 15.5 mm closed thickness shared across base, lid, and gap, the six-row US keyboard layout with every key's size and legend, the trackpad and speaker grilles, the hinge group that opens the lid 110 degrees, the rest pose per layout and the reader's unbounded yaw and bounded pitch over it with the silhouette re-framing that keeps the turned machine in its region, the interaction region itself, the scroll turn and travel, the loader's entrance pose, the pointer tilt, the camera projection, and every face of the machine projected for a given pose.
`src/scene/LaptopMesh.tsx` builds the solid from three's standard bevelled extrusions of rounded plans (the base with its recessed keyboard well cut as a hole, and the lid), instanced rounded keycaps with one merged quad mesh carrying a canvas legend atlas, a rounded bezel and screen plane on the lid's front, and the photographed face on its back; it poses the hierarchy every frame from the shared motion state, eases the reader's yaw and pitch toward their targets, and requests frames only while something is still moving.
`src/opening/LaptopControl.tsx` is the interaction region and the hint: pointer capture and horizontal touch intent, the keyboard steps, and the one shared pose written to the motion store.
`src/scene/terminalSpec.ts` is a verbatim transcription of the old landing page's `TerminalSetup.tsx` (jefft72/jtseng-website at 59191ab48e79ac3dc06f0f10dbbea1c16cdf1093): the Cornflower Glass palette, the editor, Codex, and tests panes, the tmux line, and the four mock states on their 2200 ms interval.
That section was an authored looping mock, and it remains one here; nothing in it reflects this site's own checks.
`src/scene/terminalTexture.ts` paints it on a 2048 px canvas over the old site's `public/terminal-wallpaper.jpg`, blurred behind the glass window as the original's backdrop filter did, in JetBrains Mono at 24 px on that canvas (a fifth below the first draft, with every bar and inset scaled with it), and the texture is uploaded only when the state changes.
The source's `live mock` title-bar badge is omitted at Jeffrey's request and nothing replaces it; the animation is still an authored loop and never a live connection.
The lid's back carries `public/lid-stickers.webp`, Jeffrey's actual sticker collection: a perspective-rectified, lid-only crop of his own photograph of the machine (taken 2026-11-08), warped from the four lid corners to the modeled back face's aspect at 2048 by 1448 px, cropped inside the rolled edge so no tabletop, cable, or rim is included, converted from Display P3 to sRGB, and saved with every EXIF, XMP, and ICC field stripped.
The original photograph is not part of the repository.
The stickers are observed artwork, not claims: none of their wording is repeated as an achievement anywhere on the site.
`src/scene/LaptopMesh.tsx` maps it on the lid's back face as a matte, diffuse-dominant print with a restrained environment response (the photographed light, shadows, and wear are kept as shot), while the lid's machined edge keeps the silver material; the face is plain silver until the image arrives.
`src/scene/LaptopSvg.tsx` draws the same faces through the same camera, painted far to near, with the terminal's pane layout on the screen and the same photographed artwork on the lid's back, mapped cell by cell with affine transforms, which is the WebGL-off, failure, and loading picture in whichever orientation the reader has given it.
`src/scene/environment.ts` paints a neutral studio per fragment on one sphere: a generous overhead softbox the deck mirrors, a key disc near the camera axis, a broad low fill the lid's back mirrors in its sticker pose, and one narrow cool strip for a crisp edge line.

## Fonts

Archivo by Omnibus-Type, served locally from `public/fonts/archivo/` under the SIL Open Font License 1.1.
The license text is in `public/fonts/archivo/OFL.txt`.
Source: https://github.com/Omnibus-Type/Archivo

JetBrains Mono by JetBrains, served locally from `public/fonts/jetbrains-mono/` under the SIL Open Font License 1.1 and used only for the terminal on the laptop's screen, as the old landing page did.
The license text is in `public/fonts/jetbrains-mono/OFL.txt`.
Source: https://github.com/JetBrains/JetBrainsMono (release 2.304)

The wallpaper behind the terminal, `public/terminal-wallpaper.jpg`, is the old landing page's own `public/terminal-wallpaper.jpg` from jefft72/jtseng-website at 59191ab48e79ac3dc06f0f10dbbea1c16cdf1093, reused unchanged.

## Content

`src/content/site.ts` is the single source of truth for every sentence on the site.
Unit tests reject phone numbers, graduation dates, em dashes, unverified links, and award wording that drifts from the verified track titles.
