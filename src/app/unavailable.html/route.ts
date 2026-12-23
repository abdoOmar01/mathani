import { withBase } from "@/lib/base-path";
import { CANT_LOAD as T, CANT_LOAD_CSS, CANT_LOAD_MARK } from "@/lib/cant-load";
import { settingsBootScript } from "@/lib/prefs";

export const dynamic = "force-static"; // static export

// Runs in the page, under the address of the one that could not be loaded: names it if it is a mushaf
// page, and opens it once it can be: asked for with no-store, the service worker tries the network first,
// and answers from its copies only if the page has been saved since.
const script = `(function(){
var $=function(id){return document.getElementById(id)},T=${JSON.stringify(T)},busy=false;
var m=/\\/page\\/(\\d+)\\/?$/.exec(location.pathname);
if(m){var n=m[1].replace(/\\d/g,function(d){return "٠١٢٣٤٥٦٧٨٩"[d]});$("what").textContent="الصفحة "+n;$("what").hidden=false}
function why(){$("why").textContent=navigator.onLine?T.silent:T.offline}
function retry(asked){
  if(busy)return;busy=true;
  if(asked){$("retry").disabled=true;$("status").textContent=T.retrying}
  var c=new AbortController(),t=setTimeout(function(){c.abort()},10000);
  fetch(location.pathname,{cache:"no-store",signal:c.signal}).then(function(r){return r.text()}).then(function(){location.reload()}).catch(function(){
    busy=false;why();
    if(asked){$("retry").disabled=false;$("status").textContent=T.still}
  }).then(function(){clearTimeout(t)});
}
why();
$("retry").onclick=function(){retry(true)};
if(history.length>1){$("back").hidden=false;$("back").onclick=function(){history.back()}}
addEventListener("online",function(){why();retry()});
addEventListener("offline",why);
document.addEventListener("visibilitychange",function(){if(!document.hidden)retry()});
setInterval(function(){if(!document.hidden)retry()},10000);
})()`;

/**
 * out/unavailable.html: what the service worker answers with when a page is neither saved on the device
 * nor to be had from the network. One file with nothing else to load.
 */
export function GET() {
  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${T.title} | مثاني</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="robots" content="noindex">
<script>${settingsBootScript}</script><style>${CANT_LOAD_CSS}</style></head>
<body><main>${CANT_LOAD_MARK}
<h1>${T.title}</h1>
<p id="what" hidden></p>
<p id="why">${T.silent}</p>
<p class="muted">${T.auto}</p>
<div class="row"><button id="retry" class="main" type="button">${T.retry}</button><button id="back" type="button" hidden>${T.back}</button><a class="btn" href="${withBase("/")}">${T.home}</a></div>
<p id="status" class="muted" role="status"></p>
<p class="muted">${T.download.replace(`«${T.offlinePage}»`, `<a href="${withBase("/offline/")}">«${T.offlinePage}»</a>`)}</p>
</main><script>${script}</script></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}
