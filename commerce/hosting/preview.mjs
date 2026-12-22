// ROVAH Commerce only. Run from the extracted preview bundle with Node 22+.
import {spawnSync} from 'node:child_process';
import {cpSync, mkdtempSync, readdirSync, readFileSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';

const owner = 'k9country', slug = 'rovah-commerce', fullName = '@' + owner + '/' + slug;
const park = '3838e3ff-be64-471d-8aab-158c8b679321';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const dist = new URL('./dist/', import.meta.url);
// One line per tested file: "<sha256>  dist/<path>"
const hashes = new Map(readFileSync(new URL('./files.sha256', import.meta.url), 'utf8').trim().split(/\r?\n/).map(l => [l.slice(66).replace(/^\*/,''), l.slice(0,64)]));
const digest = hashes.get('dist/index.html');
const selfTest = process.argv[2] === '--self-test';
const env = {...process.env, EAS_NO_VCS:'1', NO_COLOR:'1', EXPO_NO_TELEMETRY:'1'};
delete env.FORCE_COLOR;
const staging = mkdtempSync(join(tmpdir(), 'rovah-shop-'));

function checkId(id) {
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id) || id === park)
    throw Error('Unexpected Expo ID. Upload blocked.');
  return id;
}
function findId(text) {
  // Pinned CLI, no --account or --force. Non-interactive init only reports the existing match.
  const match = text.match(/Existing project found: @k9country\/rovah-commerce \(ID: ([0-9a-f-]+)\)/);
  if (!match) throw Error('Cannot verify the existing ROVAH Commerce project. No project was created.');
  return checkId(match[1]);
}
function checkTarget(text,id) {
  checkId(id);
  if (!text.split(/\r?\n/).some(l => /^fullName\s+@k9country\/rovah-commerce$/.test(l.trim())) ||
      !text.split(/\r?\n/).some(l => l.trim().split(/\s+/).join(' ') === 'ID ' + id))
    throw Error('Expo returned a different project. Upload blocked.');
}
function checkUrl(value) {
  const url = new URL(value);
  if (!/^https:\/\/rovah-commerce--[a-z0-9-]+\.expo\.app\/?$/.test(url.href))
    throw Error('Unexpected preview URL. Check the commerce hosting dashboard.');
  return url.href;
}
function eas(args, interactive=false) {
  // Only fixed commands from this file reach the Windows command interpreter.
  const r = spawnSync('eas', args, {cwd:staging, env, encoding:'utf8',
    shell:process.platform==='win32', stdio:interactive?'inherit':['ignore','pipe','inherit']});
  if (r.error) throw r.error;
  if (r.status!==0) throw Error('Expo command failed: ' + args[0]);
  return r.stdout;
}
function prepare(id) {
  const expo = {name:'ROVAH COMMERCE', owner, slug, version:'1.0.0', web:{output:'static'}};
  if (id) expo.extra = {eas:{projectId:checkId(id)}};
  writeFileSync(join(staging,'app.json'), JSON.stringify({expo}));
  writeFileSync(join(staging,'package.json'), JSON.stringify({name:slug, private:true, version:'1.0.0'}));
}
async function run() {
  if (Number(process.versions.node.split('.')[0])<22) throw Error('Use Node.js 22 or newer.');
  const files = readdirSync(dist,{recursive:true,withFileTypes:true}).filter(f => f.isFile());
  if (!digest || files.length!==hashes.size || [...hashes].some(([path,hash]) => sha(readFileSync(new URL('./'+path, import.meta.url)))!==hash))
    throw Error('The storefront differs from the tested files. Extract the ZIP again.');
  cpSync(dist,join(staging,'dist'),{recursive:true});
  prepare();
  if (selfTest) {
    const id = '11111111-1111-4111-a111-111111111111';
    assert.equal(findId('Existing project found: '+fullName+' (ID: '+id+'). Use --force flag'),id);
    assert.throws(()=>findId('Project does not exist'));
    assert.throws(()=>findId('Existing project found: @k9country/k9-country (ID: '+park+')'));
    assert.throws(()=>prepare(park));
    assert.throws(()=>checkTarget('fullName  @k9country/k9-country\nID '+id,id));
    checkTarget('fullName  '+fullName+'\nID    '+id,id);
    assert.throws(()=>checkUrl('https://rovah.dog'));
    assert.throws(()=>checkUrl('https://rovah-commerce.expo.app'));
    checkUrl('https://rovah-commerce--abc123.expo.app');
    assert.equal(sha(readFileSync(join(staging,'dist','index.html'))),digest);
    console.log('Preview staging, identity, preview URL and wrong-target checks passed.');
    return;
  }
  const who = () => {
    const r = spawnSync('eas',['whoami','--json','--non-interactive'],{cwd:staging,env,
      shell:process.platform==='win32',encoding:'utf8',stdio:['ignore','pipe','inherit']});
    if (!r.stdout) throw Error('Could not check Expo login. Check Node.js and internet access.');
    return JSON.parse(r.stdout);
  };
  let user = who();
  if (user.status==='signed-out') {
    console.log('Sign in directly with Expo in your browser.');
    eas(['login','--browser'],true);
    user=who();
  }
  if (user.status!=='signed-in'||!user.accounts?.some(a=>a.name===owner))
    throw Error('Expo access to k9country is required. No deployment made.');
  const lookup = spawnSync('eas',['init','--non-interactive','--no-icon'],{cwd:staging,env,
    shell:process.platform==='win32',encoding:'utf8'});
  const id = findId(lookup.stdout+'\n'+lookup.stderr);
  prepare(id);
  checkTarget(eas(['project:info']),id);
  console.log('Verified '+fullName+'   Project ID '+id);
  console.log('Uploading only the tested shop preview. No production alias or DNS changes.');
  const result = JSON.parse(eas(['deploy','--non-interactive','--json','--export-dir','dist']));
  const url = checkUrl(result.url);
  console.log('Expo preview: '+url);
  for(let i=0;i<6;i++){
    try {
      const res=await fetch(url,{signal:AbortSignal.timeout(12000),redirect:'error'});
      if(res.ok && sha(Buffer.from(await res.arrayBuffer()))===digest){
        console.log('Verified the hosted shop matches the tested page.');
        if(process.platform==='win32') spawnSync('rundll32.exe',['url.dll,FileProtocolHandler',url]);
        return;
      }
    } catch {}
    await wait(2500);
  }
  throw Error('Expo returned a preview URL but its contents could not be verified. Check the link above.');
}
try { await run(); }
catch (e) { console.error(e.message); process.exitCode=1; }
finally { rmSync(staging,{recursive:true,force:true}); }
