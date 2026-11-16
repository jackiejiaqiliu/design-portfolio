# AUCTA Graduate Admissions Service Brochure

Uses the shared Wave page layout: one full-width cover, followed by eight interior spreads in four two-column rows. Images open in the shared lightbox.

## Web images

`images/` contains quality-88 WebP exports at 640, 1280 and up to 2560 pixels wide. Original dimensions are preserved without upscaling. The cover comes from `mockups/cover.jpg`; spreads follow `1.png` through `8.png` in order.

## Editable local sources

`sources/` retains unmodified copies of cover.jpg, all eight original PNGs, cover-mockup.psd and pages-mockup.psd. The two PSD files are tracked with Git LFS; original PNG/JPG files are ignored by Git. Git LFS is required to download or update the PSDs. The original source folder also remains at `/Users/jiaqiliu/Documents/Codex/mockups`.

After editing a source, re-export its responsive WebP sizes into `images/`. Keep the original PSD files intact.
