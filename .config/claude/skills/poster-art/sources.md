# Finding sources online

Reached from SKILL.md step 3 when the user's files hold no usable source.

## Poster art
Check every place for every target, small previews first. Fetch full size only for art worth showing. Quirks of each site: the poster-set-sites memory.
- **TMDB**: posters tagged *No Language* are usually text-less. TMDB often merges anime cours into one season, so the season the user means may only exist as an episode range: check the air dates.
- **TVDB**: `thetvdb.com/series/<slug>/seasons/official/<n>` lists each season's posters. 3 downloads at a time, more get cut short.
- **ThePosterDB**, every fan set: `theposterdb.com/search?term=…&section=shows` → `/posters/<n>?season=1` → `/set/<id>`; full size `/api/assets/<id>/view`, at most 30 a minute (past that it saves an error page as the image).
- **iTunes**, 3000x3000 art per season, different in each country: `itunes.apple.com/search?term=…&entity=tvSeason&country=<cc>` gives the `artistId`, then `lookup?id=<artistId>&entity=tvSeason&country=<cc>` in us gb au ca fr de; `100x100bb` → `3000x3000bb`.
- **IMP Awards**, every official print, with text: `impawards.com/tv/<title>_gallery.html`, full size `/tv/posters/<title>_ver<n>_xxlg.jpg`.
- **Fandom wikis**, official character series and portraits: `api.php?action=query&list=allimages&aiprefix=…&aiprop=url|size&format=json` in every language, not only English; add `format=original` to the file URL. Skip the episode stills.
- **Bing in nanna's browser**: large portrait files by keyword, other prints by visual search.
- **Wallpaper sites**, now and then larger than TMDB: hdqwalls, wallpapercave, wallpaperaccess, wallpapersden, hdwallpapers.in.
- **Fan sites, SpoilerTV, the stills photographer's own site**: official character series and text-less originals.
- **Anime key visuals**: PR Times press releases host the official full-res files. Pattern: `prcdn.freetls.fastly.net/release_image/<company id>/<release>/...-<WxH>.jpg`; portrait = key visual, landscape = PV still. Comic Natalie gallery pages expose `ogre.natalie.mu/media/news/comic/<date>/<name>_KV<n>.jpg`. iqdb.org finds large scans of a key visual from its preview.
- **Walls**: MediUX (the user can download a set's zip: say so once), fanart.tv (403), LiveChart and Zerochan (Cloudflare), many official anime sites (404 to curl). Take the next source; requests go out as plain curl/WebFetch, with no faked browser User-Agent or Referer.

### Best print of an artwork
The same art exists in many files. For every artwork, before showing it:
1. **Collect** all its prints: TMDB *No Language* posters of the show **and** of each season, TMDB *No Language* backdrops (up to 3840x2160), every ThePosterDB upload with that art (its title may sit where yours is damaged), iTunes in every country, IMP Awards (the official print with text, for comparison), Bing in nanna's browser.
2. **Compare at poster size**, not by pixel count: cut the same detail (an eye) out of each, scale to 1000 px wide, look at them side by side. A 2000x3000 community file is often a soft enlargement of TMDB's 1708x2562 original.
3. **Check for a removed title** against the official print: brighten the area where the title was and look for blur, smears, broken lines, a moved figure.
4. **Join** when no single print is clean: align with patches and a least-squares affine fit (under 0.3 px left), match tones by brightness, paste only the damaged area with a soft edge.

## Logos
Order: clean transparent English logo first, the original-language one only on request.
1. TMDB logos (*English*), then Plex.
2. **Apple TV** storefronts carry ~3500 px transparent `contentLogo` PNGs per language:
   ```sh
   curl -sL "https://tv.apple.com/<cc>/movie/x/<umc.cmc.id>" | rg -o '"contentLogo":\{[^}]*' | rg -o 'https://is[^"{]+\.png'
   ```
   Append `/4000x4000bb.png` for full size. Loop storefronts (us gb au se dk no fi de…); one returns nothing when the title isn't sold there.
3. No English logo anywhere: build it from another language's letters, or extract it from a poster (SKILL.md, Logo).
