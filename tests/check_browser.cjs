/* Run with: node tests/check_browser.cjs (Playwright is a test-only dependency). */
const assert = require("node:assert/strict");
const http = require("node:http");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const root = path.resolve(__dirname, "..");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript",
  ".css": "text/css", ".webp": "image/webp", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };
const server = http.createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    const file = path.resolve(root, "." + (pathname === "/" ? "/index.html" : pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    const bytes = await fs.readFile(file);
    res.writeHead(200, {"Content-Type":types[path.extname(file)] || "application/octet-stream",
      "Cache-Control":"no-store"}).end(bytes);
  } catch { res.writeHead(404).end(); }
});
async function check() {
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
  const base = "http://127.0.0.1:" + server.address().port + "/";
  const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {});
  try {
    const theme = await browser.newPage({ colorScheme:"dark" });
    // Simulate a browser reusing the pre-theme stylesheet at its original URL.
    await theme.route(base+"web/archive.css", route => route.fulfill({
      contentType:"text/css", body:"body{background:#101719}"
    }));
    const background = () => theme.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await theme.goto(base);
    const toggle = theme.locator("#theme-toggle");
    const scheme = () => theme.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
    assert.equal(await scheme(), "dark");
    const darkBackground = await background();
    await theme.emulateMedia({colorScheme:"light"});
    await theme.waitForFunction(() => document.documentElement.dataset.theme === "light");
    assert.equal(await toggle.getAttribute("aria-label"), "Switch to dark theme");
    const lightBackground = await background();
    assert.notEqual(lightBackground, darkBackground);
    await toggle.press("Enter");
    assert.equal(await background(), darkBackground);
    assert.equal(await scheme(), "dark");
    await theme.reload();
    assert.equal(await scheme(), "dark");
    await theme.goto(base+"ru.html");
    assert.equal(await scheme(), "dark");
    await toggle.click();
    assert.equal(await background(), lightBackground);
    await theme.emulateMedia({colorScheme:"dark"});
    await theme.goto(base);
    assert.equal(await scheme(), "light");
    await theme.addInitScript(() => Object.defineProperty(window,"localStorage",{
      get(){ throw new DOMException("Storage disabled","SecurityError"); }
    }));
    await theme.reload();
    assert.equal(await scheme(), "dark");
    await toggle.click();
    assert.equal(await scheme(), "light");
    await theme.close();

    for (const width of [1440, 390, 320]) {
      const page = await browser.newPage({ viewport:{width,height:900}, reducedMotion:"reduce",
        colorScheme:"light", hasTouch:width<500 });
      const errors=[];
      page.on("pageerror", e=>errors.push(e.message));
      await page.goto(base);
      const switcher = page.locator("#theme-toggle");
      const box = await switcher.boundingBox();
      assert.ok(box && box.width >= 44 && box.x >= 0 && box.x + box.width <= width);
      await switcher.click();
      assert.equal(await switcher.getAttribute("aria-label"), "Switch to light theme");
      await switcher.click();
      const slides=await page.evaluate(()=>window.ARCHIVE.featured.slides);
      const gallery=page.locator("#featured");
      const active=()=>page.locator("#featured-dots [aria-current=true]").getAttribute("aria-label");
      const status=()=>page.locator("#featured-status").textContent();
      assert.equal(await status(),"1 / 7");
      assert.equal(await page.locator("#featured-play").getAttribute("aria-label"),"Play slideshow");
      const captures = await page.evaluate(() => window.ARCHIVE.snapshots.map(s => s.info));
      assert.equal(await page.locator("#snapshot option").count(), captures.length);
      for (const [index, info] of captures.entries()) {
        if (captures.length > 1) await page.selectOption("#snapshot", String(index));
        assert.equal(await page.locator(".record").count(), Math.min(12, info.records));
        const coverage = await page.locator("#coverage").textContent();
        assert.ok(coverage.includes(info.mirror_files + " of " + info.files + " distinct files"));
      }
      if (captures.length > 1) await page.goto(base);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,"horizontal overflow at "+width);
      const projects = [
        ["PURSUE Archive", "https://war-gov-ufo-release-1.vercel.app/"],
        ["UFO Evidence", "http://ufoevidence.org/"],
        ["UAP Trace", "https://uaptrace.org/"]
      ];
      async function checkProjects(container) {
        const cards = page.locator(container + " .related-cards");
        assert.equal(await cards.locator("a").count(), projects.length);
        for (const [name, url] of projects) {
          const card = cards.locator('a[href="' + url + '"]');
          assert.ok(await card.isVisible(), name);
          assert.ok((await card.textContent()).includes(name));
          assert.ok((await card.locator("span").last().innerText()).length > 50);
          assert.equal(await card.getAttribute("target"), "_blank");
          assert.equal(await card.getAttribute("rel"), "noopener noreferrer");
          const caption = card.locator("figcaption");
          assert.ok(await caption.isVisible());
          assert.ok(await caption.evaluate(el => el.scrollWidth <= el.clientWidth + 1), name);
          await card.locator("img").evaluate(img => img.decode());
          assert.equal(await card.locator("img").evaluate(img => getComputedStyle(img).objectFit), "contain");
        }
        assert.ok(await cards.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      }
      await checkProjects("#related");
      if (width === 1440) {
        await page.setViewportSize({width:800,height:900});
        await checkProjects("#related");
        await page.setViewportSize({width,height:900});
      }
      await page.locator("#sources").click();
      await checkProjects("#content");
      for (const preview of ["eso1737b.jpg", "related/archive-regions.svg"]) {
        const image = page.locator('#content .project img[src="img/' + preview + '"]');
        assert.ok(await image.isVisible(), preview);
        await image.evaluate(img => img.decode());
      }
      await page.locator("#close").click();
      await page.locator("#detail").waitFor({state:"hidden"});
      // Verify external destinations without contacting the payment service.
      const supportURL = "https://buymeacoffee.com/osintech";
      const checkSupport = async selector => {
        const link = page.locator(selector);
        assert.ok(await link.isVisible(), selector);
        assert.equal(await link.getAttribute("href"), supportURL);
        assert.equal(await link.getAttribute("target"), "_blank");
        assert.equal(await link.getAttribute("rel"), "noopener noreferrer");
      };
      for (const selector of ["header .coffee", "footer .coffee"]) {
        await checkSupport(selector);
        assert.ok(await page.locator(selector + " img").evaluate(img => img.naturalWidth > 0));
      }
      await page.locator("#about").click();
      await checkSupport("#content a[href*='buymeacoffee.com']");
      await page.locator("#close").click();
      await page.locator("#detail").waitFor({state:"hidden"});
      const bounds=await gallery.boundingBox();
      assert.ok(bounds.x>=0 && bounds.x+bounds.width<=width+1,"gallery overflow");
      await page.locator("#featured-prev").click();
      assert.equal(await status(),"7 / 7");
      await page.locator("#featured-next").press("ArrowRight");
      assert.equal(await status(),"1 / 7");
      for (let i=0;i<slides.length;i++) {
        await page.locator(".featured-dot").nth(i).click();
        assert.match(await active(),new RegExp("Show slide "+(i+1)+":"));
        const slide=slides[i];
        await page.waitForFunction(({w,h})=>{
          const img=document.querySelector("#featured-stage img");
          return img?.complete && img.naturalWidth===w && img.naturalHeight===h;
        },{w:slide.width,h:slide.height});
        const url=new URL(await page.locator("#featured-image-link").getAttribute("href"));
        assert.equal(url.searchParams.get("record"),slide.record_id);
        assert.equal(url.searchParams.get("snapshot"),slide.snapshot);
        assert.equal(await page.locator("#featured-title").getAttribute("href"),url.href);
        // Exercise both the image link and caption link, and browser history.
        await page.locator(i%2 ? "#featured-title" : "#featured-image-link").click();
        await page.waitForURL(url.href);
        await page.locator("#detail").waitFor({state:"visible"});
        assert.equal(await page.locator("#dialog-title").textContent(),slide.title);
        assert.match(await page.locator("#content").textContent(),new RegExp(slide.record_id));
        assert.equal(await page.getByRole("link",{name:"Drive copy ↗",exact:true}).count(),1);
        if (i===0) {
          await page.goBack(); await page.locator("#detail").waitFor({state:"hidden"});
          await page.goForward(); await page.locator("#detail").waitFor({state:"visible"});
        }
        await page.locator("#close").click();
        await page.waitForURL(base);
        await page.locator("#detail").waitFor({state:"hidden"});
      }
      if(width===390) {
        await page.locator(".featured-dot").nth(0).click();
        await page.evaluate(()=>{
          const stage=document.getElementById("featured-stage");
          for (const [type,x] of [["pointerdown",200],["pointerup",90]]) {
            stage.dispatchEvent(new PointerEvent(type,{pointerId:5,pointerType:"touch",clientX:x,clientY:90,bubbles:true}));
          }
          const click=new MouseEvent("click",{bubbles:true,cancelable:true});
          document.getElementById("featured-image-link").dispatchEvent(click);
          if(!click.defaultPrevented) throw new Error("Swipe followed its link");
        });
        assert.equal(await status(),"2 / 7");
        assert.equal(await page.locator("#detail").isVisible(),false);
      }
      if (width === 1440) {
        for (const [code, pattern] of [
          ["photo-redistribution-warning", /Photo restriction.+page [23]/],
          ["third-party-photo-credit", /Reuters.+page 6/],
          ["local-authority-review", /Local law enforcement record/],
        ]) {
          const key = await page.evaluate(code => Object.keys(window.ARCHIVE_RIGHTS)
            .find(k => k.startsWith("2026-12-17/") && window.ARCHIVE_RIGHTS[k][0] === code), code);
          assert.ok(key, code);
          await page.goto(base + "?snapshot=2026-12-17&record=" + encodeURIComponent(key.slice(11)));
          assert.match(await page.locator("#detail .rights-review").innerText(), pattern);
        }
      }
      // A copied permalink opens directly, and dismissing it stays on this page.
      const first=slides[0];
      const direct=base+"?snapshot="+first.snapshot+"&record="+encodeURIComponent(first.record_id);
      await page.goto(direct);
      assert.equal(await page.locator("#dialog-title").textContent(),first.title);
      await page.keyboard.press("Escape");
      await page.waitForURL(base+"?snapshot="+first.snapshot);
      await page.locator("#detail").waitFor({state:"hidden"});
      // Existing filtering, links, and the catalogue remain available.
      await page.locator("#search").fill("Apollo 12");
      const selection = await page.evaluate(() => location.href);
      assert.equal(new URL(selection).searchParams.get("q"), "Apollo 12");
      assert.ok(await page.locator(".record").count()>0);
      const entry=page.locator(".record").first();
      const target=await entry.getAttribute("href");
      await entry.click(); await page.waitForURL(target);
      assert.equal(await page.locator("#detail").isVisible(),true);
      await page.locator("#close").click();
      await page.waitForURL(selection);
      assert.equal(await page.locator("#search").inputValue(), "Apollo 12");
      if (width < 500) {
        await page.locator("#toggle").click();
        await page.selectOption("#location","Moon");
        await page.locator("#show-results").click();
        assert.equal(await page.locator("#filters").isVisible(), false);
        const toolbar = await page.evaluate(() => ["toggle","sort","share"].map(id =>
          document.getElementById(id).getBoundingClientRect().top));
        assert.ok(Math.max(...toolbar)-Math.min(...toolbar)<15, "wrapped toolbar");
      }
      await page.goto(base+"?snapshot=missing&record=unknown");
      assert.match(await page.locator("#route-status").textContent(),/Snapshot not found/);
      assert.equal(await page.locator("#detail").isVisible(),false);
      assert.deepEqual(errors,[]);
      console.log("PASS browser UI",width,"px: 7 slide links, previews, history, direct links, filters");
      await page.close();
    }

    const june = await browser.newPage({reducedMotion:"reduce"});
    const juneURL = base + "?snapshot=2026-06-05";
    await june.goto(juneURL);
    for (const query of ["NASA Apollo", "Apollo 17", '"Apollo 17"', "  apollo   NASA ", "Kazakhstan", "260508-O-D0360-1071"]) {
      await june.locator("#search").fill(query);
      const expected = execFileSync("python3", ["scripts/export_csv.py", "data/2026-06-05.json", "--query", query],
        {cwd:root, encoding:"utf8"});
      assert.equal(await june.evaluate(() => serialize(results, "csv")), expected, query);
    }
    const count = () => june.locator("#count").innerText();
    await june.selectOption("#field", "virin");
    assert.equal(await count(), "1 record");
    await june.locator("#search").fill("1007720");
    await june.selectOption("#field", "dvids");
    assert.equal(await count(), "2 records");
    await june.locator(".reset").click();
    await june.selectOption("#location","Kazakhstan");
    assert.equal(await count(), "2 records");
    await june.selectOption("#location","");
    await june.locator("#from").fill("1949-01-01");
    await june.locator("#to").fill("1949-12-31");
    assert.equal(await count(), "1 record");
    assert.match(await june.locator(".record").innerText(), /Sandia/i);
    await june.locator("#from").fill("1950-01-01");
    assert.ok(await june.locator("#share").isDisabled());
    assert.ok(await june.locator("#csv").isDisabled());
    await june.locator(".reset").first().click();
    await june.selectOption("#date-field","release");
    await june.locator("#from").fill("2026-05-08");
    await june.locator("#to").fill("2026-05-08");
    assert.equal(await count(), "158 records");
    await june.locator("#linked").check();
    await june.selectOption("#sort","title");
    await june.locator("#pages button").last().click();
    const sharedURL = await june.evaluate(() => location.href);
    const ids = () => june.locator(".record").evaluateAll(links => links.map(a => new URL(a.href).searchParams.get("record")));
    const before = await ids();
    assert.equal(new URL(sharedURL).searchParams.get("page"),"2");
    // Simulate an unavailable clipboard without modifying the system clipboard.
    await june.evaluate(() => Object.defineProperty(navigator,"clipboard",{value:undefined,configurable:true}));
    await june.locator("#share").click();
    assert.equal(await june.locator("#share-url").inputValue(),sharedURL);
    await june.reload();
    assert.deepEqual(await ids(),before);
    assert.equal(await june.locator("#sort").inputValue(),"title");
    assert.ok(await june.locator("#linked").isChecked());
    await june.goto(juneURL + "&q=DOW-UAP-D032#catalogue");
    const listURL = await june.evaluate(() => location.href);
    await june.locator(".record").first().click();
    const reportURL = await june.evaluate(() => location.href);
    await june.getByRole("button",{name:"Related (3) ↓"}).click();
    const related = june.locator(".record-links a");
    assert.equal(await related.count(),3);
    await related.first().click();
    assert.match(await june.locator("#dialog-title").textContent(),/PR031/);
    assert.equal(await related.count(),3);
    await june.goBack();
    assert.equal(await june.evaluate(() => location.href),reportURL);
    await june.goForward();
    await june.keyboard.press("Escape");
    await june.waitForURL(listURL);
    assert.equal(await count(),"1 record");
    console.log("PASS identifiers, dates, shared search, related records and history");
    // Serve only local previews, then simulate a failed request for one original.
    await june.route("https://www.war.gov/**", route => route.abort());
    const images = await june.evaluate(() => capture.rows.filter(r => r.document_kind === "image").map(r => r.id));
    for (const id of images) {
      await june.goto(juneURL + "&record=" + encodeURIComponent(id));
      const preview = june.locator("#content img");
      await preview.evaluate(img => img.decode());
      assert.ok(await preview.evaluate(img => img.naturalWidth === Number(img.getAttribute("width")) &&
        img.naturalHeight === Number(img.getAttribute("height"))));
    }
    await june.getByRole("button", {name:"Load image from the source"}).click();
    const fallback = june.getByRole("link", {name:"Open the Drive copy ↗"});
    await fallback.waitFor({state:"visible"});
    assert.equal(await fallback.getAttribute("href"), await june.getByRole("link", {name:"Drive copy ↗",exact:true}).getAttribute("href"));
    await june.close();
    console.log("PASS multi-word search, local image previews and Drive fallback");

    // Test the viewer without depending on the media hosts or a Drive account.
    const media = await browser.newPage({reducedMotion:"reduce"});
    const mediaErrors = [];
    media.on("pageerror", e => mediaErrors.push(e.message));
    let requests = 0;
    await media.route("https://drive.google.com/**", route => {
      requests++;
      return route.fulfill({contentType:"text/html",body:"<p>Preview</p>"});
    });
    await media.route("https://*.cloudfront.net/**", route => {
      requests++;
      if (route.request().resourceType() !== "media") return route.abort();
      // One second of silent 8 kHz PCM to exercise actual HTML audio playback.
      const wav = Buffer.alloc(16044);
      wav.write("RIFF"); wav.writeUInt32LE(wav.length-8,4); wav.write("WAVEfmt ",8);
      wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22);
      wav.writeUInt32LE(8000,24); wav.writeUInt32LE(16000,28); wav.writeUInt16LE(2,32);
      wav.writeUInt16LE(16,34); wav.write("data",36); wav.writeUInt32LE(wav.length-44,40);
      return route.fulfill({contentType:"audio/wav",body:wav});
    });
    await media.goto(juneURL);
    await media.locator("#gallery-link").click();
    await media.waitForSelector(".media-card");
    assert.equal(await media.locator(".media-card").count(),12);
    assert.equal(await media.locator("#featured").isVisible(),false);
    for (const width of [1280, 800, 390, 320]) {
      await media.setViewportSize({width,height:900});
      assert.ok(await media.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"gallery "+width);
    }
    assert.equal(requests,0);
    const cards=media.locator(".media-card");
    await cards.first().click();
    const video=media.locator("#content video");
    assert.equal(await video.getAttribute("preload"),"none");
    assert.ok(await video.evaluate(v => v.controls && v.playsInline && v.poster.endsWith("1007706.jpg")));
    assert.equal(await media.locator("#previous-record").isDisabled(),true);
    const previous=await video.elementHandle();
    await media.keyboard.press("ArrowRight");
    assert.equal(await media.locator("#position").textContent(),"2 / 222");
    assert.ok(await previous.evaluate(v => v.paused && !v.isConnected && !v.hasAttribute("src")));
    await media.goBack();
    await media.locator("#detail").waitFor({state:"hidden"});
    assert.equal(requests,0);
    await media.locator('[data-kind=audio]').click();
    await cards.first().click();
    const audio = media.locator("#content audio");
    await audio.evaluate(async p => { p.muted=true; await p.play(); });
    assert.ok(await audio.evaluate(p=>p.controls && p.readyState>=2));
    const stream=await audio.elementHandle();
    await media.getByRole("button",{name:"Use Drive player"}).click();
    assert.ok(await stream.evaluate(p=>p.paused && !p.hasAttribute("src")));
    await media.frameLocator("#content iframe").getByText("Preview").waitFor();
    await media.locator("#next-record").click();
    assert.equal(await media.locator("iframe").count(),0);
    await media.locator("#close").click();
    await media.waitForURL(/type=audio#gallery$/);
    await media.locator('[data-kind=audio]').click();
    await media.locator('[data-kind=pdf]').click();
    await cards.first().click();
    await media.locator(".player img").evaluate(img=>img.decode());
    assert.equal(await media.locator("iframe").count(),0);
    await media.getByRole("button",{name:"Preview PDF"}).click();
    await media.frameLocator("#content iframe").getByText("Preview").waitFor();
    const copy=await media.getByRole("link",{name:"Drive copy ↗",exact:true}).getAttribute("href");
    assert.equal(await media.locator("iframe").getAttribute("src"),copy.split("/view")[0]+"/preview");
    await media.locator("#close").click();
    await media.waitForURL(/type=pdf#gallery$/);
    assert.equal(await media.locator("iframe").count(),0);
    await media.locator('[data-kind=pdf]').click();
    await media.locator('[data-kind=image]').click();
    const photosURL = await media.evaluate(() => location.href);
    await cards.last().click();
    await media.getByRole("button",{name:"Full screen"}).click();
    await media.locator("#detail.photo-view").waitFor();
    await media.locator("#next-record").click();
    assert.equal(await media.locator("#position").innerText(),"13 / 14");
    assert.ok(await media.locator(".photo-view .photo img").isVisible());
    await media.getByRole("button",{name:"Exit full screen"}).click();
    await media.locator("#close").click();
    await media.waitForURL(photosURL);
    await media.locator("#pages button").last().click();
    await media.reload();
    assert.equal(await cards.count(),2);
    await cards.last().click();
    assert.ok(await media.locator("#next-record").isDisabled());
    await media.reload();
    assert.equal(await media.locator("#position").innerText(),"14 / 14");
    await media.keyboard.press("Escape");
    await media.locator("#list-link").click();
    await media.waitForSelector(".record");
    assert.equal(await media.locator(".record").count(),2);
    assert.deepEqual(mediaErrors,[]);
    await media.close();
    console.log("PASS gallery, playback, PDF preview, fullscreen, cleanup, page boundaries and history");

    const explorer = await browser.newPage({reducedMotion:"reduce"});
    const issues = [];
    explorer.on("pageerror", error => issues.push(error.message));
    await explorer.goto(juneURL);
    await explorer.locator("#explore-link").click();
    await explorer.waitForSelector(".world");
    const mapped = () => explorer.locator(".map-pin").evaluateAll(pins =>
      pins.reduce((n,pin)=>n+Number(pin.textContent),0));
    assert.equal(await mapped(),112);
    await explorer.getByRole("button",{name:"Zoom in"}).click();
    assert.ok(await explorer.locator(".world .land").evaluate(el=>el.style.width==="200%"));
    await explorer.getByRole("button",{name:"World",exact:true}).click();
    await explorer.locator(".map-pin.cluster").first().click();
    await explorer.locator(".map-places button").first().click();
    const area = new URL(await explorer.evaluate(() => location.href)).searchParams.get("location");
    assert.ok(area);
    assert.ok(await explorer.evaluate(place=>results.length && results.every(r=>r.incident_location===place),area));
    await explorer.goto(juneURL+"#map");
    await explorer.locator("#analysis select").selectOption("Moon");
    assert.equal(await explorer.locator("#count").innerText(),"8 records");
    assert.equal(await mapped(),0);
    const lunar = await explorer.evaluate(() => location.href);
    await explorer.locator(".record").first().click();
    assert.equal(new URL(await explorer.evaluate(() => location.href)).hash,"#map");
    await explorer.goBack();
    assert.equal(await explorer.evaluate(() => location.href),lunar);
    await explorer.locator(".views a[href='#statistics']").click();
    await explorer.waitForSelector(".metrics");
    assert.equal(await explorer.locator("#count").innerText(),"8 records");
    await explorer.goto(juneURL+"#statistics");
    assert.deepEqual(await explorer.locator(".metrics dd").allTextContents(),["221","8.326 GB","157","59"]);
    await explorer.locator(".stat-bar").filter({hasText:"NASA"}).click();
    assert.equal(await explorer.locator("#count").innerText(),"22 records");
    await explorer.reload();
    assert.equal(await explorer.locator("#count").innerText(),"22 records");
    await explorer.goto(juneURL+"#timeline");
    assert.match(await explorer.locator(".incident-label").first().textContent(),/1945/);
    await explorer.locator("#analysis select").selectOption("2025");
    assert.ok(Number(new URL(await explorer.evaluate(() => location.href)).searchParams.get("page"))>1);
    await explorer.locator("[data-decade=Undated]").click();
    assert.equal(await explorer.locator("#count").innerText(),"65 records");
    await explorer.locator("#search").fill("no-matches-zzzz");
    assert.equal(await explorer.locator("#analysis").isVisible(),false);
    for (const width of [320,390,800,1280]) {
      await explorer.setViewportSize({width,height:950});
      for (const section of ["map","timeline","statistics"]) {
        await explorer.goto(juneURL+"#"+section);
        assert.ok(await explorer.locator("#analysis").isVisible());
        assert.ok(await explorer.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
          [...document.querySelectorAll(".decade-chart,.views,#analysis")].every(el=>el.scrollWidth<=el.clientWidth+1)),
          section+" overflow at "+width);
      }
    }
    assert.deepEqual(issues,[]);
    await explorer.close();
    console.log("PASS map clusters and zoom, statistics, timeline, shared filters and narrow screens");

    const library = await browser.newPage({viewport:{width:390,height:860},reducedMotion:"reduce"});
    const clickTool = name=>library.getByRole("button",{name,exact:true}).click();
    await library.goto(base);
    await library.locator(".record").first().click();
    const recordURLSaved = library.url();
    await clickTool("Bookmark");
    await clickTool("Notes & collections");
    await library.getByLabel("Research note").fill("Private <tag> & notes");
    await library.getByLabel("Collection name").fill("Reading list");
    await clickTool("Create collection");
    await library.reload();
    await library.locator("#close").click();
    await library.locator("#research").click();
    assert.equal(await library.locator(".research-item p").textContent(),"Private <tag> & notes");
    assert.equal(await library.locator(".research-item tag").count(),0);
    async function downloadTool(name) {
      const ready = library.waitForEvent("download");
      await clickTool(name);
      return fs.readFile(await (await ready).path());
    }
    const backup = await downloadTool("Download backup");
    const bib = (await downloadTool("BibTeX")).toString();
    assert.ok(bib.includes("@misc{") && !bib.includes("Private"));
    await clickTool("Remove");
    assert.equal(await library.locator(".research-item").count(),0);
    library.once("dialog",dialog=>dialog.accept());
    await library.locator('.research-footer input').setInputFiles({
      name:"backup.json",mimeType:"application/json",buffer:backup});
    await library.locator(".research-item").waitFor();
    await clickTool("Collections");
    await library.locator(".research-group").click();
    assert.ok((await downloadTool("RIS")).toString().includes("TY  - GEN"));
    const saved = new URL(await library.locator(".research-item a").getAttribute("href"));
    assert.equal(saved.searchParams.get("record"),new URL(recordURLSaved).searchParams.get("record"));
    await clickTool("History");
    await clickTool("Pause history");
    library.once("dialog",dialog=>dialog.accept());
    await clickTool("Clear history");
    await library.goto(recordURLSaved);
    await library.locator("#close").click();
    await library.locator("#research").click();
    await clickTool("History");
    assert.equal(await library.locator(".research-item").count(),0);
    await library.close();
    console.log("PASS local research, backup restore and citation downloads");

    const updates = await browser.newPage({reducedMotion:"reduce"});
    const updateErrors = [];
    updates.on("pageerror",e=>updateErrors.push(e.message));
    await updates.goto(base+"?snapshot=2026-12-17#updates");
    assert.equal(await updates.locator(".release-choice").count(),9);
    assert.match(await updates.locator(".release-panel").innerText(),/380 new and 51 updated/);
    await updates.locator(".release-choice").first().click();
    assert.equal(await updates.locator("#count").innerText(),"81 records");
    await updates.goto(base+"?snapshot=2026-12-17&type=image#gallery");
    assert.equal(await updates.locator("#count").innerText(),"30 records");
    await updates.goto(juneURL);
    await updates.locator("#updates-link").click();
    await updates.locator("#updates-panel").waitFor();
    assert.equal(await updates.locator("link[rel=alternate][type=\"application/atom+xml\"]").getAttribute("href"),"feed.xml");
    assert.equal(await updates.locator(".release-choice").count(),2);
    for (const width of [320,390,800,1280]) {
      await updates.setViewportSize({width,height:900});
      assert.ok(await updates.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
        [...document.querySelectorAll("#updates-panel,nav,.check-report,.release-panel")].every(el=>el.scrollWidth<=el.clientWidth+1)));
    }
    const file = updates.waitForEvent("download");
    await updates.locator(".release-panel .exports button").last().click();
    const records = JSON.parse(await fs.readFile(await (await file).path(),"utf8"));
    assert.equal(records.length,64);
    assert.ok(records.every(r=>r.release_date==="5/22/26"));
    await updates.locator(".release-choice").first().click();
    assert.equal(await updates.locator("#count").innerText(),"64 records");
    await updates.reload();
    assert.equal(await updates.locator("#rows .change-badge").count(),12);
    await updates.locator(".record").first().click();
    await updates.keyboard.press("Escape");
    await updates.waitForURL(url=>url.hash==="#updates" && !url.searchParams.has("record"));
    await updates.locator(".release-choice").last().click();
    assert.equal(await updates.locator("#count").innerText(),"158 records");
    assert.equal(await updates.locator("#rows .change-badge").count(),0);
    // Exercise the comparison UI with a synthetic earlier edition in memory.
    await updates.evaluate(()=>{
      const earlier=structuredClone(capture);
      earlier.info.date="2026-05-01";
      snapshots.push(earlier);
      document.getElementById("snapshot").add(new Option("Earlier",String(snapshots.length-1)));
      window.ARCHIVE_HISTORY[capture.info.date][earlier.info.date]=[
        {status:"Modified",id:capture.rows[0].id,title:capture.rows[0].title,fields:["agency"]},
        {status:"Removed",id:earlier.rows[1].id,title:earlier.rows[1].title,fields:[]}
      ];
      document.getElementById("snapshot").value=String(snapshots.length-1);
      selectSnapshot();
      document.getElementById("snapshot").value=String(snapshots.findIndex(s=>s.info.date==="2026-06-05"));
      selectSnapshot();
    });
    assert.equal(await updates.locator(".release-panel details").count(),3);
    const delta = updates.waitForEvent("download");
    await updates.locator(".release-panel .exports button").first().click();
    const csv = await fs.readFile(await (await delta).path(),"utf8");
    assert.ok(csv.includes(",Modified,") && csv.includes(",Removed,"));
    await updates.locator(".release-panel summary").last().click();
    await updates.locator(".release-panel details").last().locator("a").click();
    await updates.waitForURL(url=>url.searchParams.get("snapshot")==="2026-05-01");
    assert.ok(await updates.locator("#detail").isVisible());
    assert.deepEqual(updateErrors,[]);
    await updates.close();
    console.log("PASS updates, release selection, comparison exports and historical record links");

    // Run the 8-second timers using Playwright's controlled clock.
    const auto = await browser.newPage({viewport:{width:1280,height:900},reducedMotion:"no-preference"});
    await auto.clock.install();
    await auto.goto(base);
    await auto.clock.fastForward(8100);
    assert.equal(await auto.locator("#featured-status").textContent(),"2 / 7");
    await auto.locator("#featured-stage").hover();
    await auto.clock.fastForward(17000);
    assert.equal(await auto.locator("#featured-status").textContent(),"2 / 7");
    await auto.mouse.move(0,0);
    await auto.clock.fastForward(8100);
    assert.equal(await auto.locator("#featured-status").textContent(),"3 / 7");
    await auto.locator("#featured-play").click();
    await auto.mouse.move(0,0);
    await auto.locator("#search").focus();
    await auto.clock.fastForward(17000);
    assert.equal(await auto.locator("#featured-status").textContent(),"3 / 7");
    await auto.close();
    console.log("PASS autoplay, hover pause and explicit pause");

    // The generated site also opens without a server.
    const offline=await browser.newPage({reducedMotion:"reduce"});
    await offline.goto(pathToFileURL(path.join(root,"index.html")).href);
    await offline.locator("#featured-image-link").click();
    await offline.locator("#detail").waitFor({state:"visible"});
    assert.match(await offline.locator("#dialog-title").textContent(),/Apollo 12/);
    await offline.goto(pathToFileURL(path.join(root,"index.html")).href+"#map");
    await offline.waitForSelector(".map-pin");
    await offline.evaluate(async () => {
      const land = new Image();
      land.src = "img/land.svg";
      await land.decode();
    });
    await offline.goto(pathToFileURL(path.join(root,"index.html")).href+"#catalogue");
    assert.equal(await offline.evaluate(()=>Boolean(window.PDF_PAGES)),false);
    await offline.locator("#pdf-toggle").click();
    await offline.locator("#search").fill('"Project Blue Book"');
    await offline.locator(".pdf-snippet mark").first().waitFor();
    const result = offline.locator(".record").first();
    await result.click();
    await offline.locator(".page-text mark.current").waitFor();
    assert.match(await offline.locator(".pdf-reader a").getAttribute("href"),/#page=\d+$/);
    await offline.getByRole("button",{name:"Next match",exact:true}).click();
    const txt = offline.waitForEvent("download");
    await offline.getByRole("button",{name:"Download TXT"}).click();
    assert.match(await fs.readFile(await (await txt).path(),"utf8"),/^Page 1 /);
    await offline.close();
    console.log("PASS offline file:// record navigation");
  } finally { await browser.close(); }
}
check().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>server.close());
