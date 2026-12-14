const http=require("http"),fs=require("fs"),path=require("path");
const root=__dirname,types={".html":"text/html",".css":"text/css",".js":"text/javascript",".json":"application/json",".svg":"image/svg+xml",".png":"image/png",".webmanifest":"application/manifest+json"};
http.createServer((q,r)=>{let p=q.url.split("?")[0];if(p==="/")p="/index.html";const f=path.join(root,p);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end("nf")}r.writeHead(200,{"Content-Type":types[path.extname(f)]||"text/plain"});r.end(d)})}).listen(8765,()=>console.log("Ordinal running at http://localhost:8765"));
