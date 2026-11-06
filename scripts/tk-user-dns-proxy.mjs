import http from 'node:http';
import net from 'node:net';
import {Resolver} from 'node:dns';

const resolver=new Resolver();resolver.setServers(['1.1.1.1']);
const proxy=http.createServer((_request,response)=>{response.writeHead(405,{'Content-Type':'text/plain; charset=utf-8'});response.end('CONNECT only')});
proxy.on('connect',(request,client,head)=>{const separator=String(request.url||'').lastIndexOf(':'),hostname=String(request.url||'').slice(0,separator).toLowerCase(),port=Number(String(request.url||'').slice(separator+1));if(!hostname.endsWith('.chatgpt.site')||port!==443){client.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');return}resolver.resolve4(hostname,(error,addresses)=>{if(error||!addresses?.length){client.end('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n');return}const upstream=net.connect({host:addresses[0],port},()=>{client.write('HTTP/1.1 200 Connection Established\r\nProxy-Agent: TK-Local-DNS\r\n\r\n');if(head.length)upstream.write(head);upstream.pipe(client);client.pipe(upstream)});const close=()=>{upstream.destroy();client.destroy()};upstream.on('error',close);client.on('error',close)})});
proxy.listen(17824,'127.0.0.1');
const pac=http.createServer((_request,response)=>{response.writeHead(200,{'Content-Type':'application/x-ns-proxy-autoconfig','Cache-Control':'no-store'});response.end('function FindProxyForURL(url, host) { if (dnsDomainIs(host, ".chatgpt.site")) return "PROXY 127.0.0.1:17824"; return "DIRECT"; }')});
pac.listen(17825,'127.0.0.1',()=>process.stdout.write('TK_USER_DNS_PROXY_READY\n'));

