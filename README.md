# Ham Projects

Source for [projects.xhmrnz.me](https://projects.xhmrnz.me): a curated catalog of published projects, and an archive of public repositories. Both pages share one real-time 3D scene of about 40,000 blocks that rearranges itself for each project.

No build step. Push to `main` and GitHub Pages serves the files as they are.

| File | What it does |
| --- | --- |
| `index.html`, `assets/js/projects.js` | Curated projects. Scrolling moves the scene from one form to the next. |
| `repositories.html`, `assets/js/repositories.js` | Public, non-fork repositories from the GitHub API, as a list and as bodies in orbit. |
| `assets/js/matter.js` | The scene: forms, camera, pointer, bloom, and automatic resolution. |
| `assets/js/shaders.js` | GLSL. Blocks are solved once per frame in a float texture, then drawn with a gravitational lens. |
| `assets/data/repositories.json` | Saved copy, used when the GitHub API is unavailable or rate limited. |
| `assets/vendor/three.min.js` | three.js r188, tree-shaken with esbuild. |
| `tiliktunas/`, `strumdante/`, `pingcardia/`, `atomipedia/`, `crowbux/` | Built web apps, copied here by the `Publish website` workflow of each app. Change them in their own repository. |
| `zodicub/` | Built web app, copied here by hand from [xhmrnz/zodicub](https://github.com/xhmrnz/zodicub). |
| `assets/data/zodicub/` | The twelve animals as blocks, made by `scripts/blocks.mjs` in xhmrnz/zodicub. One file is fetched when its sign comes up. |

## Run locally

```sh
python -m http.server 8000
```

## Add a project

1. Add a `<section class="act" data-act>` to `index.html`, in scroll order.
2. Add a matching entry to `STAGES` in `projects.js` with its form, camera frame and tint.
3. For a new shape, write a `Piece xxxForm()` function in `shaders.js` and return it from `form()`.

Without WebGL the pages stay fully usable, and with "reduce motion" enabled the scene is a still image.

Fonts: Hubot Sans and Mona Sans (SIL Open Font License). three.js: MIT. Star positions: d3-celestial (BSD-3, `assets/data/zodicub/LICENSE-d3-celestial.txt`).
