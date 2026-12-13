'use client';

import { useEffect, useState } from 'react';

export type AppLanguage = 'en' | 'hi' | 'or';

const DICTIONARY: Record<AppLanguage, Record<string, string>> = {
  en: {
    commandCentre: 'Business Command Centre',
    morningBrief: 'Owner Morning Brief',
    fuelOps: 'Fuel Operations',
    tanks: 'Tanks & Inventory',
    shifts: 'Shift Management',
    finance: 'Finance & Accounting ERP',
    hr: 'Employees & HR',
    fleet: 'Fleet & Credit',
    crm: 'Customer CRM & Loyalty',
    procurement: 'Suppliers & Procurement',
    store: 'Lubricants & Store',
    maintenance: 'Maintenance & Safety',
    intelligence: '15 Intelligence Systems',
    copilot: 'AI Business Copilot',
    exceptions: 'Exception Centre',
    approvals: 'Approval Engine',
    automation: 'Business Automation',
    documents: 'Document & Import Studio',
    marketplace: 'Business Marketplace',
    healthScore: 'Business Health Score',
    softwareOnly: '100% Software-Based · Zero Hardware Sensors',
  },
  hi: {
    commandCentre: 'बिज़नेस कमांड सेंटर',
    morningBrief: 'ओनर मॉर्निंग ब्रीफ़',
    fuelOps: 'ईंधन संचालन (Fuel Ops)',
    tanks: 'टैंक एवं स्टॉक',
    shifts: 'शिफ़्ट प्रबंधन',
    finance: 'वित्त एवं लेखांकन ERP',
    hr: 'कर्मचारी एवं HR',
    fleet: 'फ़्लीट एवं क्रेडिट',
    crm: 'ग्राहक CRM एवं लॉयल्टी',
    procurement: 'आपूर्तिकर्ता एवं खरीद',
    store: 'ल्यूब्रिकेंट एवं स्टोर',
    maintenance: 'रखरखाव एवं सुरक्षा',
    intelligence: '15 इंटेलिजेंस सिस्टम',
    copilot: 'AI बिज़नेस कोपायलट',
    exceptions: 'एक्सेप्शन सेंटर',
    approvals: 'स्वीकृति इंजन',
    automation: 'बिज़नेस ऑटोमेशन',
    documents: 'दस्तावेज़ एवं इम्पोर्ट स्टूडियो',
    marketplace: 'बिज़नेस मार्केटप्लेस',
    healthScore: 'बिज़नेस हेल्थ स्कोर',
    softwareOnly: '100% सॉफ्टवेयर आधारित · कोई हार्डवेयर सेंसर नहीं',
  },
  or: {
    commandCentre: 'ବିଜନେସ୍ କମାଣ୍ଡ ସେଣ୍ଟର',
    morningBrief: 'ଓନର ମର୍ଣ୍ଣିଂ ବ୍ରିଫ୍',
    fuelOps: 'ଇନ୍ଧନ ପରିଚାଳନା',
    tanks: 'ଟ୍ୟାଙ୍କ ଏବଂ ଷ୍ଟକ୍',
    shifts: 'ଶିଫ୍ଟ ପରିଚାଳନା',
    finance: 'ଅର୍ଥ ଏବଂ ଆକାଉଣ୍ଟିଂ ERP',
    hr: 'କର୍ମଚାରୀ ଏବଂ HR',
    fleet: 'ଫ୍ଲିଟ୍ ଏବଂ କ୍ରେଡିଟ୍',
    crm: 'ଗ୍ରାହକ CRM ଏବଂ ଲୟାଲ୍ଟି',
    procurement: 'ଯୋଗାଣକାରୀ ଏବଂ କ୍ରୟ',
    store: 'ଲୁବ୍ରିକାଣ୍ଟ ଏବଂ ଷ୍ଟୋର',
    maintenance: 'ରକ୍ଷଣାବେକ୍ଷଣ ଏବଂ ସୁରକ୍ଷା',
    intelligence: '15 ଇଣ୍ଟେଲିଜେନ୍ସ ସିଷ୍ଟମ',
    copilot: 'AI ବିଜନେସ୍ କୋପାଇଲଟ୍',
    exceptions: 'ଏକ୍ସେପ୍ସନ୍ ସେଣ୍ଟର',
    approvals: 'ଅନୁମୋଦନ ଇଞ୍ଜିନ୍',
    automation: 'ବିଜନେସ୍ ଅଟୋମେସନ୍',
    documents: 'ଡକ୍ୟୁମେଣ୍ଟ ଏବଂ ଇମ୍ପୋର୍ଟ ଷ୍ଟୁଡିଓ',
    marketplace: 'ବିଜନେସ୍ ମାର୍କେଟପ୍ଲେସ୍',
    healthScore: 'ବିଜନେସ୍ ହେଲ୍ଥ ସ୍କୋର',
    softwareOnly: '100% ସଫ୍ଟୱେର୍ ଆଧାରିତ · କୌଣସି ହାର୍ଡୱେର୍ ସେନ୍ସର୍ ନାହିଁ',
  },
};

export function useBusinessLanguage() {
  const [lang, setLangState] = useState<AppLanguage>('en');

  useEffect(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('fv_lang') : null;
    if (saved === 'en' || saved === 'hi' || saved === 'or') {
      setLangState(saved);
    }
  }, []);

  function setLang(next: AppLanguage) {
    setLangState(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('fv_lang', next);
      window.dispatchEvent(new CustomEvent('fv-lang-change', { detail: next }));
    }
  }

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<AppLanguage>).detail;
      if (detail === 'en' || detail === 'hi' || detail === 'or') setLangState(detail);
    };
    window.addEventListener('fv-lang-change', handler);
    return () => window.removeEventListener('fv-lang-change', handler);
  }, []);

  const t = (key: string) => DICTIONARY[lang]?.[key] ?? DICTIONARY.en[key] ?? key;

  return { lang, setLang, t };
}
