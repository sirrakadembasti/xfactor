import JSZip from '../../../backend/node_modules/jszip/lib/index.js';

// All dependencies are Node built-ins. Lock preparation and npm ci need no registry.
export function localAppFixture(port, { testMode = 'passing' } = {}) {
  const manifest = { name: 'xfactor-native-role-fixture', version: '1.0.0', private: true,
    type: 'module', scripts: { build: 'npm run fixture:build', 'fixture:build': 'node build.js', start: 'node server.js',
      test: 'node --test tests/app.test.js', 'xfactor:test:setup': 'node seed.js' } };
  const packageJsonBytes = Buffer.from(JSON.stringify(manifest) + '\n');
  const schema = 'CREATE TABLE IF NOT EXISTS assets (id INTEGER PRIMARY KEY, name TEXT NOT NULL);';
  const page = `<!doctype html><html lang="tr"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:16px;font-family:Arial}button{padding:12px;margin:4px}main{max-width:100%}</style></head><body><main><h1>Varlıklar</h1><p id="account">{{account}}</p><p id="role">{{role}}</p><button id="save">Varlığı kaydet</button><button id="read">Varlıkları listele</button><button id="forbidden">Yasak işlemi dene</button><p id="result" role="status"></p></main><script>
const show=text=>document.querySelector('#result').textContent=text;
document.querySelector('#save').onclick=async()=>{const response=await fetch('/api/assets',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'browser asset'})});show(response.ok?'Kaydedildi':'Erişim reddedildi')};
document.querySelector('#read').onclick=async()=>{const response=await fetch('/api/assets');show(response.ok?'Liste alındı':'Erişim reddedildi')};
document.querySelector('#forbidden').onclick=async()=>{const response=await fetch('/api/forbidden',{method:'POST'});show(response.status===403?'Erişim reddedildi':'Beklenmeyen yanıt')};
</script></body></html>`;
  const files = {
    'package.json': packageJsonBytes,
    'fixture-schema.sql': schema,
    'service-manifest.json': JSON.stringify({ services: { web: { command: 'npm', args: ['run', 'start'], port, healthEndpoint: '/health' } } }),
    'README.md': `# Native role fixture\nNode 22 SQLite; service at localhost:${port}.\n\n\`\`\`sh\nnpm run build\nnpm run start\nnpm run test\n\`\`\`\n`,
    'build.js': `import fs from 'node:fs'; import assert from 'node:assert/strict'; assert.match(fs.readFileSync('server.js','utf8'),/createServer/); fs.mkdirSync('dist',{recursive:true}); fs.writeFileSync('dist/build.json',JSON.stringify({built:true})); console.log('Built fixture');`,
    'src/policy.js': `const permissions = { manager: ['create', 'read'], viewer: ['read'] };
export function can(role, operation) { return (permissions[role] || []).includes(operation); }
export function normalizeAssetName(name) { return name.trim(); }
`,
    'seed.js': `import fs from 'node:fs'; import {DatabaseSync} from 'node:sqlite';
const manager=process.env.XFACTOR_DEMO_PASSWORD_MANAGER; const viewer=process.env.XFACTOR_DEMO_PASSWORD_VIEWER;
if(!manager||!viewer||manager===viewer)throw new Error('Synthetic role credentials required');
fs.writeFileSync('users.json',JSON.stringify({'manager-fixture':{password:manager,role:'manager'},'viewer-fixture':{password:viewer,role:'viewer'}}));
const db=new DatabaseSync('dev.db'); db.exec(fs.readFileSync('fixture-schema.sql','utf8')); db.close(); console.log('Roles and SQLite prepared');`,
    'server.js': `import http from 'node:http'; import fs from 'node:fs'; import {randomUUID} from 'node:crypto'; import {DatabaseSync} from 'node:sqlite'; import {can,normalizeAssetName} from './src/policy.js';
const profiles={manager:{account:'Ayşe Yılmaz',role:'Yönetici'},viewer:{account:'Çağrı Öztürk',role:'İzleyici'}};
const users=JSON.parse(fs.readFileSync('users.json','utf8')); const sessions=new Map(); const db=new DatabaseSync('dev.db');
http.createServer(async(req,res)=>{try{
const chunks=[]; for await(const chunk of req)chunks.push(chunk); const body=Buffer.concat(chunks).toString();
const json=(status,data)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data))};
const session=sessions.get(req.headers.cookie?.match(/session=([^;]+)/)?.[1]);
if(req.url==='/health')return json(200,{ok:true});
if(req.url==='/'&&req.method==='GET'){const profile=profiles[session]||{account:'Giriş yapılmadı',role:''};res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end(${JSON.stringify(page)}.replace('{{account}}',profile.account).replace('{{role}}',profile.role));return}
if(req.url==='/api/auth/login'&&req.method==='POST'){const data=JSON.parse(body||'{}');const user=users[data.username];if(!user||user.password!==data.password)return json(401,{});const token=randomUUID();sessions.set(token,user.role);res.setHeader('set-cookie','session='+token+'; HttpOnly; SameSite=Lax; Path=/');return json(200,{user:{role:user.role}})}
if(req.url==='/api/forbidden')return json(session?403:401,{});
if(req.url==='/api/assets'){if(!session)return json(401,{});if(req.method==='GET')return json(200,db.prepare('SELECT id,name FROM assets ORDER BY id').all());if(req.method==='POST'){if(!can(session,'create'))return json(403,{});const data=JSON.parse(body||'{}');if(typeof data.name!=='string'||!data.name)return json(400,{});const record=db.prepare('INSERT INTO assets(name) VALUES (?)').run(normalizeAssetName(data.name));return json(201,{id:Number(record.lastInsertRowid),name:data.name})}}
return json(404,{});
}catch(error){res.writeHead(500);res.end('Fixture error')}}).listen(${port},'127.0.0.1');`,
    'tests/app.test.js': testMode === 'zero' ? '// Deliberately zero tests.\n' : `import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import {DatabaseSync} from 'node:sqlite'; import {spawn} from 'node:child_process'; import {once} from 'node:events';
// The worker stops its own services before this suite, so the test owns the declared port.
test('build artifact and self-started service on the released port',async()=>{assert.ok(fs.existsSync('dist/build.json'),'Build output is missing. Run "npm run build" first.');assert.equal(JSON.parse(fs.readFileSync('dist/build.json','utf8')).built,true);const server=spawn(process.execPath,['server.js'],{stdio:'ignore'});const exited=once(server,'exit');try{let response;while(!response){assert.equal(server.exitCode,null,'service exited before responding');response=await fetch('http://127.0.0.1:${port}/health').catch(()=>null);if(!response)await new Promise(resolve=>setTimeout(resolve,50))}assert.equal(response.status,200);assert.equal((await response.json()).ok,true)}finally{server.kill();await exited}${testMode === 'failing' ? "assert.fail('Deliberate fixture test failure');" : ''}});
test('SQLite write survives closing and reopening',()=>{let db=new DatabaseSync('dev.db');db.exec('CREATE TABLE IF NOT EXISTS suite_probe (value TEXT)');db.prepare('INSERT INTO suite_probe(value) VALUES (?)').run('persisted');db.close();db=new DatabaseSync('dev.db');assert.equal(db.prepare('SELECT value FROM suite_probe').get().value,'persisted');db.exec('DROP TABLE suite_probe');db.close()});`
  };
  const contract = {
    database: { provider: 'sqlite' }, schemaPath: 'fixture-schema.sql', requireWrite: true,
    api: { baseUrl: `http://127.0.0.1:${port}` },
    browser: { url: `http://127.0.0.1:${port}/`, journey: { steps: [{ action: 'assert_element', selector: 'main' }] }, roleJourneys: [
      { role: 'manager', kind: 'positive', steps: [{ action: 'click', selector: '#save' }], expectedOutcome: { kind: 'success', text: 'Kaydedildi' } },
      { role: 'viewer', kind: 'positive', steps: [{ action: 'click', selector: '#read' }], expectedOutcome: { kind: 'success', text: 'Liste alındı' } },
      ...['manager', 'viewer'].map(role => ({ role, kind: 'negative', steps: [{ action: 'click', selector: '#forbidden' }], expectedOutcome: { kind: 'denied', text: 'Erişim reddedildi' } }))
    ] },
    management: { needed: true, authentication: { apiLogin: { path: '/api/auth/login' } },
      resources: [{ name: 'assets', apiPath: '/api/assets', operations: ['create', 'read'], readAccess: 'authenticated' }],
      roles: [{ name: 'manager', demoUser: { username: 'manager-fixture' }, permissions: [{ resource: 'assets', operations: ['create', 'read'] }] },
        { name: 'viewer', demoUser: { username: 'viewer-fixture' }, permissions: [{ resource: 'assets', operations: ['read'] }] }] }
  };
  return { packageJsonBytes, contract, files, async archive(lockBytes) {
    const zip = new JSZip();
    for (const [name, bytes] of Object.entries({ ...files, 'package-lock.json': lockBytes })) zip.file(name, bytes);
    return zip.generateAsync({ type: 'nodebuffer', platform: 'UNIX', compression: 'STORE' });
  } };
}
