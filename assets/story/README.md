# Story / cinematic art

Full-screen scene images for the between-level cinematics defined in
src/campaign/story.ts.

Formats: JPEG, or animated GIF/WebP (rendered by expo-image; a GIF is a
drop-in: require it exactly like a JPEG, no code change).

Sizing: widescreen, 16:9, about 1376 x 774. Every scene fills the same 16:9
frame (contentFit "cover"), so art in another shape gets its edges cut off.
Crop it to 16:9 first. Keep files small (under about 400 KB each); they ship
in the app bundle.

story.ts is the source of truth for which file each scene uses.

Scenes with image: null render as caption-only title cards until art
lands.

To wire new art: add the file here, then set the scene's `image:` in
src/campaign/story.ts to require('../../assets/story/<file>').
