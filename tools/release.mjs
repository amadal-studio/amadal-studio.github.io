// Stamps sw.js with the file list and a hash of their content, so browsers notice a new version.
// node tools/release.mjs            update sw.js
// node tools/release.mjs --single   also write a one-file preview to dist/ (opens with a double-click, no install)
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,readdirSync,mkdirSync} from 'node:fs';
const root=new URL('../',import.meta.url),read=f=>readFileSync(new URL(f,root));
const files=['index.html','manifest.webmanifest',...['app','lib','icons'].flatMap(d=>readdirSync(new URL(d+'/',root)).filter(f=>/\.(js|png)$/.test(f)).sort().map(f=>d+'/'+f))];
const hash=createHash('sha256');for(const f of files)hash.update(f).update(read(f));
const build=hash.digest('hex').slice(0,12);
const sw=read('sw.js').toString().replace(/const BUILD='.*';/,()=>`const BUILD='${build}';`).replace(/const FILES=\[[^\]]*\];/,()=>`const FILES=${JSON.stringify(files)};`);
writeFileSync(new URL('sw.js',root),sw);console.log('Build',build,'-',files.length,'files');
if(process.argv.includes('--single')){
 const inline=f=>'<script>'+read(f).toString().replace(/<\/script/gi,'<\\/script')+'</script>';
 const libs=files.filter(f=>f.startsWith('lib/')).sort((a,b)=>a.includes('aac')-b.includes('aac')).map(inline).join('\n');
 const page=read('index.html').toString().replace(/<link rel="manifest"[^>]*>/,'').replace(/<script src="(app\/[^"]+)"><\/script>/g,(_,f)=>(f==='app/motion.js'?libs+'\n':'')+inline(f));
 mkdirSync(new URL('dist/',root),{recursive:true});writeFileSync(new URL('dist/amadal-studio-preview.html',root),page);console.log('dist/amadal-studio-preview.html')
}
