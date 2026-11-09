# Jeffrey Tseng, portfolio

A static site built with React, TypeScript, and Vite.
The page is one native document: a laptop entrance, then Hackathons, Experience, Ventures, and About with Contact.
The entrance shows Jeffrey's closed silver 2021 MacBook Pro with his actual photographed stickers, built from standard three.js geometry and rendered with react-three-fiber.
Three viewport heights of native scrolling carry the machine past an oblique spiral galaxy, through accelerated star trails and curved light filaments, and into a deep structure of nested frames and perpendicular passages.
Localized lighting sweeps cross the silver laptop and selected frame edges before the effects settle for the terminal approach.
The real lid opens, the camera approaches the Cornflower Glass WezTerm, tmux, and Neovim setup from the previous landing page, and its editor pane becomes the live Hackathons chapter.
The destination restores the original chapter design and interactions from the accepted a201498 checkpoint.
Scrolling upward reverses the same journey, and the laptop can be dragged or turned with the keyboard at rest.
Every fact, link, and project detail lives in semantic HTML and remains available without WebGL, with reduced motion, and on a keyboard.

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
npm test              # vitest unit tests: content hygiene, chapter progress, camera path and sightlines, laptop geometry, lid artwork, terminal transcription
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

- Skip intro moves directly to the live Hackathons landing and focuses it.
- The loader waits for critical fonts and a drawable scene, with a bounded deadline.
  Its `intro=skip` query skips the loader, not the scroll journey.
- Native scrolling determines the camera, laptop, hinge, light-streak envelope, and screen projection.
  No wheel interception, second scrollbar, physics loop, or elapsed-time animation controls the descent.
- The scene renders on demand and stops after the handoff or when the document is hidden.
  Its GPU geometry is instanced, and the phone uses fewer particles.
- At rest, dragging turns the laptop through 360 degrees; arrow keys turn and tilt, and Home restores its initial orientation.
  Vertical touch gestures remain native page scrolling.
  The cinematic path takes over while falling and returns the resting orientation on reverse.
- Reduced motion and a confirmed WebGL failure use a one-viewport entrance with an Enter control.
  A pending live scene reserves its full runway before paint, preventing late asset loading from shifting navigation targets.
  Visible context loss releases the destination, while a suspended context is rebuilt when the scene is needed again.
- The live Hackathons chapter is projected through a dedicated wrapper into the terminal pane.
  During projection, its reveal tracker uses the natural destination layout so chapter animations cannot feed back into the screen transform.
  At the crossing, the projection becomes the ordinary page without a duplicated hero or a screenshot replacement.
- AnimaLabs and OpenCraft each have keyboard-accessible contribution tabs that update their explanatory panel and highlight the corresponding flow steps.
  Awards, figures, ownership, and proof links remain visible independently of those controls.
- Experience uses sticky employer information and a reading-progress marker beside each role.
- UPlate's original screenshot carousel has previous and next controls, a caption, and a position indicator without autoplay.
- The header uses the current chapter's colours and real section anchors.
  Direct hashes and previously shared experimental query links reach their corresponding original chapter or project.
- Reduced motion preserves every chapter, link, and control with its settled presentation.

Query parameters used by the test suite: `?intro=skip`, `?intro=play`, `?webgl=off`, `?scene=stall`, `?scene=fail`, `?scene=chunk-fail`.

## Artwork

`src/scene/laptop.ts` is pure math shared by the WebGL scene, the SVG poster, and the unit tests: the 14-inch 2021 MacBook Pro's dimensions with its 15.5 mm closed thickness shared across base, lid, and gap, the six-row US keyboard layout with every key's size and legend, the trackpad and speaker grilles, the keyboard, hinge geometry, shared dimensions, and every face of the machine projected for a given pose.
`src/intro/intro-path.ts` owns the scroll-to-camera and laptop poses, viewport-specific framing, screen projection, and fallback poster camera.
`src/intro/structure.ts` generates deterministic connected frame families and local dust while preserving an empty cylinder around the subject and camera.
`src/intro/CosmicSpace.tsx` renders the procedural galaxy, seeded star populations, and depth-tested warp filaments.
`src/intro/CosmicLights.tsx` drives localized light passages and luminous frame edges from the same scroll progress; neither effect uses an independent animation clock.
Ray-versus-oriented-box tests verify the camera's view of the laptop remains unobstructed throughout desktop and phone travel.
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
