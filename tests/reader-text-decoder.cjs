const assert=require('node:assert/strict'),{execFileSync}=require('node:child_process'),{decode}=require('../reader-text-decoder.js');
const fixtures=JSON.parse(execFileSync('python3',['-c',`
import base64,json
text='제목 : 한글 도서 (English title)\\r\\n저자 : 테스트 똠 뷁\\r\\n[제 1장]\\r\\n옛날 한글 전자책입니다.'
standard='제목 : 한글 도서\\r\\n저자 : 테스트\\r\\n제 1장 첫 문장.'
hangul=''.join(chr(n) for n in range(0xac00,0xd7a4))
def entry(t,e,bom=b''):
 return dict(text=t,data=base64.b64encode(bom+t.encode(e)).decode())
print(json.dumps({
 'cp949':entry(text,'cp949'), 'euc-kr':entry(standard,'euc-kr'),
 'utf8':entry(text,'utf-8'), 'utf8bom':entry(text,'utf-8',b'\\xef\\xbb\\xbf'),
 'utf16le':entry(text,'utf-16-le'), 'utf16le_bom':entry(text,'utf-16-le',b'\\xff\\xfe'),
 'utf16be':entry(text,'utf-16-be'), 'utf16be_bom':entry(text,'utf-16-be',b'\\xfe\\xff'),
 'utf32le':entry(text,'utf-32-le'), 'utf32le_bom':entry(text,'utf-32-le',b'\\xff\\xfe\\x00\\x00'),
 'utf32be':entry(text,'utf-32-be'), 'utf32be_bom':entry(text,'utf-32-be',b'\\x00\\x00\\xfe\\xff'),
 'all_hangul':entry(hangul,'cp949'), 'latin':entry('Café résumé — voilà','cp1252')
}))
`],{encoding:'utf8',maxBuffer:2*1024*1024}));
const expected={cp949:'euc-kr','euc-kr':'euc-kr',utf8:'utf-8',utf8bom:'utf-8',utf16le:'utf-16le',utf16le_bom:'utf-16le',utf16be:'utf-16be',utf16be_bom:'utf-16be',utf32le:'utf-32le',utf32le_bom:'utf-32le',utf32be:'utf-32be',utf32be_bom:'utf-32be',all_hangul:'euc-kr',latin:'windows-1252'};
for(const [name,f] of Object.entries(fixtures)){
 const result=decode(Buffer.from(f.data,'base64'));assert.equal(result.encoding,expected[name],name);assert.equal(result.text,f.text,name);assert.equal(result.warning,'',name);
}
const cp949=Buffer.from(fixtures.cp949.data,'base64');
assert.equal(decode(cp949,{encoding:'cp949'}).text,fixtures.cp949.text);
assert.match(decode(cp949,{encoding:'utf-8'}).warning,/문자/);
assert.equal(decode(cp949,{encoding:'auto'}).text,fixtures.cp949.text);
assert.equal(decode(Buffer.from('ASCII only')).encoding,'utf-8');
assert.equal(decode(Buffer.alloc(0)).text,'');
assert.match(decode(Buffer.from('원본 � 오류')).warning,/손상/);
assert.throws(()=>decode(Buffer.from([0,1,2,3,4,0,1])),/인코딩|NUL/);
const malformed=Buffer.concat([cp949,Buffer.from([255]),cp949]);
const repaired=decode(malformed);
assert.equal(repaired.encoding,'euc-kr');assert.match(repaired.warning,/손상/);assert.ok(repaired.text.includes('똠 뷁'));
console.log('Text decoding: UTF-8/16/32 BOM and no BOM, CP949/EUC-KR (all 11,172 Hangul syllables), Windows-1252, manual override and damaged bytes passed.');
