# Third-party code

The frontend has no framework or hosted CDN scripts. `assets/vendor/heic2any.min.js` is the unmodified browser distribution of **heic2any 0.0.4**, https://github.com/alexcorvi/heic2any, obtained from the npm package. Its MIT license is preserved in `assets/vendor/HEIC2ANY-LICENSE.md`. It is lazy-loaded solely to decode HEIC/HEIF when native decoding fails; photo contents stay in the browser until submission to your Supabase project.

Development packages and their exact versions are recorded in package-lock.json. The server imports the pinned Supabase JavaScript SDK using Deno's npm resolver; deno.lock records resolution. No server SDK or secret is bundled into the site.

The 52 Dhammapada selections in `supabase/functions/_shared/quotes.js` are original Italian adaptations, checked against F. Max Müller’s 1881 English translation (public domain; author died 1900), available at https://www.gutenberg.org/ebooks/2017. They are labeled as adaptations and carry canonical verse numbers. No modern Italian translation has been copied. The Buddha SVG artwork and app icons were drawn for this project.

The optional server-only Gmail transport uses the pinned Nodemailer 10.6.7 npm package (MIT-0), https://nodemailer.com/. It is excluded from all static deployment artifacts. Development tests use its stream transport to compile MIME without network delivery.
