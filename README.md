# My CFOP Notebook

A one-page tracker for learning beginner CFOP on a 3×3 cube. It shows what you can do from memory and what to try next. Everything is in `index.html`: no server, sign-in, tracking or build step.

## Preview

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

The site appears at `https://<user>.github.io/<repo>/` after a short wait. See [GitHub's instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Tests

```powershell
node --test
```

Needs Node 22 or newer and no packages. `tests/curriculum.test.mjs` checks every setup, solution and diagram on a 54-sticker cube model. `tests/app.test.mjs` runs the page in a headless browser: Playwright's Chromium if installed, otherwise Chrome or Edge. Set `CHROME_PATH` to use another one.

## Credits

The learning path follows [Beginner CFOP](https://www.cube.academy/beginner-cfop) by Cube Academy and CubeHead. Lessons are linked, not copied.
