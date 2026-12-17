# Image credits

[Archive](../README.md)

- [catalogue.png](catalogue.png) · WebKit capture of the English interface displaying the June 5 snapshot.
- [buy-me-a-coffee.svg](buy-me-a-coffee.svg) · Original cup illustration for the OSINTech support link.
- [mark.svg](mark.svg) · Original archive symbol.

- [nasa-uap-vm5-apollo-12-1969.jpg](nasa-uap-vm5-apollo-12-1969.jpg) · NASA, Apollo 12, 1969; [Department of War UAP archive, NASA-UAP-VM005](https://www.war.gov/UFO/#NASA-UAP-VM005-Apollo-12-1969), VIRIN 260508-O-D0360-1071, released May 8, 2026. The repository preserves the released annotated JPEG without changing its bytes. Its SHA-256 matches the Drive copy indexed in the June 5 snapshot mirror. The publisher’s five callouts are contextual annotations, not analytical findings or determinations about the objects. [Original download](https://www.war.gov/medialink/ufo/release_1/nasa-uap-vm5-apollo-12-1969.jpg).

- [updates.png](updates.png) · WebKit capture of the English Updates view with the December 17, 2026 link check.

## Regional map

- [Explore screenshot](explore.png) · WebKit capture of the June 5 snapshot with both release dates selected.
- [Land outlines](land.svg) · Made with [Natural Earth](https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/). The local SVG uses the land polygons from [ne_110m_land.geojson at v5.1.2](https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_110m_land.geojson), [public domain](https://www.naturalearthdata.com/about/terms-of-use/). Source SHA-256 `9e0729ee253ca7d7a5c4ae9395fb1902264c5377c52e224d13dd85010e2835d9`. Each ring uses the equirectangular projection `x = 10 × (longitude + 180)` and `y = 10 × (90 − latitude)`, rounded to one decimal place.
- [Regional anchors](../web/explore.js) · Approximate display positions chosen by the project for named land and water areas in the catalogue. Georgia refers to the State Department cable from Tbilisi. The map leaves command areas, the USSR, Pacific Time Zone, off-Earth and unknown locations unplotted. Markers merge by screen distance. A cluster count covers the labels in its menu.

## Media gallery

[Gallery](https://bormaxi8080.github.io/dow-ufo-archive/#gallery) · [Interface screenshot](gallery.png) · [June 5 records](../data/2026-06-05.json) · [Drive inventory](../data/mirror/2026-06-05.json)

- The 136 JPEGs in the [video poster index](video/posters.json) are unchanged poster images from the Defense Visual Information Distribution Service (DVIDS) players linked in the snapshot. Each filename uses the DVIDS video ID. The index gives the exact source URL and SHA-256 of the JPEG. PR057a and PR057b share a video and poster.
- The [PDF preview index](documents/pages.json) maps each public Drive file ID to the SHA-256 of its local WebP thumbnail. The Google Drive thumbnail service supplied 116 first pages at a requested width of 420 pixels. Six large files had no thumbnail. Their downloaded PDFs matched the size and SHA-256 in the mirror inventory before Poppler rendered page one at 420 pixels wide. All 122 June previews use WebP quality 90.
- The [photograph previews](#featured-archive-previews) also appear in the gallery. The [audio symbol](audio.svg) is an interface icon. Its shape represents no recording data.

The [December 17 edition](../data/2026-12-17.json) adds 59 DVIDS posters, 295 PDF first pages and 16 images. Poppler rendered page one at up to 600 pixels on the longer edge, followed by WebP encoding at quality 88. The image previews use WebP quality 90 with a 1,200-pixel limit. Thirteen FBI images are digital renderings. The other three are NASA STS-80 images. See the [attachment hashes](../data/mirror/2026-12-17.json) and [image preview hashes](../data/featured.json).

The six locally rendered June first pages come from the following attachments.

- [DOW-UAP-D017_General_Correspondence_Of_Sandia.pdf](documents/1TTvyAWFIjSA28ZNuWbWLGe75fsCWbfs1.webp)
- [342_hs1-416511228_box186_319.1-flying-discs-1949.pdf](documents/1r2CE7AwsaJCodBz_IFWolYff02x5UaoQ.webp)
- [38_143685_box7_incident_summaries_173-233.pdf](documents/13InA80zqT9cN06PNgGBDsL19o6_jg-KC.webp)
- [65_hs1-834228961_62-hq-83894_section_6.pdf](documents/1iHT8fM2F4FP5wV2V_NCXAeueYgjflx1Z.webp)
- [65_hs1-834228961_62-hq-83894_section_8.pdf](documents/1-La2T_iW9gQnLPujWURVbsGSNc_upA3C.webp)
- [65_hs1-834228961_62-hq-83894_section_10.pdf](documents/1oS31A_2vhRHRWNOPaVK92BgfCC3QvHeV.webp)

The previews were collected on December 17, 2026. Use the source record and full attachment to examine the evidence. Preview checksums identify the display files only.

## Related project previews

- **PURSUE Archive** · [FBI Photo A6](featured/fbi-photo-a006.webp), released May 8, 2026. The [PURSUE catalogue](https://war-gov-ufo-release-1.vercel.app/data.json?v=3) lists the same [government PNG](https://www.war.gov/medialink/ufo/release_1/fbi-photo-a6.png) as record [FBI-Photo-A006](https://www.war.gov/UFO/#FBI-Photo-A006). The card reuses the [verified gallery preview](#featured-archive-previews), including the original redactions.
- **UFO Evidence** · [Salem, Massachusetts, July 16, 1952](related/salem-1952.jpg). Photograph by Shell Alpert, U.S. Coast Guard. The [UFO Evidence entry, photo 51](http://ufoevidence.org/photographs/section/1950s/Photo51.htm) credits Patrick Gross, *UFOs at Close Sight*. The [580 × 468 JPEG](http://ufoevidence.org/photographs/photosmain/Salem1952.jpg) is reproduced unchanged. See also the [Coast Guard chronology](https://www.history.uscg.mil/research/chronology/).
- **UAP Trace** · [Screenshot of the registry overview](related/uap-trace-overview.webp), captured from [UAP Trace](https://uaptrace.org/) on December 17, 2026. The figures reflect the site at capture time.
- **1I/ʻOumuamua Investigations** · [eso1737b.jpg](eso1737b.jpg) · ESO/K. Meech et al., [combined deep image of ʻOumuamua](https://www.eso.org/public/images/eso1737b/), 20 November 2017. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) under [ESO’s terms](https://www.eso.org/public/copyright/). Unmodified JPEG from the [related project](https://github.com/bormaxi8080/ouamuamua/blob/4bcb73c92d1315d50078fe0ee1ed730f24a0c65c/img/eso1737b.jpg).
- **UFO Sightings** · [Map of reported sightings, 1906–2014](related/ufo-sightings-map.webp). The final frame of [wlouie1’s demonstration](https://github.com/wlouie1/UFO-Sightings/blob/2399f1f1ee7775198f0730784a057d51fceab62a/resources/images/a4ufo_small.gif) of the [interactive map](https://wlouie1.github.io/UFO-Sightings/), saved as lossless WebP. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), tiles © [CARTO](https://carto.com/attributions), rendered with [Leaflet](https://leafletjs.com/).

These previews identify related projects. Only FBI Photo A6 is part of this archive’s June 5 snapshot. The photographs do not establish the cause of the observations.

## Featured archive previews

The 14 WebP files in the [preview configuration](../data/featured.json) are display copies of the indexed Drive attachments. Seven also appear in the slideshow. Each source file was checked against its indexed size and SHA-256. Preview hashes and dimensions are recorded separately. FBI images use lossless WebP at their original dimensions. NASA images were scaled proportionally to 1,200 pixels on the longer side and encoded at quality 90. All original annotations and redactions remain visible.

The configuration stores the record IDs and snapshot date; the [catalogue](https://bormaxi8080.github.io/dow-ufo-archive/) links each preview to its source record, original file and Drive copy.
