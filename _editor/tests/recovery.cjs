// Standalone rehearsal. Only synthetic rows in two new temporary Wrangler
// workspaces. Never read a deployed database, personal .env or session data.
const {strict:assert}=require('node:assert')
const {execFileSync}=require('node:child_process')
const {readFileSync,writeFileSync,mkdirSync,mkdtempSync,rmSync}=require('node:fs')
const {join,dirname}=require('node:path')
const {tmpdir}=require('node:os')
const {randomBytes}=require('node:crypto')
const sharp=require('sharp')
const cli=join(dirname(require.resolve('wrangler/package.json')),'bin/wrangler.js')
const name='restore-rehearsal'
async function test(){
  const temp=mkdtempSync(join(tmpdir(),'scope-recovery-'))
  const source=join(temp,'source'),target=join(temp,'target')
  const dump=join(temp,'snapshot.sql')
  const config={name,compatibility_date:'2026-11-01',d1_databases:[{
    binding:'TEST_DB',database_name:name,database_id:'00000000-0000-0000-0000-000000000000'
  }]}
  const local=(cwd,operation,...args)=>execFileSync(process.execPath,
    [cli,'d1',operation,name,'--local',...args],{cwd,encoding:'utf8',maxBuffer:8000000,
      env:{...process.env,WRANGLER_SEND_METRICS:'false'}})
  try{
    for(const dir of [source,target]){
      mkdirSync(dir)
      writeFileSync(join(dir,'wrangler.jsonc'),JSON.stringify(config))
    }
    const image=await sharp(randomBytes(880*880*3),{raw:{width:880,height:880,channels:3}})
      .jpeg({quality:87}).toBuffer()
    assert.ok(image.length>100000&&image.length<=640000)
    const id='a'.repeat(32),slug='post-'+'1'.repeat(20)
    const {prepare}=await import('../tools/prepare-restore.mjs')
    const draft=JSON.stringify({title:"保存テスト ' 1",headline:'',summary:'',areas:[],keywords:[],related:[],
      blocks:[...Array.from({length:4},()=>({type:'paragraph',text:"仮の試験 '😀;,".repeat(1300)})),{type:'image',id,alt:'仮の画像',caption:'試験専用'}]})
    const init=readFileSync(join(__dirname,'../.build/init.sql'),'utf8')
    const seed=join(temp,'test.sql')
    writeFileSync(seed,init+
      "INSERT INTO entries VALUES ('"+slug+"',2,'',NULL,NULL,1,123);\n"+
      draft.match(/.{1,12000}/gu).map(chunk=>
        "UPDATE entries SET draft=draft||'"+chunk.replaceAll("'","''")+"' WHERE slug='"+slug+"';\n").join('')+
      "INSERT INTO media VALUES ('"+id+"','"+slug+"','image/jpeg','');\n"+
      image.toString('base64').match(/.{1,60000}/g).map(chunk=>
        "UPDATE media SET content=content||'"+chunk+"' WHERE id='"+id+"';\n").join('')+
      "INSERT INTO article_opens VALUES ('button-support',9,3);\n")
    local(source,'execute','--file',seed)
    local(source,'export','--output',dump)
    const prepared=join(temp,'copy.restore.sql')
    const unsupported=join(temp,'unexpected.sql')
    writeFileSync(unsupported,"INSERT INTO other VALUES ('"+'a'.repeat(100000)+"');")
    await assert.rejects(prepare(unsupported,prepared),/想定外/)
    const original=readFileSync(dump)
    assert.equal(await prepare(dump,prepared),2)
    assert.ok(readFileSync(dump).equals(original))
    await assert.rejects(prepare(dump,prepared),{code:'EEXIST'})
    const max=Math.max(...readFileSync(prepared,'utf8').split('\n').map(s=>Buffer.byteLength(s)))
    assert.ok(max<=90000)
    console.log('Draft bytes',Buffer.byteLength(draft),'longest statement bytes',max)
    local(target,'execute','--file',prepared)
    const inspect=dir=>JSON.parse(local(dir,'execute','--json','--command',
      'SELECT * FROM entries ORDER BY slug; SELECT * FROM media; SELECT * FROM article_opens; '+
      'SELECT (SELECT count(*) FROM sessions) s,(SELECT count(*) FROM attempts) a; PRAGMA foreign_key_check;'
    )).map(r=>r.results)
    const recovered=inspect(target)
    assert.deepEqual(recovered,inspect(source))
    const [entries,media,opens,auth,violations]=recovered
    assert.equal(entries.length,3)
    const row=entries.find(r=>r.slug===slug)
    assert.equal(row.draft,draft)
    assert.equal(row.published,null)
    assert.equal(row.listing,null)
    assert.equal(media.length,1)
    assert.equal(media[0].slug,slug)
    assert.ok(image.equals(Buffer.from(media[0].content,'base64')))
    assert.deepEqual(opens,[{slug:'button-support',web_opens:9,search_opens:3}])
    assert.deepEqual(auth,[{s:0,a:0}])
    assert.deepEqual(violations,[])
    console.log('Local SQL export and restore passed:',image.length,'image bytes, all 5 tables, draft isolation, counters and foreign keys.')
  }finally{rmSync(temp,{recursive:true,force:true})}
}
test().catch(e=>{console.error(e.message.slice(0,500));process.exitCode=1})
