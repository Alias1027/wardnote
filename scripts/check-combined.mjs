// Integration checks only; neither runtime nor device/clinical validation is implied.
import {VERSION,UI_REVISION} from '../browser-pwa/app/public/domain.js';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {resolve, dirname, relative, sep} from 'node:path';
import {createHash} from 'node:crypto';
import {verifyManifest} from '../browser-pwa/scripts/release.mjs';

const root=resolve(import.meta.dirname,'..');
const read=p=>readFileSync(resolve(root,p),'utf8').replace(/\r\n/g,'\n');
const {files:names,uiRevision}=JSON.parse(read('scripts/public-files.json'));
assert.equal(uiRevision,UI_REVISION);
assert.ok(read('browser-pwa/app/public/sw.js').includes("'wardnote-shell-v"+VERSION+'-'+UI_REVISION+"'"));
const publicSet=new Set(names);
const mainFiles=JSON.parse(read('browser-pwa/scripts/release-files.json'));
assert.equal(verifyManifest(resolve(root,'browser-pwa')),mainFiles.length);
assert.deepEqual(JSON.parse(read('browser-pwa/release-manifest.json')).files.map(f=>f.path),mainFiles);
assert.equal(JSON.parse(read('browser-pwa/release-manifest.json')).version,JSON.parse(read('browser-pwa/app/package.json')).version);

// Cross-platform parity belongs to the combined repository, not the standalone web package.
for(const name of ['style.css','care.js','care-text.js','transfer.js','patient-qr.js','follow.js','record-validation.js','voice-conversation.js','voice-routing.js','continuity.js','domain.js','patient-brief.js','worksheet-ui.js',
  'continuity-ui.js','patient-brief-ui.js','accounts.js','backup-segments.js','offline-store.js',
  'translations.js',...names.filter(n=>n.startsWith('web/locales/')).map(n=>n.slice(4))])assert.equal(read('browser-pwa/app/public/'+name),read('web/'+name),name);

// Offline has no team client. Only its precache entry may differ.
assert.ok(!publicSet.has('web/ward-team.js'));
assert.ok(read('browser-pwa/app/public/sw.js').includes("'/ward-team.js',"));
assert.equal(read('web/sw.js'),read('browser-pwa/app/public/sw.js').replace("'/ward-team.js',",''));
let linkCount=0;
for(const name of names.filter(n=>n.endsWith('.md'))){
  const text=read(name).replace(/```[\s\S]*?```/g,'');
  for(const match of text.matchAll(/\]\(([^\s)]+)(?:\s+"[^"]*")?\)/g)){
    const link=match[1].replace(/^<|>$/g,'');
    if(/^(https?:|mailto:|#)/i.test(link))continue;
    const target=decodeURIComponent(link.split('#')[0]);
    const path=relative(root,resolve(root,dirname(name),target)).split(sep).join('/');
    assert.ok(publicSet.has(path),`${name}: unpublished relative link ${link}`);
    assert.ok(existsSync(resolve(root,path)),path);
    linkCount++;
  }
}
const pdfManifest=JSON.parse(read('pdf-templates/v007/manifest.json'));
assert.equal(pdfManifest.format,'wardnote-pdf-originals/1');
assert.equal(pdfManifest.files.length,8);
assert.equal(pdfManifest.files.reduce((sum,f)=>sum+f.pages,0),12);
assert.equal(new Set(pdfManifest.files.map(f=>f.locale+':'+f.kind)).size,8);
for(const item of pdfManifest.files){
  const name='pdf-templates/v007/'+item.file;
  assert.ok(publicSet.has(name),name);
  const bytes=readFileSync(resolve(root,name));
  assert.equal(bytes.length,item.bytes,name);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),item.sha256,name);
  assert.ok(bytes.subarray(0,5).equals(Buffer.from('%PDF-')),name);
  assert.ok(read('pdf-templates/v007/SHA256SUMS.txt').includes(item.sha256+'  '+item.file));
}
const urls=name=>new Set([...read(name).matchAll(/\]\((https:\/\/[^\s)]+)\)/g)].map(m=>m[1]));
assert.deepEqual([...urls('README.md')].sort(),[...urls('README.en.md')].sort());
assert.equal(read('LICENSE').slice(read('LICENSE').indexOf('1. Scope and licensor')),read('browser-pwa/LICENSE').slice(read('browser-pwa/LICENSE').indexOf('1. Scope and licensor')));
const workflow=read('.github/workflows/main-project-ci.yml');
assert.ok(workflow.includes('working-directory: browser-pwa\n'));
assert.equal((workflow.match(/working-directory: browser-pwa\/app/g)||[]).length,4);
assert.ok(workflow.includes('os: [ubuntu-latest, windows-latest, macos-latest]'));
for(const command of ['npm test','node scripts/release.mjs --check','node scripts/release.mjs --zip','node scripts/test-package.mjs','npm run test:browser'])assert.ok(workflow.includes('run: '+command));
assert.doesNotMatch(workflow,/secrets\.|gh release|git push/);
console.log(JSON.stringify({status:'passed',mainSourceFiles:mainFiles.length,mainUIRevision:UI_REVISION,historicalReleaseAssets:'preserved' ,publicFiles:names.length,originalPDFs:8,pdfPages:12,relativeMarkdownLinks:linkCount,bilingualDownloadDestinations:'equal',licenseTerms:'equal',scope:'Combined source manifests, full bilingual copy, links and workflow paths; not device or clinical validation'}));
