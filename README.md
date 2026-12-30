# CQ CFOP Training

**[Open the training app](https://cjqu001.github.io/rubiks-cube-training/)** — works in a mobile or desktop web browser.

A self-contained 3×3 CFOP training notebook and full algorithm reference. It shows what you can do from memory and what to try next. Everything is in `index.html`: no server, sign-in, tracking or build step.

## Full algorithm library

- The homepage now opens the complete [F2L](https://cjqu001.github.io/rubiks-cube-training/#f2l) case sheet (41 cases). Switch to [OLL (57)](https://cjqu001.github.io/rubiks-cube-training/#oll) or [PLL (21)](https://cjqu001.github.io/rubiks-cube-training/#pll). Every sequence is printed below its diagram; group shortcuts jump to the matching cases. Select a case for its setup and interactive walkthrough.
- [Turning guide](https://cjqu001.github.io/rubiks-cube-training/#notation): face turns, middle slices (M, E, S), wide turns, cube rotations, inverses and half turns, with directional arrows on highlighted 3D cube diagrams, standard and inverse moves shown together, and optional enlarged half-turn and before-and-after views.
- The original [Skills tracker](https://cjqu001.github.io/rubiks-cube-training/#home), study slides, and browser-local progress are unchanged. The complete reference is now the default page.

## Use on iPhone

1. Open [CQ CFOP Training](https://cjqu001.github.io/rubiks-cube-training/) in Safari.
2. Tap **Share → Add to Home Screen** to create a shortcut (optional).
3. Open the shortcut to practice. Your progress is saved in the browser; use **Backup → Export JSON** to move it between devices.

## Local preview

Open the file directly (PowerShell):

```powershell
start .\index.html
```

Or serve it the way GitHub Pages will, then visit <http://localhost:8000>:

```powershell
python -m http.server 8000
```

## Your data

- Ratings, attempts, notes and review dates are saved in this browser only, under the page's address.
- The local file, `localhost` and the published site each keep **separate** progress. So does every browser and device.
- Clearing browser data deletes your progress.

**To back up or move it:** choose **Backup → Export JSON**. On the other device or address, choose **Backup → Import JSON**, check the counts and confirm. Importing replaces what is there.

Keep backups out of this repository. `.gitignore` skips the default file names.

## Publish on GitHub Pages

1. Put this folder in a GitHub repository with `index.html` at the root of `main`. On a free GitHub plan the repository must be public.
2. In the repository, open **Settings → Pages**.
3. Choose **Deploy from a branch**, then **main** and **/(root)**, then **Save**.

This repository's live site is [https://cjqu001.github.io/rubiks-cube-training/](https://cjqu001.github.io/rubiks-cube-training/). Changes may take a short time to deploy. See [GitHub's instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Tests

```powershell
node --test
```

Needs Node 22 or newer and no packages. `tests/curriculum.test.mjs` checks every setup, solution and diagram on a 54-sticker cube model. `tests/app.test.mjs` runs the page in a headless browser: Playwright's Chromium if installed, otherwise Chrome or Edge. Set `CHROME_PATH` to use another one.

## Credits

The learning path follows [Beginner CFOP](https://www.cube.academy/beginner-cfop) by Cube Academy and CubeHead. Lessons are linked, not copied. The full move-sequence reference is indexed from [Cube Academy F2L](https://www.cube.academy/intuitive-f2l-algs), [OLL](https://www.cube.academy/oll-algs), and [PLL](https://www.cube.academy/pll-algs). The library uses original computed sticker diagrams and its own visual design.
