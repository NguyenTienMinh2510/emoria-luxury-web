import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {parse} from '@babel/parser';
import {JSDOM} from 'jsdom';
import {createMatcher,loadDictionary,startTranslator,stopTranslator,tr} from '../src/i18n/translator.js';
import {QUESTION_POOL,formatMatchQuestion} from '../src/services/matchQuestionBank.js';

const VIETNAMESE=/[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]/i;
const dictionaryFile=path.join('src','i18n','en.json');
const dictionary=JSON.parse(fs.readFileSync(dictionaryFile,'utf8'));
// Proper names read the same in English.
const ALLOWED=new Set(['Cody Nam Võ','EMORIA x Cody Nam Võ','Đặng Trần Nhậm','EMORIA x Đặng Trần Nhậm','Minh Hoàng','Bảo Trâm','Hồng Ánh','Khánh An','Hương Giang','Đức Huy','Thanh Nhã','Minh & Thảo','emoria.vn/kỷ-niệm']);

const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(path.join(dir,entry.name)):/\.(jsx?|mjs|json)$/.test(entry.name)?[path.join(dir,entry.name)]:[]);
export function extract(source,file){
  const found=[],add=text=>{const key=text.normalize('NFC').replace(/\s+/g,' ').trim();if(VIETNAMESE.test(key))found.push(key);};
  if(file.endsWith('.json')){
    const visit=value=>{if(typeof value==='string')add(value);else if(value&&typeof value==='object')Object.values(value).forEach(visit);};
    visit(JSON.parse(source));return found;
  }
  const visit=node=>{
    if(!node||typeof node!=='object')return;
    if(Array.isArray(node))return node.forEach(visit);
    if(node.type==='CallExpression'){
      if(['t','tBilingual'].includes(node.callee.name))return node.arguments.slice(2).forEach(visit);
      if(node.callee.object?.name==='console')return;
    }
    if(node.type==='JSXOpeningElement'&&node.name.name==='BilingualText')return;
    if(node.type==='StringLiteral'||node.type==='JSXText')add(node.value);
    if(node.type==='TemplateLiteral'){
      add(node.quasis.map((quasi,index)=>quasi.value.cooked+(index<node.expressions.length?`{${index}}`:'')).join(''));
      return node.expressions.forEach(visit);
    }
    for(const key in node)if(!/^(loc|extra|leadingComments|trailingComments|innerComments)$/.test(key))visit(node[key]);
  };
  visit(parse(source,{sourceType:'module',plugins:['jsx']}).program);
  return found;
}

assert.deepEqual(extract("t('Có','Yes');const a='Chưa dịch',b=`Còn ${n} món`;",'x.js'),['Chưa dịch','Còn {0} món'],'the extractor sees unwrapped text only');
const missing=new Map();
for(const file of ['src','server','api'].flatMap(walk))if(file!==dictionaryFile)
  for(const key of extract(fs.readFileSync(file,'utf8'),file))if(!Object.hasOwn(dictionary,key)&&!ALLOWED.has(key))missing.set(key,file);
assert.equal(missing.size,0,`Vietnamese text without English. Wrap it in t(vi,en) or add it to src/i18n/en.json:\n${[...missing].map(([key,file])=>`  ${file}: ${key}`).join('\n')}`);

const placeholders=text=>[...new Set(text.match(/\{\w+\}/g)||[])].sort();
for(const [key,value] of Object.entries(dictionary)){
  assert.ok(value.trim(),`Empty translation: ${key}`);
  assert.deepEqual(placeholders(value),placeholders(key),`Placeholders differ: ${key}`);
}
console.log(`PASS i18n coverage: ${Object.keys(dictionary).length} entries, no untranslated text, placeholders match.`);

const match=createMatcher(dictionary);
assert.equal(match('  Đang\n  tải...  '),'  Loading...  ','exact match ignores inner whitespace and keeps the outer');
assert.equal(match('Đang tải...'.normalize('NFD')),'Loading...');
assert.equal(match('Câu hỏi số 3 chưa có nội dung.'),'Question 3 has no text yet.');
assert.equal(match('Thêm Khung ảnh'),'Add Photo frame','a captured dictionary key is translated');
assert.equal(match('Kỷ niệm 2'),'Memory 2');
assert.equal(match('250.000 đ'),'250.000 ₫');
for(const text of ['Thêm yêu em mỗi ngày','cùng Hồng','của mẹ','Kỷ niệm đầu tiên ở Huế','Chúng mình gặp nhau hôm trời mưa','Hello, Nguyễn'])
  assert.equal(match(text),text,'user text stays as written');
assert.equal(match('constructor'),'constructor');

let named=0;
for(const {text,options} of Object.values(QUESTION_POOL).flat()){
  const question=formatMatchQuestion(text,'Hồng Đào','Tuấn'),shown=match(question);
  assert.notEqual(shown,question,'Bank question stays Vietnamese');
  if(shown.includes('Hồng Đào'))named++;
  for(const option of options)if(VIETNAMESE.test(option))assert.notEqual(match(option),option,'Bank option stays Vietnamese');
}
assert.ok(named>50,'names are kept inside translated bank questions');
assert.equal(match(formatMatchQuestion('{partner} thích kiểu quà nhỏ nào nhất?','An','An')),'What kind of little gift does An (invited player) like best?');
console.log('PASS i18n matcher: exact, pattern, captured value, bank question with names, unknown text.');

const dom=new JSDOM('<title>Cửa hàng</title><body><p id="a"> Đóng </p><input id="i" placeholder="Mật khẩu" value="Đóng"><p translate="no" title="Đóng">Đóng</p><textarea>Đóng</textarea><div contenteditable="true">Đóng</div></body>');
Object.assign(globalThis,{document:dom.window.document,MutationObserver:dom.window.MutationObserver});
const {body}=document,settle=()=>new Promise(resolve=>setImmediate(resolve)),p=document.getElementById('a'),text=p.firstChild,input=document.getElementById('i');
const original=body.innerHTML;
await loadDictionary(async()=>({default:dictionary}));await startTranslator();
assert.equal(text.nodeValue,' Close ');assert.equal(input.placeholder,'Password');assert.equal(input.value,'Đóng');
assert.equal(document.title,'Store');assert.equal(tr('Đóng'),'Close');
assert.equal(body.querySelector('[translate="no"]').outerHTML,'<p translate="no" title="Đóng">Đóng</p>');
assert.equal(body.querySelector('textarea').value,'Đóng');assert.equal(body.querySelector('[contenteditable]').textContent,'Đóng');
text.nodeValue='Hủy';input.setAttribute('placeholder','Đóng');const late=document.createElement('p');late.innerHTML='<b title="Đóng">Mở</b>';body.append(late);await settle();
assert.equal(text.nodeValue,'Cancel');assert.equal(p.firstChild,text,'the text node is kept');assert.equal(input.placeholder,'Close');assert.equal(late.innerHTML,'<b title="Close">Open</b>');
text.nodeValue='Close';await settle(); // the app itself now shows English text
late.firstChild.firstChild.nodeValue='Đang lưu...'; // changed just before switching back
stopTranslator();
assert.equal(text.nodeValue,'Close','a stale original is not restored');assert.equal(input.placeholder,'Đóng');
assert.equal(late.innerHTML,'<b title="Đóng">Đang lưu...</b>');assert.equal(document.title,'Cửa hàng');assert.equal(tr('Đóng'),'Đóng');
late.remove();text.nodeValue=' Đóng ';input.setAttribute('placeholder','Mật khẩu');assert.equal(body.innerHTML,original);
const pending=startTranslator();stopTranslator();await pending;assert.equal(text.nodeValue,' Đóng ','switching back while loading leaves Vietnamese');
dom.window.close();
console.log('PASS i18n DOM: text, attributes, protected areas, React updates and restore.');
