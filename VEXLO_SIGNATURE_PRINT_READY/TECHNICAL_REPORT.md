# VEXLO Signature Back Artwork — Technical Report

## Source audit

- The approved project PNG is **1086 × 1448 px, RGBA** and matches the uploaded source pixel-for-pixel.
- Its alpha channel is genuine: the image contains transparent and partially transparent pixels.
- No larger native artwork, editable vector, or layered source was found in the supplied project files.
- The original PNG and website files were left untouched.

## Processing

- Removed detached alpha specks and near-zero alpha remnants around the axis in empty margins.
- Removed the central vertical axis. It was about 4 source pixels wide near x=542. Where it crossed the circle, the X, star, and mountain details, the narrow gap was bridged by linear interpolation from adjacent pixels. This removes the straight line but cannot recover the exact covered artwork.
- Kept the supplied warm ivory and grayscale artwork colors.
- Upscaled the premultiplied RGB artwork and its alpha separately with Lanczos resampling, then unpremultiplied and composited to transparent RGBA. No generated detail or sharpening was added.
- The wordmark SVG is a contour trace from the supplied raster, not the original typeface or editable text. It preserves the visible letter silhouettes at source detail only.

## Export checks

- Final PNG: **4260 × 6000 px**, **RGBA**, with 300 DPI metadata (299.9994 × 299.9994).
- Background: transparent; 20,296,621 fully transparent pixels. RGB values beneath fully transparent pixels are zero, avoiding hidden dark or light fringes.
- Visible artwork bounds: **3733 × 3285 px**, or about **12.44 × 10.95 inches** at the output's 300 DPI mapping. The artwork itself does not fill the full 14.2 × 20 inch canvas.
- No crop or aspect-ratio distortion was applied. The 4260 × 5680 artwork frame is centered vertically on the 4260 × 6000 transparent canvas.

## Print suitability and limits

The file meets the requested **4260 × 6000 px canvas size** and 300 DPI metadata for a nominal 14.2 × 20 inch canvas. The supplied artwork itself is only 1086 × 1448 px, equivalent to about **76.5 native pixels per inch** when fitted to 14.2 inches wide. Upsampling changes the file dimensions, not that underlying detail. The narrow axis repair also contains interpolated pixels where the line crossed the approved design.

**This is not a genuine 300 PPI production master at 14.2 × 20 inches.** Treat it as a dimension-compliant proof or preview. Before selling a full-size print, obtain a higher-resolution/vector original or approve a physical sample and a smaller print size. The separate mountain artwork is a transparent crop of the same resolution-limited source.

## Deliverables

- `VEXLO_Signature_Back_PrintReady_4260x6000.png` — transparent master canvas.
- `VEXLO_Mountain_Cloud_Artwork_Enhanced.png` — separate transparent mountain/cloud artwork.
- `vexlo_wordmark_traced.svg` — traced wordmark outline.
- `Before_After_Comparison.png` and `Axis_Detail_Before_After.png` — visual comparison previews on black.
- `qa.json` — machine-readable export measurements.
