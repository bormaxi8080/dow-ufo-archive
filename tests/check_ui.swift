import AppKit
import WebKit

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let width = Int(CommandLine.arguments.dropFirst().first ?? "1220") ?? 1220
let dir = URL(fileURLWithPath:FileManager.default.currentDirectoryPath, isDirectory:true)
let config = WKWebViewConfiguration()
config.websiteDataStore = .nonPersistent()
let web = WKWebView(frame:NSRect(x:0,y:0,width:width,height:width < 700 ? 860 : 980), configuration:config)
let entry = dir.appendingPathComponent("index.html")
var finished = false
let checks = """
(()=>{
 const check=(ok, name)=>{ if(!ok)throw Error(name); };
 const id=x=>document.getElementById(x);
 check(capture.info.date==='2026-12-17' && results.length===602,'December default');
 check(capture.rows.every(r=>Object.hasOwn(capture.files,basename(r))),'December Drive links');
 history.replaceState(null,"",location.pathname+"?snapshot=2026-12-17#updates");syncRoute();
 check(document.querySelectorAll('.release-choice').length===9,'release list');
 check(document.querySelector('.release-panel').textContent.includes('380 new and 51 updated'),'June comparison');
 check(innerWidth>=document.body.scrollWidth,'December overflow');
 history.replaceState(null,"",location.pathname+"?snapshot=2026-06-05");syncRoute();
 id('snapshot').value=String(snapshots.findIndex(s=>s.info.date==='2026-06-05'));
 selectSnapshot();
 const report=[innerWidth, document.body.scrollWidth,id('count').innerText];
 check(innerWidth>=document.body.scrollWidth,'overflow');
 check(results.length===222 && document.querySelectorAll('.record').length===12,'initial results');
 check(id('coverage').innerText.includes('Complete mirror: 221 of 221'),'complete mirror label');
 check(capture.rows.every(r=>Object.hasOwn(capture.files,basename(r))),'all record links');
 check(JSON.parse(serialize(results,'json')).length===222,'JSON count');
 check(serialize(results,'csv').split('\\n').length===224,'CSV count');
 id('pages').lastChild.click();check(page===2,'paging');
 id('search').value='kazakhstan';id('search').dispatchEvent(new Event('input'));
 check(results.length===2 && page===1,'keyword');
 id('rows').firstChild.click();check(id('detail').open && id('content').querySelectorAll('a').length>=2,'record');
 history.replaceState(null,'',clearRecordURL(location.href)); id('close').click();reset();
 id('types').querySelector('[data-kind=image]').click();
 check(results.length===14,'image filter');
 id('agencies').querySelector('input[value=NASA]').click();check(results.length===6,'agency');
 id('search').value='no-such-record-zzzzz';id('search').dispatchEvent(new Event('input'));check(!results.length,'empty state');
 id('rows').querySelector('button').click();check(results.length===222,'clear');
 id('mirrored').click();check(new Set(results.map(basename)).size===221 && results.length===222,'drive');reset();
 if (innerWidth<=780) id('toggle').click();
 for (const label of document.querySelectorAll('#filters label')) check(label.getBoundingClientRect().right<=id('filters').getBoundingClientRect().right+1, 'overlapping filters');
 id('decades').querySelector('input[value=Undated]').click();check(results.length===65,'timeline');reset();
 check(decade('1948-1950')==='1940s' && decade('3/18/45')==='1940s' && decade('Late 2025')==='2020s','dates');
 id('sort').value='earliest';id('sort').dispatchEvent(new Event('change'));check(results[0].release_date==='5/8/26','sort');
 id('dates').querySelector('input').click();check(results.length===158,'release filter');reset();
 id('sources').click();check(id('detail').open && id('content').querySelectorAll('a').length>=20,'guide');id('close').click();
 id('about').click();check(id('content').querySelectorAll('[download]').length===2,'about');id('close').click();
 const researchButton = label=>Array.from(id("content").querySelectorAll("button")).find(b=>b.textContent===label);
 id("rows").firstChild.click();
 researchButton('Bookmark').click();
 researchButton('Notes & collections').click();
 const input=id("content").querySelector("textarea");
 input.value="Case notes <tag>"; input.dispatchEvent(new Event("input"));
 const group=id("content").querySelector("form input");
 group.value="My cases";researchButton("Create collection").click();
 check(id("content").querySelector(".collection-choices input").checked,"collection assignment");
 check(id("content").scrollWidth<=id("content").clientWidth+1,"editor overflow");
 history.replaceState(null,'',clearRecordURL(location.href)); id("close").click();
 id("research").click();
 check(id("content").querySelector(".research-item p").textContent===input.value,"saved note");
 researchButton("Collections").click();
 id("content").querySelector(".research-group").click();
 check(id("content").querySelector(".research-item a").href.includes("snapshot=2026-06-05"),"edition link");
 check(id("content").scrollWidth<=id("content").clientWidth+1,"library overflow");
 researchButton("History").click();
 check(id("content").querySelector(".research-item"),"recent records");
 id("close").click();
 history.replaceState(null,'',resultURL().split('#')[0]+'#gallery');syncRoute();
 check(id('featured').hidden && document.querySelectorAll('.media-card').length===12,'gallery');
 check(id('rows').scrollWidth<=id('rows').clientWidth+1,'gallery layout');
 for(const [kind,selector,count] of [['video','video',78],['audio','audio',8],['pdf','.player img',122],['image','.photo img',14]]){
   reset();id('types').querySelector('[data-kind='+kind+']').click();
   check(results.length===count,kind+' count');
   id('rows').firstChild.click();
   const preview=id('content').querySelector(selector);
   check(preview && id('previous-record').disabled && !id('next-record').disabled,kind+' viewer');
   if(kind==='image') id('content').querySelector('.expand-photo').click();
   id('next-record').click();
   check(id('position').textContent==='2 / '+count && !preview.isConnected,kind+' next');
   if(kind==='image') check(id('detail').classList.contains('photo-view'),'full screen');
   if(kind==='video'||kind==='audio') check(preview.paused && !preview.hasAttribute('src'),kind+' cleanup');
   history.replaceState(null,'',clearRecordURL(location.href));id('close').click();
 }
 const exploreView=hash=>{
   history.replaceState(null,"",location.pathname+"?snapshot=2026-06-05#"+hash);syncRoute();
   check(!id('analysis').hidden && view===hash && id('featured').hidden,hash);
   check(id('analysis').scrollWidth<=id('analysis').clientWidth+1,'analysis overflow');
 };
 exploreView('map');
 check([...document.querySelectorAll('.map-pin')].reduce((n,p)=>n+Number(p.textContent),0)===112,'mapped total');
 document.querySelector('.map-pin.cluster').click();
 document.querySelector('.map-places button').click();
 check(results.length>0 && results.every(r=>r.incident_location===id('location').value),'map location filter');
 exploreView('timeline');
 check(id('rows').firstChild.textContent.includes('1945'),'timeline sort');
 const years=id('analysis').querySelector('select');years.value='2025';years.onchange();
 check(page>1 && document.activeElement.textContent.includes('2025'),'jump to year');
 document.querySelector('[data-decade=Undated]').click();
 check(results.length===65,'undated filter');
 exploreView('statistics');
 check(document.querySelector('.metrics dd').textContent==='221','unique file count');
 document.querySelector('.stat-bar').click();check(results.length===131,'agency filter');
 history.replaceState(null,"",location.pathname+"?snapshot=2026-06-05#updates");syncRoute();
 check(!id('updates-panel').hidden && id('analysis').hidden,'updates view');
 check(id('updates-panel').scrollWidth<=id('updates-panel').clientWidth+1,'updates overflow');
 document.querySelector('.release-choice').click();
 check(results.length===64 && document.querySelectorAll('#rows .change-badge').length===12,'new release');
 check(document.querySelector('.check-report progress').max>0,'check report');
 return report.concat('all UI checks passed');
})()
"""
web.loadFileURL(entry, allowingReadAccessTo:dir)
Timer.scheduledTimer(withTimeInterval:0.3,repeats:true){timer in
    if web.isLoading || finished { return }
    finished = true
    web.evaluateJavaScript(checks) { result, error in
        if let error = error as NSError? {
            print(error.userInfo)
            exit(1)
        }
        print(result as Any)
        exit(0)
    }
}
Timer.scheduledTimer(withTimeInterval:20,repeats:false){_ in print("timeout");exit(2)}
app.run()
