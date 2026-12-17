// Offline related-project illustration using this archive's own location labels.
const fs = require("node:fs");
const path = require("node:path");
const {anchors} = require("../web/explore.js");
const {documents} = require("../data/2026-12-17.json");
const img = path.resolve(__dirname, "../img");
const land = fs.readFileSync(path.join(img, "land.svg"), "utf8");
const outlines = land.slice(land.indexOf("<g "), land.lastIndexOf("</g>") + 4);
if (!outlines.startsWith("<g ") || !outlines.endsWith("</g>")) throw Error("Missing land layer");
const counts = new Map();
for (const {incident_location: region} of documents) {
  if (Object.hasOwn(anchors, region)) counts.set(region, (counts.get(region) || 0) + 1);
}
const mapped = [...counts.values()].reduce((a, b) => a + b, 0);
const marks = [...counts].sort((a, b) => b[1] - a[1]).map(([name, count]) => {
  const [lon, lat] = anchors[name];
  const radius = (3 + Math.sqrt(count) * 2).toFixed(1);
  return `<circle cx="${360 + 2*lon}" cy="${237 - 2*lat}" r="${radius}"><title>${name}: ${count}</title></circle>`;
});
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="480" viewBox="0 0 720 480" role="img" aria-labelledby="title desc">
<title id="title">Regional labels in this archive · 17 Dec 2026</title>
<desc id="desc">${mapped} of ${documents.length} records match ${counts.size} regional anchors. Larger circles indicate more records. These are approximate label positions, not sighting coordinates.</desc>
<rect width="720" height="480" fill="#0d2326"/>
<g stroke="#244345" stroke-width="1">
${Array.from({length:11},(_,i)=>`<path d="M${60*(i+1)} 65v346"/>`).join("\n")}
${Array.from({length:5},(_,i)=>`<path d="M0 ${117+i*60}h720"/>`).join("\n")}
</g>
<g transform="translate(0 57) scale(.2)">${outlines}</g>
<g fill="#f7bd6a" fill-opacity=".72" stroke="#ffe0a6" stroke-width="1.4">
${marks.join("\n")}
</g>
<g font-family="system-ui,sans-serif" fill="#f2f5ef">
<text x="23" y="42" font-weight="700" font-size="28">Archive regions</text>
<text x="695" y="40" text-anchor="end" font-size="19" fill="#92daca">17 DEC 2026</text>
<text x="23" y="450" font-size="21">${mapped} / ${documents.length} records mapped by regional label</text>
<text x="695" y="450" text-anchor="end" fill="#92daca" font-size="16">Natural Earth</text>
</g>
</svg>
`;
const target = path.join(img, "related/archive-regions.svg");
if (process.argv.includes("--check")) {
  if (fs.readFileSync(target, "utf8") !== svg) throw Error("Run node scripts/regions.cjs");
} else {
  fs.writeFileSync(target, svg);
}
