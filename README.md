# DaGrouper Analysis Dashboard

Monorepo for the DaGrouper Analysis Platform.

| Folder                  | What it is                                                              |
| ----------------------- | ----------------------------------------------------------------------- |
| [`frontend/`](frontend) | SvelteKit app. Runs on mock data saved in localStorage for now.         |
| [`backend/`](backend)   | The DaGrouper School backend: a Go service, SAM's first tenant. Its design is in [`backend/docs/design/`](backend/docs/design/README.md). |

The folders are npm workspaces. From the repo root:

```sh
npm install
npm run dev      # frontend dev server
npm test         # tests in every workspace
npm run build    # frontend static build
```

The demo site on GitHub Pages is the front end built with the mock data, so it never calls a backend.
Pushes to `main` test and build it, but leave the site as it is. To publish it, open **Actions →
Deploy to GitHub Pages**, choose **Run workflow** and keep `main`, or run:

```sh
gh workflow run deploy-pages.yml --ref main
```

In the repo's **Settings → Pages**, the source must be set to **GitHub Actions**.
