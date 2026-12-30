// Translates Vietnamese UI text that is not wrapped in t(). Only text values and attributes
// change, never the element structure, so React keeps owning the DOM.
const VIETNAMESE=/[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]/i;
const SHORT_VALUE=/^(?:[A-Z]|[\d.,\s]*\d[\d.,\s]*[a-z]{0,3})$/;
const ATTRIBUTES=['placeholder','title','aria-label','alt'];
const normalize=text=>text.normalize('NFC').replace(/\s+/g,' ').trim();

export function createMatcher(dictionary){
  const exact=new Map(Object.entries(dictionary)),patterns=[],cache=new Map();
  for(const [key,value] of exact){
    if(!/\{\w+\}/.test(key))continue;
    const names=[];
    const source=key.split(/(\{\w+\})/).map(part=>{
      const name=/^\{(\w+)\}$/.exec(part)?.[1];
      if(!name)return part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      if(names.includes(name))return `\\${names.indexOf(name)+1}`;
      names.push(name);return '(.*?)';
    }).join('');
    const literal=key.replace(/\{\w+\}/g,'').replace(/\s/g,'').length;
    patterns.push({regex:new RegExp(`^${source}$`),names,value,literal});
  }
  patterns.sort((a,b)=>b.literal-a.literal);
  const find=text=>{
    if(exact.has(text))return exact.get(text);
    for(const {regex,names,value,literal} of patterns){
      const match=regex.exec(text);
      if(!match)continue;
      const captured=match.slice(1);
      // "Thêm {0}" alone would also match something a user wrote, so short patterns only take numbers and known words.
      if(literal<10&&!captured.every(item=>SHORT_VALUE.test(item)||exact.has(item)))continue;
      return value.replace(/\{(\w+)\}/g,(_,name)=>translate(captured[names.indexOf(name)]));
    }
    return text;
  };
  const translate=text=>{
    if(!VIETNAMESE.test(text.normalize('NFC')))return text;
    if(cache.has(text))return cache.get(text);
    const key=normalize(text),found=find(key);
    const result=found===key?text:/^\s*/.exec(text)[0]+found+/\s*$/.exec(text)[0];
    if(cache.size>5000)cache.clear();
    cache.set(text,result);
    return result;
  };
  return translate;
}

let matcher,loading,observer,active=false;
const written=new WeakMap(); // node -> {[attribute or '']: {original, translated}}
const read=(node,name)=>name?node.getAttribute(name):node.nodeValue;
const write=(node,name,value)=>{if(name)node.setAttribute(name,value);else node.nodeValue=value;};
const forget=({type,target,attributeName})=>{if(type!=='childList')delete written.get(target)?.[attributeName||''];};

function isProtected(node,name){
  const element=name?node:node.parentElement;
  if(!element)return true;
  if(!name&&element.closest('script,style,textarea,[contenteditable]:not([contenteditable="false"])'))return true;
  const marked=element.closest('[translate],.notranslate');
  return Boolean(marked)&&(marked.getAttribute('translate')==='no'||marked.classList.contains('notranslate'));
}
function apply(node,name=''){
  const value=read(node,name);
  if(!value||written.get(node)?.[name]?.translated===value)return;
  const translated=matcher(value);
  if(translated===value||isProtected(node,name))return;
  written.set(node,{...written.get(node),[name]:{original:value,translated}});
  write(node,name,translated);
}
function restore(node,name=''){
  const entry=written.get(node)?.[name];
  if(!entry)return;
  delete written.get(node)[name];
  if(read(node,name)===entry.translated)write(node,name,entry.original);
}
function walk(root,visit){
  const walker=document.createTreeWalker(root,5); // SHOW_ELEMENT | SHOW_TEXT
  for(let node=root;node;node=walker.nextNode()){
    if(node.nodeType===3)visit(node);
    else if(node.nodeType===1)for(const name of ATTRIBUTES)if(node.hasAttribute(name))visit(node,name);
  }
}
function handle(records){
  // Every record here was made by React: forget the old originals before writing anything.
  records.forEach(forget);
  for(const {type,target,attributeName,addedNodes} of records){
    if(type==='childList')addedNodes.forEach(node=>walk(node,apply));
    else apply(target,attributeName||'');
  }
  observer.takeRecords(); // drop the records of our own writes
}

export function loadDictionary(load=()=>import('./en.json')){
  loading??=load().then(module=>{matcher=createMatcher(module.default);}).catch(error=>{loading=undefined;throw error;});
  return loading;
}
export async function startTranslator(){
  active=true;
  try{await loadDictionary();}catch{return;} // offline: the page stays Vietnamese
  if(!active||observer)return;
  observer=new MutationObserver(handle);
  observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATTRIBUTES});
  walk(document.body,apply);
  const title=document.querySelector('title');
  if(title)walk(title,apply);
  observer.takeRecords();
}
export function stopTranslator(){
  active=false;
  if(!observer)return;
  observer.takeRecords().forEach(forget);
  observer.disconnect();
  observer=undefined;
  walk(document.body,restore);
  const title=document.querySelector('title');
  if(title)walk(title,restore);
}
/** For text that never reaches the DOM: confirm(), prompt(), canvas. */
export const tr=text=>active&&matcher&&typeof text==='string'?matcher(text):text;
