import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {networkInterfaces} from 'node:os';
import {extname} from 'node:path';

// Only the public game files are exposed, even with --lan.
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
const paths=new Set(['index.html','style.css','audio/nocturne.m4a','audio/midnight.m4a',
  ...Array.from(html.matchAll(/(?:href|src|srcset)="((?:src|art)\/[^"]+)"/g),m=>m[1])]);
const mime={'.js':'text/javascript; charset=utf-8','.html':'text/html; charset=utf-8',
  '.css':'text/css; charset=utf-8','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.m4a':'audio/mp4'};
const port=Number(process.env.PORT||8077);
const local=process.argv.includes('--lan');
const server=createServer((req,res)=>{
  const url=req.url.split('?')[0];
  const name=url==='/'?'index.html':url.slice(1);
  if(!paths.has(name)||!['GET','HEAD'].includes(req.method)) {
    res.writeHead(404);res.end('Not found');return;
  }
  let bytes;
  try {bytes=readFileSync(new URL(name,import.meta.url));} catch {
    res.writeHead(404);res.end('Not found');return;
  }
  const length=bytes.length;
  const headers={'Content-Type':mime[extname(name)],'Accept-Ranges':'bytes','Cache-Control':'no-cache',
    'X-Content-Type-Options':'nosniff'};
  const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
  if(range) {
    const from=Number(range[1]);
    const to=Math.min(length-1,range[2]?Number(range[2]):length-1);
    if(from>to||from>=length){
      res.writeHead(416,{'Content-Range':'bytes */'+length});res.end();return;
    }
    bytes=bytes.subarray(from,to+1);
    headers['Content-Range']='bytes '+from+'-'+to+'/'+length;
  }
  res.writeHead(range?206:200,{...headers,'Content-Length':bytes.length});
  res.end(req.method==='HEAD'?undefined:bytes);
});
server.listen(port,local?'0.0.0.0':'127.0.0.1',()=>{
  console.log('Vesper is running at http://127.0.0.1:'+port+'/');
  if(local) for(const devices of Object.values(networkInterfaces())) {
    for(const dev of devices||[])if(!dev.internal && dev.family==='IPv4' && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(dev.address))
      console.log('On the same network, open http://'+dev.address+':'+port+'/');
  }
});
