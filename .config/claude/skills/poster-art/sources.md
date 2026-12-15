# Finding sources online

Reached from SKILL.md step 3 when `~/Downloads` has no usable source.

## Poster art
- **TMDB**: posters tagged *No Language* are usually text-less. TMDB often merges anime cours into one season, so the season the user means may only exist as an episode range: check the air dates.
- **TVDB**: `thetvdb.com/series/<slug>/seasons/official/<n>` lists each season's posters.
- **Anime key visuals**: PR Times press releases host the official full-res files. Pattern: `prcdn.freetls.fastly.net/release_image/<company id>/<release>/...-<WxH>.jpg`; portrait = key visual, landscape = PV still. Comic Natalie gallery pages expose `ogre.natalie.mu/media/news/comic/<date>/<name>_KV<n>.jpg`.
- **Walls**: fanart.tv (403), LiveChart and Zerochan (Cloudflare), many official anime sites (404 to curl). Take the next source; requests go out as plain curl/WebFetch, with no faked browser User-Agent or Referer.

## Logos
Order: clean transparent English logo first, the original-language one only on request.
1. TMDB logos (*English*), then Plex.
2. **Apple TV** storefronts carry ~3500 px transparent `contentLogo` PNGs per language:
   ```sh
   curl -sL "https://tv.apple.com/<cc>/movie/x/<umc.cmc.id>" | rg -o '"contentLogo":\{[^}]*' | rg -o 'https://is[^"{]+\.png'
   ```
   Append `/4000x4000bb.png` for full size. Loop storefronts (us gb au se dk no fi de…); one returns nothing when the title isn't sold there.
3. No English logo anywhere: build it from another language's letters, or extract it from a poster (SKILL.md, Logo).
