import React,{createContext,useContext,useEffect,useState} from 'react';
import {loadDictionary,startTranslator,stopTranslator} from './translator.js';
export function readLanguage(){try{return localStorage.getItem('emoria_language')==='en'?'en':'vi';}catch{return 'vi';}}
export function translate(language,vi,en,values={}){
  return (language==='en'?en:vi).replace(/\{(\w+)\}/g,(match,key)=>String(values[key]??match));
}
if(readLanguage()==='en')loadDictionary().catch(()=>{}); // startTranslator retries
const LanguageContext=createContext({
  language:'vi',
  setLanguage:()=>{},
  t:(vi,en,values)=>translate('vi',vi,en,values),
  tBilingual:vi=>vi,
  locale:'vi-VN'
});
export const useLanguage=()=>useContext(LanguageContext);

export function BilingualText({ vi, en, className = '' }) {
  const { language } = useLanguage();
  return <span className={className}>{language === 'en' && en ? en : vi}</span>;
}

export default function LanguageProvider({children,initialLanguage}){
  const [language,setLanguage]=useState(()=>initialLanguage==='en'?'en':initialLanguage==='vi'?'vi':readLanguage());
  useEffect(()=>{
    document.documentElement.lang=language;
    try{localStorage.setItem('emoria_language',language);}catch{}
    if(language!=='en')return;
    startTranslator();
    return stopTranslator;
  },[language]);
  return (
    <LanguageContext.Provider value={{
      language,
      setLanguage:next=>setLanguage(next==='en'?'en':'vi'),
      locale:language==='en'?'en-US':'vi-VN',
      t:(vi,en,values)=>translate(language,vi,en,values),
      tBilingual:(vi,en)=>translate(language,vi,en||vi)
    }}>
      {children}
    </LanguageContext.Provider>
  );
}
export function LanguageSwitcher(){
  const {language,setLanguage,t}=useLanguage();
  return <select aria-label={t('Ngôn ngữ','Language')} value={language} onChange={event=>setLanguage(event.target.value)} className="rounded-lg border border-white/20 bg-dark-950 text-white text-xs min-h-10 px-2 max-w-20"><option value="vi">VI</option><option value="en">EN</option></select>;
}
