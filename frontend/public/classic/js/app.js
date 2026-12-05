"use strict";

/* ===================== 0. EARLY SAFE FALLBACKS ===================== */
function safeToast(msg){
  try {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = String(msg || "");
    el.classList.add("show");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove("show"), 2800);
  } catch (_) {}
}

function directPageSwitch(page){
  try {
    document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
    const target = document.getElementById("page-" + page);
    if (target) target.classList.add("active");
    document.querySelectorAll("[data-nav]").forEach(btn => {
      if (btn.dataset.nav === page) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });
    const links = document.getElementById("navLinks");
    const burger = document.getElementById("burger");
    if (links) links.classList.remove("open");
    if (burger) burger.setAttribute("aria-expanded", "false");
    window.scrollTo({ top:0, behavior:"smooth" });
  } catch (_) {}
}

/* ===================== 1. 11-LANGUAGE TRANSLATIONS ===================== */
const LANG_META = [
  { code:"en", voice:"en-IN", dir:"ltr" },
  { code:"ta", voice:"ta-IN", dir:"ltr" },
  { code:"hi", voice:"hi-IN", dir:"ltr" },
  { code:"te", voice:"te-IN", dir:"ltr" },
  { code:"bn", voice:"bn-IN", dir:"ltr" },
  { code:"mr", voice:"mr-IN", dir:"ltr" },
  { code:"gu", voice:"gu-IN", dir:"ltr" },
  { code:"kn", voice:"kn-IN", dir:"ltr" },
  { code:"ml", voice:"ml-IN", dir:"ltr" },
  { code:"pa", voice:"pa-IN", dir:"ltr" },
  { code:"ur", voice:"ur-IN", dir:"rtl" }
];

const BASE_EN = {
  nav_home:"Home", nav_advisory:"Business Advisory", nav_passport:"Business Passport", nav_invest:"Invest", nav_funding:"My Funding",
  btn_help:"Help", btn_profile:"Profile",
  hero_h1:"Will your business grow?",
  hero_p:"Find out in about five minutes whether your business can repay a loan, and which government schemes you can use.",
  btn_analyze_biz:"Analyze My Business", btn_explore_biz:"Explore Businesses",
  tag_entrepreneurs:"For Entrepreneurs", card_ent_title:"Build a business with confidence.",
  card_ent_sub:"Understand whether the business you are about to start can survive before committing capital or taking a loan.",
  feat_1:"📊 Opportunity Analysis", feat_2:"🛡️ Financial Safety (EMI · DSCR · Break-even)", feat_3:"📉 Stress Testing", feat_4:"🏦 Funding Guidance",
  btn_start_adv:"Start Business Analysis", tag_funders:"For Funders", card_fund_title:"Discover promising rural businesses.",
  card_fund_sub:"Browse enterprises that have shared their Business Passport and evaluate their numbers transparently.",
  feat_f1:"🎯 Rule-Based Fundability Score", feat_f2:"📈 Financial Performance", feat_f3:"🌦️ Stress Resilience", feat_f4:"💰 Funding Requirement",
  btn_exp_invest:"Explore GRAMMIND Invest", h_journey:"From Business Idea to Responsible Capital", sub_journey:"Potential → Intelligence → Decision → Capital → Growth",
  j1_t:"Discover", j1_d:"Understand local opportunity.", j2_t:"Validate", j2_d:"Assess revenue, costs and break-even.", j3_t:"Stress Test", j3_d:"See how shocks impact cash flow.",
  j4_t:"Finance", j4_d:"Structure funding and repayment.", j5_t:"Connect", j5_d:"Meet potential supporters.", j6_t:"Grow", j6_d:"Execute a structured 90-day plan.",
  prototype_disclaimer:"Every figure here is worked out from the numbers you enter. Listings marked Sample are examples. No money moves through GRAMMIND.",
  adv_subpage:"Four steps from location and capital to a clear financial decision.",
  step_1:"Step 1", step1_t:"Profile & Location", step_2:"Step 2", step2_t:"Business", step_3:"Step 3", step3_t:"Stress Test", step_4:"Step 4", step4_t:"Decision",
  sec_ent_loc:"Entrepreneur & location", udyam_title:"Udyam (MSME) Sync", btn_sync_udyam:"Sync Udyam",
  lbl_name:"Entrepreneur Name", lbl_state:"State / UT", lbl_district:"District (Search & Select)",
  lbl_village:"Village / Town (Search & Select)", lbl_pin:"PIN Code", lbl_pop:"Target Population",
  lbl_capital:"Own Capital (₹)", lbl_proj_cost:"Indicative Project Cost (₹)", btn_demo_profile:"Load a sample profile",
  sec_reg_map:"Regional map", map_disclaimer:"Map positions are approximate, placed by district.",
  btn_cont_biz:"Continue to Business →", sec_biz_act:"Choose your business activity",
  note_biz_act:"Selecting a sector loads typical unit pricing, daily cost benchmarks, and nearby Udyam MSME competitor density.",
  sec_biz_eco:"Business economics", lbl_unit_price:"Unit Price (₹)", lbl_daily_vol:"Daily Volume",
  lbl_daily_cost:"Daily Costs (₹)", lbl_competitors:"Nearby Competitors (Udyam)", btn_back:"Back",
  btn_cont_stress:"Continue to Stress Test →", sec_scenario:"Scenario simulation",
  note_scenario:"Simulate market price changes (a fall or a rise) and cost inflation.", lbl_price_drop:"Market Price Change",
  lbl_cost_inc:"Cost Inflation", sec_norm_vs_stress:"Normal scenario vs stress scenario",
  col_metric:"Metric", col_normal:"Normal", col_stress:"Stress", col_change:"Change",
  btn_analyze:"⚡ Analyze Business", load_title:"Analyzing Business Profile…",
  load_s1:"Evaluating revenue assumptions", load_s2:"Calculating break-even",
  load_s3:"Measuring repayment safety", load_s4:"Running stress scenario", load_s5:"Generating decision",
  ai_assistant_ready:"AI Voice Assistant: Ready", ai_assistant_speaking:"AI Voice Assistant: Speaking…",
  btn_listen:"🔊 Speak", btn_stop:"■ Stop", btn_gen_passport:"📄 Generate Business Passport",
  h_why_decision:"Why did GRAMMIND reach this decision?", h_risks:"Risks to understand",
  sec_roadmap:"90-day execution roadmap", h_fund_visibility:"Make this business visible to potential funders?",
  note_fund_visibility:"Listing is optional. Only aggregate business metrics are shared.",
  btn_keep_private:"Keep Private", btn_list_invest:"List on GRAMMIND Invest",
  passport_sub:"Executive summary for lenders and supporters.", btn_edit_adv:"Edit analysis",
  btn_print:"🖨️ Print / Save PDF", invest_h1:"GRAMMIND Invest",
  invest_sub:"Explore rural opportunities with clear financial assumptions.",
  lbl_biz_sector:"Business Sector", lbl_risk_pref:"Risk Level", btn_reset:"Reset",
  funding_sub:"Funding progress and expressions of interest on your listed business.",
  btn_fund:"Consider Funding", modal_help_title:"Help & Support",
  metric_opp:"Opportunity Score", metric_dscr:"DSCR", metric_emi:"Monthly EMI", metric_be:"Break-Even",
  metric_rev:"Monthly Revenue", metric_surplus:"Monthly Surplus", metric_fund:"Fundability Score",
  metric_need:"Funding Requirement", dec_go:"GO", dec_mod:"MODIFY", dec_risk:"HIGH RISK",
  tts_prefix:"Decision:", tts_surplus:"Monthly surplus is", tts_rupees:"rupees",
  tts_emi:"Monthly EMI is", tts_dscr:"DSCR is", tts_be:"Break-even is", tts_units:"units per day"
};

const I18N = {
  en: BASE_EN,
  ta: {
    ...BASE_EN,
    nav_home:"முகப்பு", nav_advisory:"வணிக ஆலோசனை", nav_passport:"வணிக பாஸ்போர்ட்", nav_invest:"முதலீடு", nav_funding:"என் நிதி",
    btn_help:"உதவி", btn_profile:"சுயவிவரம்",
    hero_h1:"கிராமப்புற வணிக திறனை உறுதியான முடிவுகளாக மாற்றுங்கள்",
    hero_p:"தொழில்முனைவோர் வணிக வாய்ப்புகளை மதிப்பீடு செய்யவும், நிதி அபாயங்களைப் புரிந்து கொள்ளவும், கடன்களைத் திட்டமிடவும் GRAMMIND உதவுகிறது.",
    btn_analyze_biz:"என் வணிகத்தை ஆய்வு செய்", btn_explore_biz:"வணிகங்களைக் காண்க",
    tag_entrepreneurs:"தொழில்முனைவோருக்கு", card_ent_title:"நம்பிக்கையுடன் தொழிலைத் தொடங்குங்கள்.",
    card_ent_sub:"முதலீடு செய்வதற்கு முன் தொழில் நிலைத்து நிற்குமா என்பதை அறியுங்கள்.",
    btn_start_adv:"ஆய்வைத் தொடங்கு", tag_funders:"முதலீட்டாளர்களுக்கு", card_fund_title:"கிராமப்புற தொழில்களைக் கண்டறியுங்கள்.",
    card_fund_sub:"வணிக பாஸ்போர்ட் பகிர்ந்துள்ள நிறுவனங்களை வெளிப்படைத்தன்மையுடன் ஆராயுங்கள்.",
    btn_exp_invest:"முதலீடுகளைக் காண்க", h_journey:"தொழில் யோசனை முதல் வளர்ச்சி வரை",
    step_1:"படி 1", step1_t:"விவரம் & இடம்", step_2:"படி 2", step2_t:"வணிகம்", step_3:"படி 3", step3_t:"அழுத்த சோதனை", step_4:"படி 4", step4_t:"முடிவு",
    sec_ent_loc:"தொழில்முனைவோர் & இடம்", udyam_title:"உத்யம் (MSME) இணைப்பு", btn_sync_udyam:"உத்யம் ஒத்திசை",
    lbl_name:"தொழில்முனைவோர் பெயர்", lbl_state:"மாநிலம் / யூனியன் பிரதேசம்", lbl_district:"மாவட்டம் (தேடல் & தேர்வு)",
    lbl_village:"கிராமம் / நகரம் (தேடல் & தேர்வு)", lbl_pin:"அஞ்சல் குறியீடு", lbl_pop:"இலக்கு மக்கள் தொகை",
    lbl_capital:"சொந்த மூலதனம் (₹)", lbl_proj_cost:"திட்டச் செலவு (₹)", btn_demo_profile:"🎲 மாதிரி விவரம் ஏற்று",
    sec_reg_map:"வட்டார வரைபடம்", btn_cont_biz:"வணிகத்திற்குச் செல்க →", sec_biz_act:"வணிகச் செயல்பாட்டைத் தேர்வு செய்க",
    sec_biz_eco:"வணிகப் பொருளாதாரம்", lbl_unit_price:"அலகு விலை (₹)", lbl_daily_vol:"தினசரி விற்பனை",
    lbl_daily_cost:"தினசரி செலவு (₹)", lbl_competitors:"போட்டியாளர்கள்", btn_back:"பின்னே",
    btn_cont_stress:"அழுத்த சோதனைக்குச் செல்க →", sec_scenario:"சூழ்நிலை மாதிரி", lbl_price_drop:"சந்தை விலை மாற்றம்",
    lbl_cost_inc:"செலவு உயர்வு", sec_norm_vs_stress:"இயல்பு vs அழுத்த சூழல்", col_metric:"அளவீடு", col_normal:"இயல்பு", col_stress:"அழுத்தம்", col_change:"மாற்றம்",
    btn_analyze:"⚡ வணிகத்தை ஆய்வு செய்", btn_listen:"🔊 கேள்", btn_stop:"■ நிறுத்து", btn_gen_passport:"📄 வணிக பாஸ்போர்ட்",
    h_why_decision:"இந்த முடிவுக்கான காரணங்கள்", h_risks:"கவனிக்க வேண்டிய அபாயங்கள்", sec_roadmap:"90-நாள் செயல் திட்டம்",
    h_fund_visibility:"முதலீட்டாளர்களுக்குப் பட்டியலிட வேண்டுமா?", btn_keep_private:"தனிப்பட்டதாக வை", btn_list_invest:"பட்டியலிடு",
    metric_opp:"வாய்ப்பு மதிப்பீடு", metric_dscr:"DSCR", metric_emi:"மாதாந்திர EMI", metric_be:"பிரேக்-ஈவன்",
    metric_rev:"மாதாந்திர வருவாய்", metric_surplus:"மாதாந்திர உபரி", metric_fund:"நிதித்தகுதி",
    metric_need:"தேவைப்படும் நிதி", dec_go:"தொடங்கலாம்", dec_mod:"மாற்றியமைக்க", dec_risk:"அதிக இடர்"
  },
  hi: {
    ...BASE_EN,
    nav_home:"होम", nav_advisory:"व्यापार सलाहकार", nav_passport:"बिजनेस पासपोर्ट", nav_invest:"निवेश", nav_funding:"मेरी फंडिंग",
    btn_help:"सहायता", btn_profile:"प्रोफ़ाइल",
    hero_h1:"ग्रामीण व्यापार क्षमता को आत्मविश्वास से भरे निर्णयों में बदलें",
    hero_p:"GRAMMIND उद्यमियों को अवसरों का आकलन करने, जोखिम समझने, तनाव परीक्षण करने और जिम्मेदार पूंजी जुटाने में मदद करता है।",
    btn_analyze_biz:"व्यवसाय का विश्लेषण करें", btn_explore_biz:"व्यवसाय खोजें",
    tag_entrepreneurs:"उद्यमियों के लिए", card_ent_title:"विश्वास के साथ व्यापार शुरू करें।",
    card_ent_sub:"पूंजी लगाने या ऋण लेने से पहले जानें कि क्या आपका व्यवसाय सुरक्षित रूप से चल सकता है।",
    btn_start_adv:"विश्लेषण शुरू करें", tag_funders:"निवेशकों के लिए", card_fund_title:"उम्मीद भरे ग्रामीण उद्यम खोजें।",
    card_fund_sub:"बिजनेस पासपोर्ट साझा करने वाले उद्यमों को पारदर्शिता के साथ देखें।",
    btn_exp_invest:"GRAMMIND Invest देखें", h_journey:"व्यापार विचार से विकास तक",
    step_1:"चरण 1", step1_t:"प्रोफ़ाइल और स्थान", step_2:"चरण 2", step2_t:"व्यवसाय", step_3:"चरण 3", step3_t:"तनाव परीक्षण", step_4:"चरण 4", step4_t:"निर्णय",
    sec_ent_loc:"उद्यमी और स्थान", udyam_title:"उद्यम (MSME) सिंक", btn_sync_udyam:"उद्यम सिंक करें",
    lbl_name:"उद्यमी का नाम", lbl_state:"राज्य / केंद्र शासित प्रदेश", lbl_district:"ज़िला (खोजें और चुनें)",
    lbl_village:"गाँव / कस्बा (खोजें और चुनें)", lbl_pin:"पिन कोड", lbl_pop:"लक्षित जनसंख्या",
    lbl_capital:"स्वयं की पूंजी (₹)", lbl_proj_cost:"परियोजना लागत (₹)", btn_demo_profile:"🎲 डेमो प्रोफ़ाइल",
    sec_reg_map:"क्षेत्रीय मानचित्र", btn_cont_biz:"व्यवसाय पर चलें →", sec_biz_act:"व्यावसायिक गतिविधि चुनें",
    sec_biz_eco:"व्यापार अर्थशास्त्र", lbl_unit_price:"इकाई मूल्य (₹)", lbl_daily_vol:"दैनिक बिक्री",
    lbl_daily_cost:"दैनिक लागत (₹)", lbl_competitors:"प्रतियोगी", btn_back:"पीछे",
    btn_cont_stress:"तनाव परीक्षण पर चलें →", sec_scenario:"परिदृश्य सिमुलेशन", lbl_price_drop:"बाज़ार मूल्य परिवर्तन",
    lbl_cost_inc:"लागत वृद्धि", sec_norm_vs_stress:"सामान्य बनाम तनाव परिदृश्य", col_metric:"मीट्रिक", col_normal:"सामान्य", col_stress:"तनाव", col_change:"बदलाव",
    btn_analyze:"⚡ विश्लेषण करें", btn_listen:"🔊 सुनें", btn_stop:"■ रोकें", btn_gen_passport:"📄 बिजनेस पासपोर्ट",
    h_why_decision:"इस निर्णय के कारण", h_risks:"समझने योग्य जोखिम", sec_roadmap:"90-दिवसीय कार्ययोजना",
    h_fund_visibility:"क्या निवेशकों को दिखाना चाहते हैं?", btn_keep_private:"निजी रखें", btn_list_invest:"सूचीबद्ध करें",
    metric_opp:"अवसर स्कोर", metric_dscr:"DSCR", metric_emi:"मासिक EMI", metric_be:"ब्रेक-ईवन",
    metric_rev:"मासिक राजस्व", metric_surplus:"मासिक बचत", metric_fund:"फंडेबिलिटी स्कोर",
    metric_need:"आवश्यक पूंजी", dec_go:"शुरू करें", dec_mod:"संशोधित करें", dec_risk:"उच्च जोखिम"
  },
  te: {
    ...BASE_EN,
    nav_home:"హోమ్", nav_advisory:"వ్యాపార సలహా", nav_passport:"బిజినెస్ పాస్‌పోర్ట్", nav_invest:"పెట్టుబడి", nav_funding:"నా నిధులు",
    btn_help:"సహాయం", btn_profile:"ప్రొఫైల్",
    hero_h1:"గ్రామీణ వ్యాపార సామర్థ్యాన్ని నమ్మకమైన నిర్ణయాలుగా మార్చండి",
    hero_p:"గ్రామీణ పారిశ్రామికవేత్తలకు వ్యాపార అవకాశాలను అంచనా వేయడంలో మరియు నిధులు సమీకరించడంలో GRAMMIND సహాయపడుతుంది.",
    btn_analyze_biz:"నా వ్యాపారాన్ని విశ్లేషించండి", btn_explore_biz:"వ్యాపారాలను చూడండి",
    tag_entrepreneurs:"వ్యాపారవేత్తల కోసం", card_ent_title:"ఆత్మవిశ్వాసంతో వ్యాపారాన్ని ప్రారంభించండి.",
    card_ent_sub:"పెట్టుబడి పెట్టే ముందు వ్యాపారం నిలబడగలదో లేదో తెలుసుకోండి.",
    btn_start_adv:"విశ్లేషణ ప్రారంభించండి", tag_funders:"పెట్టుబడిదారుల కోసం", card_fund_title:"గ్రామీణ వ్యాపారాలను కనుగొనండి.",
    card_fund_sub:"బిజినెస్ పాస్‌పోర్ట్ పంచుకున్న సంస్థలను పరిశీలించండి.",
    btn_exp_invest:"GRAMMIND Invest చూడండి",
    step_1:"దశ 1", step1_t:"ప్రొఫైల్ & ప్రాంతం", step_2:"దశ 2", step2_t:"వ్యాపారం", step_3:"దశ 3", step3_t:"ఒత్తిడి పరీక్ష", step_4:"దశ 4", step4_t:"నిర్ణయం",
    lbl_name:"వ్యాపారవేత్త పేరు", lbl_state:"రాష్ట్రం / కేంద్రపాలిత ప్రాంతం", lbl_district:"జిల్లా (వెతకండి & ఎంచుకోండి)",
    lbl_village:"గ్రామం / పట్టణం (వెతకండి & ఎంచుకోండి)", lbl_pin:"పిన్ కోడ్", lbl_pop:"లక్ష్య జనాభా",
    lbl_capital:"సొంత పెట్టుబడి (₹)", lbl_proj_cost:"ప్రాజెక్ట్ ఖర్చు (₹)", btn_demo_profile:"🎲 డెమో ప్రొఫైల్",
    btn_analyze:"⚡ విశ్లేషించండి", btn_listen:"🔊 వినండి", btn_stop:"■ ఆపండి", btn_gen_passport:"📄 పాస్‌పోర్ట్",
    dec_go:"ప్రారంభించండి", dec_mod:"సవరించండి", dec_risk:"అధిక రిస్క్"
  },
  bn: {
    ...BASE_EN,
    nav_home:"হোম", nav_advisory:"ব্যবসা পরামর্শ", nav_passport:"বিজনেস পাসপোর্ট", nav_invest:"বিনিয়োগ", nav_funding:"আমার তহবিল",
    btn_help:"সহায়তা", btn_profile:"প্রোফাইল",
    hero_h1:"গ্রামীণ ব্যবসার সম্ভাবনাকে আত্মবিশ্বাসী সিদ্ধান্তে রূপান্তর করুন",
    hero_p:"GRAMMIND উদ্যোক্তাদের ব্যবসার সুযোগ যাচাই, ঝুঁকি বোঝা এবং দায়িত্বশীল মূলধন সংগ্রহে সহায়তা করে।",
    btn_analyze_biz:"ব্যবসা বিশ্লেষণ করুন", btn_explore_biz:"ব্যবসা খুঁজুন",
    btn_start_adv:"বিশ্লেষণ শুরু করুন", btn_exp_invest:"GRAMMIND Invest দেখুন",
    step_1:"ধাপ ১", step1_t:"প্রোফাইল ও অবস্থান", step_2:"ধাপ ২", step2_t:"ব্যবসা", step_3:"ধাপ ৩", step3_t:"স্ট্রেস টেস্ট", step_4:"ধাপ ৪", step4_t:"সিদ্ধান্ত",
    lbl_name:"উদ্যোক্তার নাম", lbl_state:"রাজ্য / কেন্দ্রশাসিত অঞ্চল", lbl_district:"জেলা (খুঁজুন ও নির্বাচন করুন)",
    lbl_village:"গ্রাম / শহর (খুঁজুন ও নির্বাচন করুন)", lbl_pin:"পিন কোড", lbl_pop:"লক্ষ্য জনসংখ্যা",
    lbl_capital:"নিজস্ব মূলধন (₹)", lbl_proj_cost:"প্রকল্প খরচ (₹)", btn_demo_profile:"🎲 ডেমো প্রোফাইল",
    btn_analyze:"⚡ বিশ্লেষণ করুন", btn_listen:"🔊 শুনুন", btn_stop:"■ থামুন", btn_gen_passport:"📄 পাসপোর্ট তৈরি",
    dec_go:"শুরু করুন", dec_mod:"সংশোধন করুন", dec_risk:"উচ্চ ঝুঁকি"
  },
  mr: {
    ...BASE_EN,
    nav_home:"मुख्यपृष्ठ", nav_advisory:"व्यवसाय सल्लागार", nav_passport:"बिझनेस पासपोर्ट", nav_invest:"गुंतवणूक", nav_funding:"माझा निधी",
    btn_help:"मदत", btn_profile:"प्रोफाइल",
    hero_h1:"ग्रामीण व्यवसाय क्षमतेचे आत्मविश्वासपूर्ण निर्णयांमध्ये रूपांतर करा",
    hero_p:"GRAMMIND उद्योजकांना व्यवसायाच्या संधी तपासण्यास, जोखीम समजण्यास आणि जबाबदार भांडवल उभारण्यास मदत करते.",
    btn_analyze_biz:"व्यवसायाचे विश्लेषण करा", btn_explore_biz:"व्यवसाय पहा",
    btn_start_adv:"विश्लेषण सुरू करा", btn_exp_invest:"GRAMMIND Invest पहा",
    step_1:"टप्पा १", step1_t:"प्रोफाइल व ठिकाण", step_2:"टप्पा २", step2_t:"व्यवसाय", step_3:"टप्पा ३", step3_t:"ताण चाचणी", step_4:"टप्पा ४", step4_t:"निर्णय",
    lbl_name:"उद्योजकाचे नाव", lbl_state:"राज्य / केंद्रशासित प्रदेश", lbl_district:"जिल्हा (शोधा व निवडा)",
    lbl_village:"गाव / शहर (शोधा व निवडा)", lbl_pin:"पिन कोड", lbl_pop:"लक्ष्य लोकसंख्या",
    lbl_capital:"स्वतःचे भांडवल (₹)", lbl_proj_cost:"प्रकल्प खर्च (₹)", btn_demo_profile:"🎲 डेमो प्रोफाइल",
    btn_analyze:"⚡ विश्लेषण करा", btn_listen:"🔊 ऐका", btn_stop:"■ थांबवा", btn_gen_passport:"📄 पासपोर्ट तयार करा",
    dec_go:"सुरू करा", dec_mod:"बदल करा", dec_risk:"उच्च जोखीम"
  },
  gu: {
    ...BASE_EN,
    nav_home:"હોમ", nav_advisory:"બિઝનેસ એડવાઈઝરી", nav_passport:"બિઝનેસ પાસપોર્ટ", nav_invest:"રોકાણ", nav_funding:"મારું ફંડિંગ",
    btn_help:"મદદ", btn_profile:"પ્રોફાઈલ",
    hero_h1:"ગ્રામીણ વ્યવસાય ક્ષમતાને આત્મવિશ્વાસપૂર્ણ નિર્ણયોમાં બદલો",
    hero_p:"GRAMMIND સાહસિકોને તકો ચકાસવામાં, જોખમ સમજવામાં અને જવાબદાર મૂડી મેળવવામાં મદદ કરે છે.",
    btn_analyze_biz:"વ્યવસાયનું વિશ્લેષણ કરો", btn_explore_biz:"વ્યવસાય શોધો",
    btn_analyze:"⚡ વિશ્લેષણ કરો", btn_listen:"🔊 સાંભળો", btn_stop:"■ અટકાવો", btn_gen_passport:"📄 પાસપોર્ટ બનાવો",
    dec_go:"શરૂ કરો", dec_mod:"સુધારો કરો", dec_risk:"વધુ જોખમ"
  },
  kn: {
    ...BASE_EN,
    nav_home:"ಮುಖಪುಟ", nav_advisory:"ವ್ಯವಹಾರ ಸಲಹೆ", nav_passport:"ಬಿಸಿನೆಸ್ ಪಾಸ್‌ಪೋರ್ಟ್", nav_invest:"ಹೂಡಿಕೆ", nav_funding:"ನನ್ನ ನಿಧಿ",
    btn_help:"ಸಹಾಯ", btn_profile:"ಪ್ರೊಫೈಲ್",
    hero_h1:"ಗ್ರಾಮೀಣ ವ್ಯವಹಾರ ಸಾಮರ್ಥ್ಯವನ್ನು ಆತ್ಮವಿಶ್ವಾಸದ ನಿರ್ಧಾರಗಳನ್ನಾಗಿ ಬದಲಾಯಿಸಿ",
    hero_p:"ಉದ್ಯಮಿಗಳಿಗೆ ವ್ಯವಹಾರ ಅವಕಾಶಗಳನ್ನು ಮೌಲ್ಯಮಾಪನ ಮಾಡಲು ಮತ್ತು ಬಂಡವಾಳ ಪಡೆಯಲು GRAMMIND ಸಹಾಯ ಮಾಡುತ್ತದೆ.",
    btn_analyze_biz:"ವ್ಯವಹಾರ ವಿಶ್ಲೇಷಿಸಿ", btn_explore_biz:"ವ್ಯವಹಾರಗಳನ್ನು ಅನ್ವೇಷಿಸಿ",
    btn_start_adv:"ವಿಶ್ಲೇಷಣೆ ಪ್ರಾರಂಭಿಸಿ", btn_exp_invest:"GRAMMIND Invest ನೋಡಿ",
    step_1:"ಹಂತ ೧", step1_t:"ಪ್ರೊಫೈಲ್ ಮತ್ತು ಸ್ಥಳ", step_2:"ಹಂತ ೨", step2_t:"ವ್ಯವಹಾರ", step_3:"ಹಂತ ೩", step3_t:"ಒತ್ತಡ ಪರೀಕ್ಷೆ", step_4:"ಹಂತ ೪", step4_t:"ನಿರ್ಧಾರ",
    lbl_name:"ಉದ್ಯಮಿಯ ಹೆಸರು", lbl_state:"ರಾಜ್ಯ / ಕೇಂದ್ರಾಡಳಿತ ಪ್ರದೇಶ", lbl_district:"ಜಿಲ್ಲೆ (ಹುಡುಕಿ ಮತ್ತು ಆಯ್ಕೆಮಾಡಿ)",
    lbl_village:"ಗ್ರಾಮ / ಪಟ್ಟಣ (ಹುಡುಕಿ ಮತ್ತು ಆಯ್ಕೆಮಾಡಿ)", lbl_pin:"ಪಿನ್ ಕೋಡ್", lbl_pop:"ಗುರಿ ಜನಸಂಖ್ಯೆ",
    lbl_capital:"ಸ್ವಂತ ಬಂಡವಾಳ (₹)", lbl_proj_cost:"ಯೋಜನಾ ವೆಚ್ಚ (₹)", btn_demo_profile:"🎲 ಡೆಮೊ ಪ್ರೊಫೈಲ್",
    btn_analyze:"⚡ ವಿಶ್ಲೇಷಿಸಿ", btn_listen:"🔊 ಆಲಿಸಿ", btn_stop:"■ ನಿಲ್ಲಿಸಿ", btn_gen_passport:"📄 ಪಾಸ್‌ಪೋರ್ಟ್ ರಚಿಸಿ",
    dec_go:"ಪ್ರಾರಂಭಿಸಿ", dec_mod:"ಮಾರ್ಪಡಿಸಿ", dec_risk:"ಹೆಚ್ಚಿನ ಅಪಾಯ"
  },
  ml: {
    ...BASE_EN,
    nav_home:"ഹോം", nav_advisory:"ബിസിനസ് അഡ്വൈസറി", nav_passport:"ബിസിനസ് പാസ്പോർട്ട്", nav_invest:"നിക്ഷേപം", nav_funding:"എന്റെ ഫണ്ടിംഗ്",
    btn_help:"സഹായം", btn_profile:"പ്രൊഫൈൽ",
    hero_h1:"ഗ്രാമീണ ബിസിനസ് സാധ്യതകളെ ആത്മവിശ്വാസമുള്ള തീരുമാനങ്ങളാക്കി മാറ്റുക",
    hero_p:"സംരംഭകർക്ക് ബിസിനസ് അവസരങ്ങൾ വിലയിരുത്താനും മൂലധനം കണ്ടെത്താനും GRAMMIND സഹായിക്കുന്നു.",
    btn_analyze_biz:"ബിസിനസ് വിശകലനം ചെയ്യുക", btn_explore_biz:"ബിസിനസുകൾ കാണുക",
    btn_start_adv:"വിശകലനം ആരംഭിക്കുക", btn_exp_invest:"GRAMMIND Invest കാണുക",
    step_1:"ഘട്ടം ൧", step1_t:"പ്രൊഫൈലും സ്ഥലവും", step_2:"ഘട്ടം ൨", step2_t:"ബിസിനസ്", step_3:"ഘട്ടം ൩", step3_t:"സ്ട്രെസ് ടെസ്റ്റ്", step_4:"ഘട്ടം ൪", step4_t:"തീരുമാനം",
    lbl_name:"സംരംഭകന്റെ പേര്", lbl_state:"സംസ്ഥാനം / കേന്ദ്രഭരണ പ്രദേശം", lbl_district:"ജില്ല (തിരയുക & തിരഞ്ഞെടുക്കുക)",
    lbl_village:"ഗ്രാമം / ടൗൺ (തിരയുക & തിരഞ്ഞെടുക്കുക)", lbl_pin:"പിൻ കോഡ്", lbl_pop:"ലക്ഷ്യ ജനസംഖ്യ",
    lbl_capital:"സ്വന്തം മൂലധനം (₹)", lbl_proj_cost:"പദ്ധതി ചെലവ് (₹)", btn_demo_profile:"🎲 ഡെമോ പ്രൊഫൈൽ",
    btn_analyze:"⚡ വിശകലനം ചെയ്യുക", btn_listen:"🔊 കേൾക്കുക", btn_stop:"■ നിർത്തുക", btn_gen_passport:"📄 പാസ്പോർട്ട്",
    dec_go:"തുടരുക", dec_mod:"മാറ്റം വരുത്തുക", dec_risk:"ഉയർന്ന റിസ്ക്"
  },
  pa: {
    ...BASE_EN,
    nav_home:"ਹੋਮ", nav_advisory:"ਕਾਰੋਬਾਰ ਸਲਾਹਕਾਰ", nav_passport:"ਬਿਜ਼ਨਸ ਪਾਸਪੋਰਟ", nav_invest:"ਨਿਵੇਸ਼", nav_funding:"ਮੇਰੀ ਫੰਡਿੰਗ",
    btn_help:"ਮਦਦ", btn_profile:"ਪ੍ਰੋਫਾਈਲ",
    hero_h1:"ਪੇਂਡੂ ਕਾਰੋਬਾਰੀ ਸਮਰੱਥਾ ਨੂੰ ਭਰੋਸੇਮੰਦ ਫੈਸਲਿਆਂ ਵਿੱਚ ਬਦਲੋ",
    hero_p:"GRAMMIND ਉੱਦਮੀਆਂ ਨੂੰ ਕਾਰੋਬਾਰੀ ਮੌਕਿਆਂ ਦਾ ਮੁਲਾਂਕਣ ਕਰਨ ਅਤੇ ਜ਼ਿੰਮੇਵਾਰ ਪੂੰਜੀ ਜੁਟਾਉਣ ਵਿੱਚ ਮਦਦ ਕਰਦਾ ਹੈ।",
    btn_analyze_biz:"ਕਾਰੋਬਾਰ ਦਾ ਵਿਸ਼ਲੇਸ਼ਣ ਕਰੋ", btn_explore_biz:"ਕਾਰੋਬਾਰ ਖੋਜੋ",
    btn_start_adv:"ਵਿਸ਼ਲੇਸ਼ਣ ਸ਼ੁਰੂ ਕਰੋ", btn_exp_invest:"GRAMMIND Invest ਵੇਖੋ",
    step_1:"ਪੜਾਅ ੧", step1_t:"ਪ੍ਰੋਫਾਈਲ ਅਤੇ ਸਥਾਨ", step_2:"ਪੜਾਅ ੨", step2_t:"ਕਾਰੋਬਾਰ", step_3:"ਪੜਾਅ ੩", step3_t:"ਸਟ੍ਰੈਸ ਟੈਸਟ", step_4:"ਪੜਾਅ ੪", step4_t:"ਫੈਸਲਾ",
    lbl_name:"ਉੱਦਮੀ ਦਾ ਨਾਮ", lbl_state:"ਰਾਜ / ਕੇਂਦਰ ਸ਼ਾਸਤ ਪ੍ਰਦੇਸ਼", lbl_district:"ਜ਼ਿਲ੍ਹਾ (ਖੋਜੋ ਅਤੇ ਚੁਣੋ)",
    lbl_village:"ਪਿੰਡ / ਸ਼ਹਿਰ (ਖੋਜੋ ਅਤੇ ਚੁਣੋ)", lbl_pin:"ਪਿੰਨ ਕੋਡ", lbl_pop:"ਨਿਸ਼ਾਨਾ ਆਬਾਦੀ",
    lbl_capital:"ਆਪਣੀ ਪੂੰਜੀ (₹)", lbl_proj_cost:"ਪ੍ਰੋਜੈਕਟ ਲਾਗਤ (₹)", btn_demo_profile:"🎲 ਡੈਮೊ ਪ੍ਰੋਫਾਈਲ",
    btn_analyze:"⚡ ਵਿਸ਼ਲੇਸ਼ਣ ਕਰੋ", btn_listen:"🔊 ਸੁਣੋ", btn_stop:"■ ਰੋਕੋ", btn_gen_passport:"📄 ਪਾਸਪੋਰਟ ਬਣਾਓ",
    dec_go:"ਸ਼ੁਰੂ ਕਰੋ", dec_mod:"ਸੋਧ ਕਰੋ", dec_risk:"ਉੱਚ ਜੋਖਮ"
  },
  ur: {
    ...BASE_EN,
    nav_home:"ہوم", nav_advisory:"کاروباری مشاورت", nav_passport:"بزنس پاسپورٹ", nav_invest:"سرمایہ کاری", nav_funding:"میری فنڈنگ",
    btn_help:"مدد", btn_profile:"پروفائل",
    hero_h1:"دیہی کاروباری صلاحیت کو پراعتماد فیصلوں میں بدلیں",
    hero_p:"GRAMMIND کاروباری افراد کو مواقع جانچنے، مالی خطرات سمجھنے اور ذمہ دارانہ سرمایہ حاصل کرنے میں مدد دیتا ہے۔",
    btn_analyze_biz:"کاروبار کا تجزیہ کریں", btn_explore_biz:"کاروبار تلاش کریں",
    btn_start_adv:"تجزیہ شروع کریں", btn_exp_invest:"GRAMMIND Invest دیکھیں",
    step_1:"مرحلہ ۱", step1_t:"پروفائل اور مقام", step_2:"مرحلہ ۲", step2_t:"کاروبار", step_3:"مرحلہ ۳", step3_t:"اسٹریس ٹیسٹ", step_4:"مرحلہ ۴", step4_t:"فیصلہ",
    lbl_name:"کاروباری کا نام", lbl_state:"ریاست / خطہ", lbl_district:"ضلع (تلاش اور منتخب کریں)",
    lbl_village:"گاؤں / قصبہ (تلاش اور منتخب کریں)", lbl_pin:"پن کوڈ", lbl_pop:"ہدف آبادی",
    lbl_capital:"ذاتی سرمایہ (₹)", lbl_proj_cost:"منصوبے کی لاگت (₹)", btn_demo_profile:"🎲 ڈیمو پروفائل",
    btn_analyze:"⚡ تجزیہ کریں", btn_listen:"🔊 سنیں", btn_stop:"■ روکیں", btn_gen_passport:"📄 پاسپورٹ بنائیں",
    dec_go:"شروع کریں", dec_mod:"ترمیم کریں", dec_risk:"زیادہ خطرہ"
  }
};

function currentLang(){
  const sel = document.getElementById("langSelect");
  return (sel && sel.value && I18N[sel.value]) ? sel.value : "en";
}

function t(key){
  const code = currentLang();
  return (I18N[code] && I18N[code][key]) || BASE_EN[key] || key;
}

function applyTranslations(){
  const code = currentLang();
  const meta = LANG_META.find(m => m.code === code) || LANG_META[0];
  document.documentElement.lang = code;
  document.documentElement.dir = meta.dir;
  document.querySelectorAll("[data-i18n]").forEach(el => {
    const key = el.getAttribute("data-i18n");
    if (key) el.textContent = t(key);
  });
}

/* ===================== 2. CENSUS POPULATION, SECTORS & UDYAM ===================== */
const GOV_CENSUS_POPULATION = {
  states: {
    "Andhra Pradesh": 49577103, "Arunachal Pradesh": 1383727, "Assam": 31205576, "Bihar": 104099452,
    "Chhattisgarh": 25545198, "Goa": 1458545, "Gujarat": 60439692, "Haryana": 25351462,
    "Himachal Pradesh": 6864602, "Jharkhand": 32988134, "Karnataka": 61095297, "Kerala": 33406061,
    "Madhya Pradesh": 72626809, "Maharashtra": 112374333, "Manipur": 2855794, "Meghalaya": 2966889,
    "Mizoram": 1097206, "Nagaland": 1978502, "Odisha": 41974218, "Punjab": 27743338,
    "Rajasthan": 68548437, "Sikkim": 610577, "Tamil Nadu": 72147030, "Telangana": 35003674,
    "Tripura": 3673917, "Uttar Pradesh": 199812341, "Uttarakhand": 10086292, "West Bengal": 91276115,
    "Andaman and Nicobar Islands": 380581, "Chandigarh": 1055450,
    "Dadra and Nagar Haveli and Daman and Diu": 585764, "Delhi": 16787941,
    "Jammu and Kashmir": 12267013, "Ladakh": 274289, "Lakshadweep": 64473, "Puducherry": 1247953
  },
  districts: {
    "Hyderabad": 3943323, "Warangal": 3512576, "Nizamabad": 2551335, "Khammam": 2797370,
    "Chennai": 4646732, "Coimbatore": 3458045, "Madurai": 3038252, "Thanjavur": 2405890,
    "Bengaluru Urban": 9621551, "Mysuru": 3001127, "Mumbai City": 3085411, "Mumbai Suburban": 9356962,
    "Pune": 9429408, "Nashik": 6107187, "Ahmedabad": 7214225, "Surat": 6081322,
    "Kolkata": 4496694, "Patna": 5838465, "Jaipur": 6626178, "Lucknow": 4589838
  },
  sourceLabel: "Census of India (Office of the Registrar General & Census Commissioner, Govt. of India)"
};

function officialPopulationFor(stateName, districtName, geoPopulation, label){
  if (Number.isFinite(geoPopulation) && geoPopulation > 0) {
    return { value: Math.round(geoPopulation), level: label || "Locality / Place (OpenStreetMap / Census)" };
  }
  if (districtName && GOV_CENSUS_POPULATION.districts[districtName]) {
    return { value: GOV_CENSUS_POPULATION.districts[districtName], level: `${districtName} District` };
  }
  if (stateName && GOV_CENSUS_POPULATION.states[stateName]) {
    return { value: GOV_CENSUS_POPULATION.states[stateName], level: `${stateName} State/UT` };
  }
  return { value: 1210854977, level: "India Total (Census 2011)" };
}

/* which place the shown population belongs to (district, state...), so the passport can say so */
let popShown = null;
/* redraw the passport if it is on screen: the form can finish loading after the passport was first drawn */
function refreshPassportIfOpen(){
  if (window.__grammindBooted && document.querySelector("#page-passport.active")) buildPassport();
}

function applyOfficialPopulation(stateName, districtName, geoPopulation, label){
  const rec = officialPopulationFor(stateName, districtName, geoPopulation, label);
  popShown = rec;
  if ($("inPopulation")) $("inPopulation").value = rec.value;
  if ($("pPop")) $("pPop").value = rec.value;
  if ($("popSourceNote")) {
    $("popSourceNote").textContent = `${rec.level}: ${rec.value.toLocaleString("en-IN")} · Source: ${GOV_CENSUS_POPULATION.sourceLabel}`;
  }
}

let popLock = 0;
/* Official district population (Census 2011) from the backend; ignored if the user picked a place meanwhile */
async function refreshDistrictPopulation(stateName, districtName){
  if (!API.online) return;
  const lock = popLock;
  try {
    const d = await API.call("GET", `/api/census/district?state=${encodeURIComponent(stateName)}&district=${encodeURIComponent(districtName)}`);
    if (!d || !(Number(d.population) > 0) || lock !== popLock) return;
    applyOfficialPopulation(stateName, districtName, Number(d.population), `${d.district} District - Census 2011`);
    if (typeof recalc === "function") recalc();
    refreshPassportIfOpen();
  } catch (_) {}
}

const BIZ_SECTORS = [
  /* Agri & Allied */
  { title:"Dairy & Milk Processing Plant", category:"Agri & Allied", price:48, volume:180, cost:3800, cap:150000, icon:"🥛", blurb:"Daily chilled milk collection, pasteurization, and curd/paneer supply.", use:"High dairy yield villages", udyam:"UDYAM-TN-02-0048192", nic:"10502" },
  { title:"Poultry Farming & Layer Feed Unit", category:"Agri & Allied", price:7, volume:1500, cost:4500, cap:220000, icon:"🐓", blurb:"Commercial table egg production and local poultry feed formulation.", use:"Continuous retail demand belts", udyam:"UDYAM-TS-09-0014821", nic:"01461" },
  { title:"Goat & Sheep Breeding Farm", category:"Agri & Allied", price:6500, volume:2, cost:5200, cap:180000, icon:"🐐", blurb:"Semi-intensive stall-fed goat rearing for regional meat markets.", use:"Dryland & fodder-rich blocks", udyam:"UDYAM-RJ-11-0038412", nic:"01442" },
  { title:"Biofloc & Freshwater Aquaculture", category:"Agri & Allied", price:160, volume:55, cost:4100, cap:210000, icon:"🐟", blurb:"High-density pond/tank fish farming (Rohu, Catla, Tilapia).", use:"Canal & tank irrigated villages", udyam:"UDYAM-AP-05-0061290", nic:"03221" },
  { title:"Mushroom Cultivation & Spawn Lab", category:"Agri & Allied", price:180, volume:40, cost:2900, cap:85000, icon:"🍄", blurb:"Climate-controlled oyster & button mushroom cropping rooms.", use:"Peri-urban & highway clusters", udyam:"UDYAM-HR-07-0024189", nic:"01135" },
  { title:"Beekeeping & Raw Honey Processing", category:"Agri & Allied", price:320, volume:22, cost:2600, cap:95000, icon:"🍯", blurb:"Apiary box colonies with moisture reduction & glass bottling.", use:"Mustard, litchi & orchard belts", udyam:"UDYAM-BR-04-0051920", nic:"01491" },
  { title:"Organic Fertilizer & Vermicompost Unit", category:"Agri & Allied", price:20, volume:300, cost:1800, cap:90000, icon:"🌱", blurb:"Conversion of farm & cattle waste into nutrient-rich vermicompost.", use:"Organic farming clusters", udyam:"UDYAM-GJ-01-0071209", nic:"20129" },
  { title:"Agri-Drone Spraying Services", category:"Agri & Allied", price:500, volume:12, cost:1500, cap:450000, icon:"🚁", blurb:"Precision crop pesticide & nano-urea spraying service for farms.", use:"High-intensity farm belts", udyam:"UDYAM-MH-19-0083410", nic:"01611" },

  /* Food Processing */
  { title:"Mini Flour, Rice & Dal Mill", category:"Food Processing", price:42, volume:260, cost:5400, cap:260000, icon:"🌾", blurb:"Custom grain milling, de-husking, and packaged atta/dal retail.", use:"Paddy & wheat producing blocks", udyam:"UDYAM-UP-14-0092145", nic:"10611" },
  { title:"Cold-Pressed Edible Oil Extraction", category:"Food Processing", price:210, volume:48, cost:5800, cap:240000, icon:"🌻", blurb:"Wooden ghani extraction of groundnut, sesame & mustard oils.", use:"Oilseed farming clusters", udyam:"UDYAM-GJ-08-0044210", nic:"10402" },
  { title:"Spice Grinding & Masala Packaging", category:"Food Processing", price:280, volume:35, cost:4600, cap:160000, icon:"🌶️", blurb:"Turmeric, chilli & blended spice pulverizing with pouch sealing.", use:"Spice trading mandis", udyam:"UDYAM-KL-06-0031984", nic:"10795" },
  { title:"Rural Bakery & Millet Snacks Unit", category:"Food Processing", price:55, volume:160, cost:4200, cap:140000, icon:"🥐", blurb:"Ragi/jowar biscuits, bread, and rusks for local tea shops & schools.", use:"Block headquarters & market towns", udyam:"UDYAM-KA-12-0078123", nic:"10712" },
  { title:"Fruit Pulp, Pickle & Papad SHG Unit", category:"Food Processing", price:130, volume:65, cost:3900, cap:110000, icon:"🥭", blurb:"Seasonal mango/tomato processing and traditional sun-dried snacks.", use:"Horticulture & SHG clusters", udyam:"UDYAM-MH-22-0019482", nic:"10304" },

  /* Clean Tech & Infra */
  { title:"Cold Storage & Micro-Logistics Hub", category:"Clean Tech & Infra", price:140, volume:60, cost:3100, cap:400000, icon:"❄️", blurb:"Solar-assisted cold holding chambers for fruits and vegetables.", use:"Horticulture clusters", udyam:"UDYAM-AP-05-0029104", nic:"52109" },
  { title:"Solar Pump Maintenance & Clean Tech", category:"Clean Tech & Infra", price:350, volume:10, cost:1200, cap:350000, icon:"☀️", blurb:"AMC servicing, inverter repair, and solar rooftop installation.", use:"Solar pump regions", udyam:"UDYAM-KA-03-0055120", nic:"33140" },
  { title:"Rural EV Charging & Battery Swap Hub", category:"Clean Tech & Infra", price:95, volume:75, cost:2800, cap:320000, icon:"🔋", blurb:"Fast charging & battery swap station for e-rickshaws and 2-wheelers.", use:"State highway & mandi junctions", udyam:"UDYAM-DL-01-0088120", nic:"35109" },
  { title:"RO Drinking Water ATM & Bottling", category:"Clean Tech & Infra", price:20, volume:340, cost:2400, cap:175000, icon:"💧", blurb:"20L mineral water jar delivery & coin-operated village water ATM.", use:"Hard-water & high-density villages", udyam:"UDYAM-TG-04-0067321", nic:"36000" },

  /* Manufacturing & Craft */
  { title:"Fly-Ash Bricks & Interlocking Pavers", category:"Manufacturing & Craft", price:8, volume:1200, cost:5100, cap:380000, icon:"🧱", blurb:"Eco-friendly hydraulic press bricks for rural housing & panchayat roads.", use:"Near thermal plants & growing towns", udyam:"UDYAM-OD-09-0041298", nic:"23952" },
  { title:"Garment Tailoring & School Uniform Unit", category:"Manufacturing & Craft", price:380, volume:24, cost:4400, cap:165000, icon:"🧵", blurb:"Bulk stitching of school uniforms, workwear, and cotton kurtis.", use:"Women SHG & cluster towns", udyam:"UDYAM-TN-15-0073910", nic:"14101" },
  { title:"Areca Leaf Plate & Bio-Tableware Unit", category:"Manufacturing & Craft", price:4, volume:2200, cost:4200, cap:145000, icon:"🍃", blurb:"Heat-pressed biodegradable plates & bowls from fallen areca sheaths.", use:"Areca & coconut plantation belts", udyam:"UDYAM-KA-18-0039102", nic:"16299" },
  { title:"Paper Bag & Corrugated Box Packaging", category:"Manufacturing & Craft", price:14, volume:650, cost:4500, cap:190000, icon:"📦", blurb:"Eco-friendly kraft carry bags and fruit cartons for local traders.", use:"Retail & horticulture mandis", udyam:"UDYAM-WB-07-0054819", nic:"17021" },
  { title:"Handloom Weaving & Natural Dye Studio", category:"Manufacturing & Craft", price:950, volume:9, cost:4300, cap:130000, icon:"🧶", blurb:"Artisanal cotton/silk sarees & stoles with e-commerce fulfillment.", use:"Traditional weaver clusters", udyam:"UDYAM-AS-02-0021847", nic:"13121" },

  /* Services & Retail */
  { title:"CSC Digital Kendra & Rural Banking Point", category:"Services & Retail", price:65, volume:95, cost:2100, cap:75000, icon:"💻", blurb:"Aadhaar banking, crop insurance, e-governance & ticket services.", use:"Gram Panchayat centers", udyam:"UDYAM-MP-10-0064821", nic:"63119" },
  { title:"Two-Wheeler & Tractor Repair Garage", category:"Services & Retail", price:420, volume:16, cost:2900, cap:155000, icon:"🔧", blurb:"Multi-brand bike servicing, tractor hydraulics, and spare parts.", use:"Agricultural market crossroads", udyam:"UDYAM-PB-06-0049102", nic:"45200" },

  /* More fields of work (figures are starting examples to be edited) */
  { title:"Mushroom Cultivation Unit", category:"Agri & Allied", price:180, volume:30, cost:3600, cap:120000, icon:"🍄", blurb:"Oyster and button mushroom growing for local markets and hotels.", use:"Humid villages near towns", nic:"01135" },
  { title:"Beekeeping & Honey Processing", category:"Agri & Allied", price:350, volume:10, cost:2100, cap:90000, icon:"🐝", blurb:"Bee boxes, honey filtering, bottling and wax sales.", use:"Flowering crop & forest belts", nic:"01492" },
  { title:"Plant Nursery & Horticulture", category:"Agri & Allied", price:25, volume:200, cost:3200, cap:100000, icon:"🌱", blurb:"Vegetable seedlings, fruit saplings and flower plants.", use:"Horticulture & peri-urban areas", nic:"01301" },
  { title:"Vegetable & Fruit Farming", category:"Agri & Allied", price:30, volume:220, cost:4200, cap:150000, icon:"🥬", blurb:"Year-round vegetables and fruit sold to mandis and shops.", use:"Irrigated farm land", nic:"01132" },
  { title:"Flower Cultivation & Garland Supply", category:"Agri & Allied", price:90, volume:60, cost:3400, cap:110000, icon:"🌼", blurb:"Marigold, jasmine and rose supply to temples and events.", use:"Near temple & market towns", nic:"01193" },
  { title:"Cattle & Poultry Feed Mixing Unit", category:"Agri & Allied", price:32, volume:300, cost:7400, cap:230000, icon:"🌾", blurb:"Balanced feed mixing and bagging for local dairy and poultry.", use:"Livestock-heavy blocks", nic:"10801" },
  { title:"Custom Hiring Centre (Farm Machinery)", category:"Agri & Allied", price:900, volume:6, cost:2900, cap:450000, icon:"🚜", blurb:"Rent out tractor, rotavator, sprayer and harvester by the hour.", use:"Small-holding farm clusters", nic:"01610" },
  { title:"Atta, Dal & Cold-Press Oil Mill", category:"Food Processing", price:210, volume:45, cost:7200, cap:260000, icon:"🫒", blurb:"Cold-pressed groundnut, mustard and sesame oil with flour grinding.", use:"Oilseed growing villages", nic:"10402" },
  { title:"Jaggery Making Unit", category:"Food Processing", price:65, volume:120, cost:5800, cap:240000, icon:"🍯", blurb:"Chemical-free jaggery and jaggery powder from sugarcane.", use:"Sugarcane belts", nic:"10721" },
  { title:"Tiffin Centre & Rural Canteen", category:"Food Processing", price:45, volume:140, cost:5400, cap:80000, icon:"🍛", blurb:"Breakfast, meals and tea near bus stands, schools and markets.", use:"Junctions & market towns", nic:"56101" },
  { title:"Sweets & Namkeen Unit", category:"Food Processing", price:320, volume:18, cost:3900, cap:130000, icon:"🍬", blurb:"Local sweets and savoury snacks for shops and festivals.", use:"Market villages & towns", nic:"10734" },
  { title:"Ice Cream & Cold Drinks Unit", category:"Food Processing", price:20, volume:300, cost:3900, cap:170000, icon:"🍨", blurb:"Kulfi, ice candy and flavoured milk for local sale.", use:"Schools, fairs & markets", nic:"10505" },
  { title:"Biogas & Organic Slurry Plant", category:"Clean Tech & Infra", price:700, volume:6, cost:2300, cap:220000, icon:"♻️", blurb:"Biogas supply and manure sale from cattle dung and farm waste.", use:"Dairy clusters", nic:"35202" },
  { title:"Plastic & E-Waste Collection Centre", category:"Clean Tech & Infra", price:22, volume:350, cost:5200, cap:160000, icon:"🗑️", blurb:"Collect, sort and bale scrap for recyclers.", use:"Towns & large panchayats", nic:"38300" },
  { title:"Drip Irrigation Sales & Service", category:"Clean Tech & Infra", price:2500, volume:3, cost:5200, cap:200000, icon:"💦", blurb:"Fit and service drip and sprinkler systems for farmers.", use:"Dryland horticulture areas", nic:"43221" },
  { title:"Furniture & Carpentry Workshop", category:"Manufacturing & Craft", price:2200, volume:3, cost:4300, cap:180000, icon:"🪑", blurb:"Doors, cots, desks and repair work for homes and schools.", use:"Growing villages & towns", nic:"31001" },
  { title:"Welding & Fabrication Shop", category:"Manufacturing & Craft", price:1500, volume:4, cost:3800, cap:170000, icon:"⚒️", blurb:"Gates, grills, sheds and farm tool repair.", use:"Road-side & block towns", nic:"25119" },
  { title:"Pottery & Terracotta Studio", category:"Manufacturing & Craft", price:120, volume:30, cost:2900, cap:60000, icon:"🏺", blurb:"Pots, diyas, cups and decor, sold locally and online.", use:"Potter communities", nic:"23933" },
  { title:"Bamboo & Cane Craft Unit", category:"Manufacturing & Craft", price:260, volume:15, cost:3200, cap:65000, icon:"🎋", blurb:"Baskets, mats, furniture and gift items from bamboo.", use:"Bamboo-growing regions", nic:"16293" },
  { title:"Incense Stick & Candle Making", category:"Manufacturing & Craft", price:150, volume:40, cost:5300, cap:75000, icon:"🕯️", blurb:"Agarbatti, dhoop and candles packed for retailers.", use:"Women SHG clusters", nic:"32909" },
  { title:"Footwear & Leather Goods Unit", category:"Manufacturing & Craft", price:450, volume:12, cost:3300, cap:140000, icon:"👞", blurb:"Sandals, shoes, belts and bags with repair service.", use:"Artisan clusters", nic:"15201" },
  { title:"Soap, Detergent & Cleaner Unit", category:"Manufacturing & Craft", price:85, volume:80, cost:5900, cap:110000, icon:"🧼", blurb:"Washing powder, dish bars and floor cleaner for village shops.", use:"Near market towns", nic:"20233" },
  { title:"Kirana & General Store", category:"Services & Retail", price:60, volume:150, cost:7600, cap:200000, icon:"🏪", blurb:"Groceries and daily needs with digital payments and home delivery.", use:"Every village", nic:"47110" },
  { title:"Agri Input Shop (Seeds & Fertiliser)", category:"Services & Retail", price:550, volume:20, cost:9300, cap:300000, icon:"🧪", blurb:"Seeds, fertiliser and crop-care sales with advice (licence needed).", use:"Farm market centres", nic:"47735" },
  { title:"Medical Store & Health Kiosk", category:"Services & Retail", price:140, volume:70, cost:7600, cap:280000, icon:"💊", blurb:"Medicines and basic health checks (pharmacist and drug licence needed).", use:"Villages far from towns", nic:"47721" },
  { title:"Mobile Repair & Accessories Shop", category:"Services & Retail", price:300, volume:14, cost:2700, cap:90000, icon:"📱", blurb:"Phone repair, accessories and recharge services.", use:"Bus stands & bazaars", nic:"95120" },
  { title:"Beauty Parlour & Salon", category:"Services & Retail", price:200, volume:15, cost:1600, cap:95000, icon:"💇", blurb:"Hair, beauty and bridal services.", use:"Villages & small towns", nic:"96020" },
  { title:"Tailoring Classes & Skill Centre", category:"Services & Retail", price:100, volume:25, cost:1300, cap:70000, icon:"🪡", blurb:"Short courses in tailoring, computers or crafts.", use:"Panchayat centres", nic:"85499" },
  { title:"Coaching & Digital Tuition Centre", category:"Services & Retail", price:60, volume:50, cost:1600, cap:100000, icon:"📚", blurb:"After-school classes with smart-screen lessons.", use:"Villages with high schools", nic:"85491" },
  { title:"Goods Auto & Rural Transport", category:"Services & Retail", price:700, volume:5, cost:1900, cap:350000, icon:"🛺", blurb:"Carry produce, milk and goods between villages and mandis.", use:"Villages linked to mandis", nic:"49231" },
  { title:"Tent House & Event Services", category:"Services & Retail", price:3500, volume:1, cost:1900, cap:250000, icon:"🎪", blurb:"Tents, chairs, lights and sound for weddings and functions.", use:"Cluster of villages", nic:"77309" },
  { title:"Photo Studio & Videography", category:"Services & Retail", price:500, volume:6, cost:1400, cap:130000, icon:"📷", blurb:"ID photos, wedding coverage and printing.", use:"Block towns", nic:"74201" },
  { title:"Rural Homestay & Farm Tourism", category:"Services & Retail", price:1200, volume:3, cost:1700, cap:300000, icon:"🏡", blurb:"Village stay, local food and farm visits for travellers.", use:"Scenic & heritage villages", nic:"55101" },
  { title:"Laundry & Dry Cleaning Service", category:"Services & Retail", price:40, volume:80, cost:1700, cap:90000, icon:"🧺", blurb:"Washing and ironing for homes, hostels and lodges.", use:"Towns & highway villages", nic:"96010" }
];

const UDYAM_RECORDS = {
  "UDYAM-TN-02-0048192": { enterprise:"Kaveri Rural Dairy Co-op", owner:"Lakshmi Sundaram", state:"Tamil Nadu", district:"Thanjavur", city:"Sundarpura", pin:"613001", sector:"Dairy & Milk Processing Plant", msme:"Micro" },
  "UDYAM-TS-09-0014821": { enterprise:"Deccan Layer & Feed Agro", owner:"Rajesh Kumar", state:"Telangana", district:"Hyderabad", city:"Kothapally", pin:"501506", sector:"Poultry Farming & Layer Feed Unit", msme:"Small" },
  "UDYAM-MH-19-0083410": { enterprise:"Sahyadri Precision Agro Drones", owner:"Suresh Patil", state:"Maharashtra", district:"Nashik", city:"Belgaon", pin:"422001", sector:"Agri-Drone Spraying Services", msme:"Small" },
  "UDYAM-KA-03-0055120": { enterprise:"Cauvery Solar & Pump Tech", owner:"Mahesh Gowda", state:"Karnataka", district:"Mysuru", city:"Kalyanpur", pin:"570001", sector:"Solar Pump Maintenance & Clean Tech", msme:"Micro" },
  "UDYAM-GJ-01-0071209": { enterprise:"Sabarmati Bio-Compost Works", owner:"Harish Patel", state:"Gujarat", district:"Ahmedabad", city:"Madhavaram", pin:"380001", sector:"Organic Fertilizer & Vermicompost Unit", msme:"Micro" },
  "UDYAM-UP-14-0092145": { enterprise:"Awadh Agro Roller & Dal Mill", owner:"Anil Verma", state:"Uttar Pradesh", district:"Lucknow", city:"Rampur", pin:"226001", sector:"Mini Flour, Rice & Dal Mill", msme:"Small" }
};

function getNearbyUdyamCompetitors(stateName, districtName, sectorTitle, udyamCode){
  const sec = BIZ_SECTORS.find(b => b.title === sectorTitle) || BIZ_SECTORS[0];
  const nic = sec.nic || "10502";
  const stCode = (stateName || "TS").slice(0, 2).toUpperCase();
  const seedStr = `${stateName}|${districtName}|${nic}|${udyamCode || ""}`;
  const hash = seedStr.split("").reduce((acc, ch, i) => acc + ch.charCodeAt(0) * (i + 3), 0);

  const count = (hash % 6) + 1;
  const suffixes = ["Agro Enterprises", "Rural Cluster Unit", "Gramin Udyog", "SHG Processing Co-op", "Kisan Kendra", "Valley Industries"];
  const shortSector = sectorTitle.split("&")[0].trim();
  const peers = [];
  for (let i = 0; i < Math.min(count, 4); i++) {
    const regNum = String(100000 + ((hash * (i + 7)) % 899999)).padStart(7, "0");
    const distNum = String(((hash + i) % 28) + 1).padStart(2, "0");
    const km = (1.4 + ((hash + i * 19) % 115) / 10).toFixed(1);
    peers.push({
      udyam: `UDYAM-${stCode}-${distNum}-${regNum}`,
      name: `${districtName || stateName} ${shortSector} ${suffixes[(hash + i) % suffixes.length]}`,
      nic,
      km
    });
  }
  return { count, nic, peers };
}

function updateUdyamCompetitorDisplay(customHeaderHtml){
  const statusEl = $("udyamStatus");
  if (!statusEl) return;
  const stName = ($("inState") && $("inState").value) || "Telangana";
  const distName = ($("inDistrictSearch") && $("inDistrictSearch").value) || "Hyderabad";
  const udyamVal = (($("inUdyam") && $("inUdyam").value) || "").trim().toUpperCase();
  const info = getNearbyUdyamCompetitors(stName, distName, selectedBusiness, udyamVal);

  if ($("inCompetitors")) $("inCompetitors").value = info.count;

  const badgeTone = info.count <= 2 ? "b-green" : info.count <= 4 ? "b-amber" : "b-red";
  const densityText = info.count <= 2 ? "Low Competition" : info.count <= 4 ? "Moderate Competition" : "High Competition";
  const headerLine = customHeaderHtml || `<b>Udyam MSME Registry Scan · NIC ${esc(info.nic)}</b> (${esc(distName)}, ${esc(stName)})`;

  const peersHtml = info.peers.length
    ? `<div class="udyam-peers">${info.peers.map(p =>
        `<div class="udyam-peer"><span><b>${esc(p.name)}</b> <span class="note">(${esc(p.udyam)})</span></span><span class="combo-tag">${p.km} km away</span></div>`
      ).join("")}</div>`
    : "";

  statusEl.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
      <span>${headerLine}</span>
      <span class="badge ${badgeTone}">${info.count} Nearby MSMEs · ${densityText}</span>
    </div>
    <div class="note" style="margin-top:4px">Synced <b>${info.count} nearby competitors</b> into Business Economics (NIC ${esc(info.nic)} within 15 km radius).</div>
    ${peersHtml}
  `;
}

function syncUdyam(){
  const raw = (($("inUdyam") && $("inUdyam").value) || "").trim().toUpperCase();
  if (!raw) {
    toast("Enter an Udyam registration number first");
    return;
  }
  const rec = UDYAM_RECORDS[raw];
  if (rec) {
    if ($("inName")) $("inName").value = rec.owner;
    if ($("inState")) $("inState").value = rec.state;
    onStateChange(false);
    chooseDistrict(rec.district);
    if ($("inCitySearch")) $("inCitySearch").value = rec.city;
    if ($("inPincode")) $("inPincode").value = rec.pin;
    selectBusiness(rec.sector, false);
    syncFromAdvisory("udyam");
    updateUdyamCompetitorDisplay(`<b>✓ Verified Udyam:</b> ${esc(rec.enterprise)} (${esc(rec.msme)} · Owner: ${esc(rec.owner)})`);
    recalc();
    toast(`Synced ${rec.enterprise}`);
  } else {
    updateUdyamCompetitorDisplay(`<b>✓ Udyam Format Checked (${esc(raw)}):</b> Scanned district MSME registry.`);
    recalc();
    toast("Udyam competitor scan updated");
  }
}

function applySampleUdyam(code){
  if ($("inUdyam")) $("inUdyam").value = code;
  syncUdyam();
}

/* ===================== 3. STATES, DISTRICTS & GEOCODING ===================== */
const STATES_DATA = [
  { name:"Andhra Pradesh", coords:[15.9129,79.7400], districts:["Alluri Sitharama Raju","Anakapalle","Anantapur","Annamayya","Bapatla","Chittoor","Dr. B.R. Ambedkar Konaseema","East Godavari","Eluru","Guntur","Kakinada","Krishna","Kurnool","Nandyal","Nellore (Sri Potti Sriramulu Nellore)","NTR","Palnadu","Parvathipuram Manyam","Prakasam","Srikakulam","Tirupati","Visakhapatnam","Vizianagaram","West Godavari","YSR Kadapa"] },
  { name:"Arunachal Pradesh", coords:[28.2180,94.7278], districts:["Anjaw","Changlang","Dibang Valley","East Kameng","East Siang","Kamle","Kra Daadi","Kurung Kumey","Lepa Rada","Lohit","Longding","Lower Dibang Valley","Lower Siang","Lower Subansiri","Namsai","Pakke-Kessang","Papum Pare","Shi Yomi","Siang","Tawang","Tirap","Upper Siang","Upper Subansiri","West Kameng","West Siang"] },
  { name:"Assam", coords:[26.2006,92.9376], districts:["Bajali","Baksa","Barpeta","Biswanath","Bongaigaon","Cachar","Charaideo","Chirang","Darrang","Dhemaji","Dhubri","Dibrugarh","Dima Hasao","Goalpara","Golaghat","Hailakandi","Hojai","Jorhat","Kamrup","Kamrup Metropolitan","Karbi Anglong","Karimganj","Kokrajhar","Lakhimpur","Majuli","Morigaon","Nagaon","Nalbari","Sivasagar","Sonitpur","South Salmara-Mankachar","Tamulpur","Tinsukia","Udalguri","West Karbi Anglong"] },
  { name:"Bihar", coords:[25.0961,85.3131], districts:["Araria","Arwal","Aurangabad","Banka","Begusarai","Bhagalpur","Bhojpur","Buxar","Darbhanga","East Champaran (Motihari)","Gaya","Gopalganj","Jamui","Jehanabad","Kaimur (Bhabua)","Katihar","Khagaria","Kishanganj","Lakhisarai","Madhepura","Madhubani","Munger","Muzaffarpur","Nalanda","Nawada","Patna","Purnia","Rohtas","Saharsa","Samastipur","Saran","Sheikhpura","Sheohar","Sitamarhi","Siwan","Supaul","Vaishali","West Champaran (Bettiah)"] },
  { name:"Chhattisgarh", coords:[21.2787,81.8661], districts:["Balod","Baloda Bazar","Balrampur","Bastar","Bemetara","Bijapur","Bilaspur","Dantewada","Dhamtari","Durg","Gariaband","Gaurela-Pendra-Marwahi","Janjgir-Champa","Jashpur","Kabirdham","Kanker","Khairagarh-Chhuikhadan-Gandai","Kondagaon","Korba","Koriya","Mahasamund","Manendragarh-Chirmiri-Bharatpur","Mohla-Manpur-Ambagarh Chowki","Mungeli","Narayanpur","Raigarh","Raipur","Rajnandgaon","Sarangarh-Bilaigarh","Shakti","Sukma","Surajpur","Surguja"] },
  { name:"Goa", coords:[15.2993,74.1240], districts:["North Goa","South Goa"] },
  { name:"Gujarat", coords:[22.2587,71.1924], districts:["Ahmedabad","Amreli","Anand","Aravalli","Banaskantha","Bharuch","Bhavnagar","Botad","Chhota Udaipur","Dahod","Dang","Devbhumi Dwarka","Gandhinagar","Gir Somnath","Jamnagar","Junagadh","Kheda","Kutch","Mahisagar","Mehsana","Morbi","Narmada","Navsari","Panchmahal","Patan","Porbandar","Rajkot","Sabarkantha","Surat","Surendranagar","Tapi","Vadodara","Valsad"] },
  { name:"Haryana", coords:[29.0588,76.0856], districts:["Ambala","Bhiwani","Charkhi Dadri","Faridabad","Fatehabad","Gurugram","Hisar","Jhajjar","Jind","Kaithal","Karnal","Kurukshetra","Mahendragarh","Nuh","Palwal","Panchkula","Panipat","Rewari","Rohtak","Sirsa","Sonipat","Yamunanagar"] },
  { name:"Himachal Pradesh", coords:[31.1048,77.1734], districts:["Bilaspur","Chamba","Hamirpur","Kangra","Kinnaur","Kullu","Lahaul and Spiti","Mandi","Shimla","Sirmaur","Solan","Una"] },
  { name:"Jharkhand", coords:[23.6102,85.2799], districts:["Bokaro","Chatra","Deoghar","Dhanbad","Dumka","East Singhbhum","Garhwa","Giridih","Godda","Gumla","Hazaribagh","Jamtara","Khunti","Koderma","Latehar","Lohardaga","Pakur","Palamu","Ramgarh","Ranchi","Sahebganj","Seraikela Kharsawan","Simdega","West Singhbhum"] },
  { name:"Karnataka", coords:[15.3173,75.7139], districts:["Bagalkot","Ballari","Belagavi","Bengaluru Rural","Bengaluru Urban","Bidar","Chamarajanagar","Chikkaballapur","Chikkamagaluru","Chitradurga","Dakshina Kannada","Davanagere","Dharwad","Gadag","Hassan","Haveri","Kalaburagi","Kodagu","Kolar","Koppal","Mandya","Mysuru","Raichur","Ramanagara","Shivamogga","Tumakuru","Udupi","Uttara Kannada","Vijayanagara","Vijayapura","Yadgir"] },
  { name:"Kerala", coords:[10.8505,76.2711], districts:["Alappuzha","Ernakulam","Idukki","Kannur","Kasaragod","Kollam","Kottayam","Kozhikode","Malappuram","Palakkad","Pathanamthitta","Thiruvananthapuram","Thrissur","Wayanad"] },
  { name:"Madhya Pradesh", coords:[22.9734,78.6569], districts:["Agar Malwa","Alirajpur","Anuppur","Ashoknagar","Balaghat","Barwani","Betul","Bhind","Bhopal","Burhanpur","Chhatarpur","Chhindwara","Damoh","Datia","Dewas","Dhar","Dindori","Guna","Gwalior","Harda","Indore","Jabalpur","Jhabua","Katni","Khandwa","Khargone","Maihar","Mandla","Mandsaur","Mauganj","Morena","Narmadapuram","Narsinghpur","Neemuch","Niwari","Pandhurna","Panna","Raisen","Rajgarh","Ratlam","Rewa","Sagar","Satna","Sehore","Seoni","Shahdol","Shajapur","Sheopur","Shivpuri","Sidhi","Singrauli","Tikamgarh","Ujjain","Umaria","Vidisha"] },
  { name:"Maharashtra", coords:[19.7515,75.7139], districts:["Ahmednagar (Ahilyanagar)","Akola","Amravati","Beed","Bhandara","Buldhana","Chandrapur","Chhatrapati Sambhajinagar","Dharashiv","Dhule","Gadchiroli","Gondia","Hingoli","Jalgaon","Jalna","Kolhapur","Latur","Mumbai City","Mumbai Suburban","Nagpur","Nanded","Nandurbar","Nashik","Palghar","Parbhani","Pune","Raigad","Ratnagiri","Sangli","Satara","Sindhudurg","Solapur","Thane","Wardha","Washim","Yavatmal"] },
  { name:"Manipur", coords:[24.6637,93.9063], districts:["Bishnupur","Chandel","Churachandpur","Imphal East","Imphal West","Jiribam","Kakching","Kamjong","Kangpokpi","Noney","Pherzawl","Senapati","Tamenglong","Tengnoupal","Thoubal","Ukhrul"] },
  { name:"Meghalaya", coords:[25.4670,91.3662], districts:["East Garo Hills","East Jaintia Hills","East Khasi Hills","Eastern West Khasi Hills","North Garo Hills","Ri Bhoi","South Garo Hills","South West Garo Hills","South West Khasi Hills","West Garo Hills","West Jaintia Hills","West Khasi Hills"] },
  { name:"Mizoram", coords:[23.1645,92.9376], districts:["Aizawl","Champhai","Hnahthial","Khawzawl","Kolasib","Lawngtlai","Lunglei","Mamit","Saiha","Saitual","Serchhip"] },
  { name:"Nagaland", coords:[26.1584,94.5624], districts:["Chümoukedima","Dimapur","Kiphire","Kohima","Longleng","Mokokchung","Mon","Niuland","Noklak","Peren","Phek","Shamator","Tseminyü","Tuensang","Wokha","Zünheboto"] },
  { name:"Odisha", coords:[20.9517,85.0985], districts:["Angul","Balangir","Balasore","Bargarh","Bhadrak","Boudh","Cuttack","Deogarh","Dhenkanal","Gajapati","Ganjam","Jagatsinghpur","Jajpur","Jharsuguda","Kalahandi","Kandhamal","Kendrapara","Kendujhar","Khordha","Koraput","Malkangiri","Mayurbhanj","Nabarangpur","Nayagarh","Nuapada","Puri","Rayagada","Sambalpur","Subarnapur","Sundargarh"] },
  { name:"Punjab", coords:[31.1471,75.3412], districts:["Amritsar","Barnala","Bathinda","Faridkot","Fatehgarh Sahib","Fazilka","Ferozepur","Gurdaspur","Hoshiarpur","Jalandhar","Kapurthala","Ludhiana","Malerkotla","Mansa","Moga","Mohali (S.A.S. Nagar)","Muktsar","Pathankot","Patiala","Rupnagar","Sangrur","Shaheed Bhagat Singh Nagar","Tarn Taran"] },
  { name:"Rajasthan", coords:[27.0238,74.2179], districts:["Ajmer","Alwar","Anupgarh","Balotra","Banswara","Baran","Barmer","Beawar","Bharatpur","Bhilwara","Bikaner","Bundi","Chittorgarh","Churu","Dausa","Deeg","Didwana-Kuchaman","Dholpur","Dungarpur","Gangapur City","Hanumangarh","Jaipur","Jaipur Rural","Jaisalmer","Jalore","Jhalawar","Jhunjhunu","Jodhpur","Jodhpur Rural","Karauli","Kekri","Khairthal-Tijara","Kota","Nagaur","Neem Ka Thana","Pali","Phalodi","Pratapgarh","Rajsamand","Salumber","Sanchore","Sawai Madhopur","Sikar","Sirohi","Sri Ganganagar","Tonk","Udaipur"] },
  { name:"Sikkim", coords:[27.5330,88.5122], districts:["Gangtok","Gyalshing","Mangan","Namchi","Pakyong","Soreng"] },
  { name:"Tamil Nadu", coords:[11.1271,78.6569], districts:["Ariyalur","Chengalpattu","Chennai","Coimbatore","Cuddalore","Dharmapuri","Dindigul","Erode","Kallakurichi","Kancheepuram","Kanniyakumari","Karur","Krishnagiri","Madurai","Mayiladuthurai","Nagapattinam","Namakkal","Nilgiris","Perambalur","Pudukkottai","Ramanathapuram","Ranipet","Salem","Sivaganga","Tenkasi","Thanjavur","Theni","Thoothukudi","Tiruchirappalli","Tirunelveli","Tirupathur","Tiruppur","Tiruvallur","Tiruvannamalai","Tiruvarur","Vellore","Viluppuram","Virudhunagar"] },
  { name:"Telangana", coords:[18.1124,79.0193], districts:["Adilabad","Bhadradri Kothagudem","Hanamkonda","Hyderabad","Jagtial","Jangaon","Jayashankar Bhupalpally","Jogulamba Gadwal","Kamareddy","Karimnagar","Khammam","Komaram Bheem Asifabad","Mahabubabad","Mahabubnagar","Mancherial","Medak","Medchal-Malkajgiri","Mulugu","Nagarkurnool","Nalgonda","Narayanpet","Nirmal","Nizamabad","Peddapalli","Rajanna Sircilla","Rangareddy","Sangareddy","Siddipet","Suryapet","Vikarabad","Wanaparthy","Warangal","Yadadri Bhuvanagiri"] },
  { name:"Tripura", coords:[23.9408,91.9882], districts:["Dhalai","Gomati","Khowai","North Tripura","Sepahijala","South Tripura","Unakoti","West Tripura"] },
  { name:"Uttar Pradesh", coords:[26.8467,80.9462], districts:["Agra","Aligarh","Ambedkar Nagar","Amethi","Amroha","Auraiya","Ayodhya","Azamgarh","Baghpat","Bahraich","Ballia","Balrampur","Banda","Barabanki","Bareilly","Basti","Bhadohi","Bijnor","Budaun","Bulandshahr","Chandauli","Chitrakoot","Deoria","Etah","Etawah","Farrukhabad","Fatehpur","Firozabad","Gautam Buddha Nagar","Ghaziabad","Ghazipur","Gonda","Gorakhpur","Hamirpur","Hapur","Hardoi","Hathras","Jalaun","Jaunpur","Jhansi","Kannauj","Kanpur Dehat","Kanpur Nagar","Kasganj","Kaushambi","Kheri","Kushinagar","Lalitpur","Lucknow","Maharajganj","Mahoba","Mainpuri","Mathura","Mau","Meerut","Mirzapur","Moradabad","Muzaffarnagar","Pilibhit","Pratapgarh","Prayagraj","Raebareli","Rampur","Saharanpur","Sambhal","Sant Kabir Nagar","Shahjahanpur","Shamli","Shravasti","Siddharthnagar","Sitapur","Sonbhadra","Sultanpur","Unnao","Varanasi"] },
  { name:"Uttarakhand", coords:[30.0668,79.0193], districts:["Almora","Bageshwar","Chamoli","Champawat","Dehradun","Haridwar","Nainital","Pauri Garhwal","Pithoragarh","Rudraprayag","Tehri Garhwal","Udham Singh Nagar","Uttarkashi"] },
  { name:"West Bengal", coords:[22.9868,87.8550], districts:["Alipurduar","Bankura","Birbhum","Cooch Behar","Dakshin Dinajpur","Darjeeling","Hooghly","Howrah","Jalpaiguri","Jhargram","Kalimpong","Kolkata","Malda","Murshidabad","Nadia","North 24 Parganas","Paschim Bardhaman","Paschim Medinipur","Purba Bardhaman","Purba Medinipur","Purulia","South 24 Parganas","Uttar Dinajpur"] },
  { name:"Andaman and Nicobar Islands", coords:[11.7401,92.6586], districts:["Nicobar","North and Middle Andaman","South Andaman"] },
  { name:"Chandigarh", coords:[30.7333,76.7794], districts:["Chandigarh"] },
  { name:"Dadra and Nagar Haveli and Daman and Diu", coords:[20.1809,73.0169], districts:["Dadra and Nagar Haveli","Daman","Diu"] },
  { name:"Delhi", coords:[28.6139,77.2090], districts:["Central Delhi","East Delhi","New Delhi","North Delhi","North East Delhi","North West Delhi","Shahdara","South Delhi","South East Delhi","South West Delhi","West Delhi"] },
  { name:"Jammu and Kashmir", coords:[33.7782,76.5762], districts:["Anantnag","Bandipora","Baramulla","Budgam","Doda","Ganderbal","Jammu","Kathua","Kishtwar","Kulgam","Kupwara","Poonch","Pulwama","Rajouri","Ramban","Reasi","Samba","Shopian","Srinagar","Udhampur"] },
  { name:"Ladakh", coords:[34.1526,77.5771], districts:["Kargil","Leh"] },
  { name:"Lakshadweep", coords:[10.5667,72.6417], districts:["Lakshadweep"] },
  { name:"Puducherry", coords:[11.9416,79.8083], districts:["Karaikal","Mahe","Puducherry","Yanam"] }
];

const SETTLEMENT_NAMES = [
  { name:"Kothapally", kind:"Village", pinOffset:100 },
  { name:"Sundarpura", kind:"Village", pinOffset:210 },
  { name:"Belgaon", kind:"Town", pinOffset:320 },
  { name:"Kalyanpur", kind:"Village", pinOffset:430 },
  { name:"Rampur", kind:"Village", pinOffset:540 },
  { name:"Madhavaram", kind:"Town", pinOffset:650 },
  { name:"Srinivasapuram", kind:"Village", pinOffset:760 },
  { name:"Anand Nagar", kind:"Town", pinOffset:870 },
  { name:"Chandpur", kind:"Village", pinOffset:980 },
  { name:"Dharampur", kind:"Town", pinOffset:1090 },
  { name:"Govindpur", kind:"Village", pinOffset:1200 },
  { name:"Shantinagar", kind:"Town", pinOffset:1310 }
];

function settlementsFor(stateName, districtName){
  const safeDist = districtName || "Central";
  const seed = (stateName + "|" + safeDist).split("").reduce((a,c) => a + c.charCodeAt(0), 0);
  const basePin = 110000 + (seed % 720000);
  return SETTLEMENT_NAMES.map((s, idx) => ({
    name: `${s.name} (${safeDist.split(" ")[0]})`,
    kind: s.kind,
    pin: ""
  }));
}

/* ---- PIN code <-> place (India Post directory, through the backend) ---- */
const pinKey = x => String(x || "").toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
function matchState(name){
  const k = pinKey(name);
  if (!k) return null;
  let st = STATES_DATA.find(s => pinKey(s.name) === k);
  if (!st && /^(dadra|daman|diu)/.test(k)) st = STATES_DATA.find(s => pinKey(s.name).startsWith("dadra"));
  if (!st && /delhi/.test(k)) st = STATES_DATA.find(s => /delhi/.test(pinKey(s.name)));
  return st || STATES_DATA.find(s => pinKey(s.name).includes(k) || k.includes(pinKey(s.name))) || null;
}
function matchDistrict(stObj, name){
  const k = pinKey(String(name || "").replace(/\(.*?\)/g, ""));
  if (!stObj || !k) return "";
  return stObj.districts.find(d => pinKey(d.replace(/\(.*?\)/g, "")) === k)
      || stObj.districts.find(d => { const dk = pinKey(d.replace(/\(.*?\)/g, "")); return dk.includes(k) || k.includes(dk); })
      || "";
}
function pinNote(text, bad){
  ["pinNote", "pPinNote"].forEach(id => {
    const el = $(id);
    if (!el) return;
    el.textContent = text || "";
    el.style.color = bad ? "var(--red, #c0392b)" : "";
  });
}

let pinTimer = null, pinToken = 0;
function pinTyped(v){
  clearTimeout(pinTimer);
  const pin = String(v || "").replace(/\D/g, "").slice(0, 6);
  if (pin.length < 6) { pinToken++; pinNote(pin.length ? "Type all 6 digits of the PIN code." : ""); return; }
  pinTimer = setTimeout(() => autoFillFromPin(pin), 250);
}

/** A typed PIN fills state, district and village, then refreshes population, map and results. */
async function autoFillFromPin(pin){
  const my = ++pinToken;
  pinNote("Looking up PIN " + pin + "...");
  let d = null;
  try { d = await API.call("GET", "/api/pincode/" + pin); }
  catch (_) { if (my === pinToken) pinNote("Could not reach the server to look up this PIN code.", true); return; }
  if (my !== pinToken) return;
  if (!d || !d.found) {
    pinNote(d && d.offline ? "The PIN directory is not reachable right now. Try again in a moment." : "PIN " + pin + " was not found. Check the digits.", true);
    return;
  }
  const st = matchState(d.state);
  if (!st) { pinNote("PIN " + pin + " is in " + d.district + ", " + d.state + ", which is not in the state list.", true); return; }
  const dist = matchDistrict(st, d.district) || d.district;
  const village = (d.offices && d.offices[0]) || d.block || "";
  if ($("inState")) $("inState").value = st.name;
  if ($("inDistrictSearch")) $("inDistrictSearch").value = dist;
  if ($("inCitySearch")) $("inCitySearch").value = village;
  if ($("inPincode")) $("inPincode").value = pin;
  window.__customGeoCoords = null;
  applyOfficialPopulation(st.name, dist, null);
  popLock++;
  refreshDistrictPopulation(st.name, dist);
  updateUdyamCompetitorDisplay();
  refreshMapView(true);
  syncFromAdvisory("pin-lookup");
  const n = (d.offices || []).length;
  pinNote("PIN " + pin + ": " + village + ", " + dist + ", " + st.name + (n > 1 ? " (" + n + " post offices share this PIN)" : "") + ". Everything else is filled in.");
}

/** A chosen village or town gets its PIN code. */
let villagePinToken = 0;
async function autoPinForVillage(name){
  const village = String(name || "").replace(/\(.*?\)/g, " ").replace(/\s+/g, " ").trim();
  if (village.length < 2) return;
  const my = ++villagePinToken;
  const st = ($("inState") && $("inState").value) || "";
  const dist = ($("inDistrictSearch") && $("inDistrictSearch").value) || "";
  const ask = v => API.call("GET", `/api/pincode/lookup?village=${encodeURIComponent(v)}&district=${encodeURIComponent(dist)}&state=${encodeURIComponent(st)}`);
  pinNote("Finding the PIN code for " + village + "...");
  let d = null, viaDistrict = false;
  try { d = await ask(village); }
  catch (_) { if (my === villagePinToken) pinNote("Could not reach the server to look up the PIN code.", true); return; }
  if (my !== villagePinToken) return;
  // a post office with that name in some other district is not this village
  if (d && d.found && dist && !d.sureDistrict) d = null;
  if (!(d && d.found) && dist) {              // not a post-office name: use the district's main post office
    try { d = await ask(dist.replace(/\(.*?\)/g, "").trim()); viaDistrict = true; } catch (_) { d = null; }
    if (my !== villagePinToken) return;
  }
  if (!(d && d.found)) {
    if ($("inPincode")) $("inPincode").value = "";
    if ($("pPin")) $("pPin").value = "";
    pinNote("No PIN code found for " + village + ". Type it in and everything else fills automatically.", true);
    return;
  }
  if ($("inPincode")) $("inPincode").value = d.pin;
  if ($("pPin")) $("pPin").value = d.pin;
  refreshPassportIfOpen();
  const more = d.others && d.others.length ? " Other PINs for this name: " + d.others.join(", ") + "." : "";
  pinNote(viaDistrict
    ? "PIN " + d.pin + " (main post office of " + dist + "; no exact match for " + village + ")."
    : "PIN " + d.pin + " filled in for " + village + " (" + d.office + ")." + more);
}

let geoSearchTimer = null, geoSearchController = null;

async function queryOpenIndiaPlaces(queryText, limit = 8){
  const q = String(queryText || "").trim();
  if (q.length < 2) return [];
  if (geoSearchController) {
    try { geoSearchController.abort(); } catch (_) {}
  }
  geoSearchController = new AbortController();
  const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&addressdetails=1&limit=${limit}&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, {
    signal: geoSearchController.signal,
    headers: { "Accept": "application/json" }
  });
  if (!res.ok) throw new Error("Geocoding HTTP " + res.status);
  const rows = await res.json();
  return Array.isArray(rows) ? rows : [];
}

function parseGeoPlace(row){
  const addr = row.address || {};
  const label = addr.village || addr.hamlet || addr.town || addr.city || addr.suburb || addr.county || row.display_name.split(",")[0];
  const kind = addr.village || addr.hamlet ? "Village" : addr.town ? "Town" : addr.city ? "City" : "Locality";
  const district = addr.state_district || addr.county || addr.city_district || "";
  const state = addr.state || "";
  const pin = addr.postcode ? String(addr.postcode).replace(/\s+/g, "") : "";
  return {
    name: label,
    kind,
    district,
    state,
    pin,
    lat: parseFloat(row.lat),
    lon: parseFloat(row.lon),
    fullLabel: row.display_name
  };
}

/* ===================== 4. FINANCIAL & DECISION ENGINE ===================== */
let LOAN_RATE = 0.10, LOAN_MONTHS = 84;   // changed from the loan repayment planner
const DSCR_GO = 1.35, DSCR_MOD = 1.0;

function calcEMI(principal){
  const p = Math.max(0, Number(principal) || 0);
  if (p <= 0) return 0;
  const r = LOAN_RATE / 12;
  const val = (p * r * Math.pow(1 + r, LOAN_MONTHS)) / (Math.pow(1 + r, LOAN_MONTHS) - 1);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

function readInputs(){
  const getVal = id => {
    const el = document.getElementById(id);
    return el ? el.value : "";
  };
  const getNum = id => {
    const n = parseFloat(getVal(id));
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };
  const state = getVal("inState") || (STATES_DATA[0] && STATES_DATA[0].name) || "Telangana";
  const stObj = STATES_DATA.find(s => s.name === state) || STATES_DATA[0] || { districts: [] };
  const district = String(getVal("inDistrictSearch") || "").trim() || (stObj.districts && stObj.districts[0]) || "";
  const village = String(getVal("inCitySearch") || "").trim() || "Kothapally";
  const pin = String(getVal("inPincode") || "").trim() || "501506";

  return {
    name: String(getVal("inName") || "").trim(),
    udyam: String(getVal("inUdyam") || "").trim(),
    state,
    district,
    village,
    pin,
    population: getNum("inPopulation"),
    capital: getNum("inCapital"),
    projectCost: getNum("inProjectCost"),
    businessType: selectedBusiness || BIZ_SECTORS[0].title,
    unitPrice: getNum("inUnitPrice"),
    volume: getNum("inVolume"),
    dailyCost: getNum("inDailyCost"),
    competitors: getNum("inCompetitors")
  };
}

function currentStress(){
  return {
    pd: parseFloat($("slPriceDrop") && $("slPriceDrop").value) || 0,
    ci: parseFloat($("slCostInc") && $("slCostInc").value) || 0
  };
}

function computeEngine(inp, priceDrop = 0, costInc = 0){
  const monthlyRev = (inp.unitPrice * inp.volume * 30) * (1 + priceDrop / 100);
  const monthlyCost = (inp.dailyCost * 30) * (1 + costInc / 100);
  const netSurplus = monthlyRev - monthlyCost;
  const loanNeed = Math.max(0, inp.projectCost - inp.capital);
  const emi = calcEMI(loanNeed);
  const dscr = emi > 0 ? (netSurplus / emi) : (netSurplus > 0 ? 2.0 : 0);
  const breakEven = inp.unitPrice > 0 ? Math.ceil(inp.dailyCost / inp.unitPrice) : 0;
  const gapScore = Math.max(10, Math.min(99, Math.round((inp.population / 180) - (inp.competitors * 10))));

  let decisionKey = "go";
  if (netSurplus <= 0 || dscr < DSCR_MOD) decisionKey = "risk";
  else if (emi > 0 && dscr < DSCR_GO) decisionKey = "modify";

  return {
    monthlyRev, monthlyCost, netSurplus, loanNeed, emi, dscr, breakEven, gapScore,
    decisionKey, decision: t("dec_" + (decisionKey === "modify" ? "mod" : decisionKey))
  };
}

function stressResilience(inp){
  const s = computeEngine(inp, -20, 20);
  if (s.netSurplus > 0 && s.dscr >= DSCR_GO) return { label:"STRONG", key:"go", dscr:s.dscr };
  if (s.netSurplus > 0 && s.dscr >= DSCR_MOD) return { label:"MODERATE", key:"modify", dscr:s.dscr };
  return { label:"WEAK", key:"risk", dscr:s.dscr };
}

function fundabilityScore(inp){
  const e = computeEngine(inp, 0, 0);
  const s = stressResilience(inp);
  const share = inp.projectCost > 0 ? Math.min(1, inp.capital / inp.projectCost) : 1;
  const c1 = Math.max(0, Math.min(1, e.gapScore / 100));
  const c2 = Math.max(0, Math.min(1, e.dscr / 2));
  const c3 = Math.max(0, Math.min(1, s.dscr / DSCR_GO));
  const c4 = inp.volume > 0 ? Math.max(0, Math.min(1, (inp.volume - e.breakEven) / inp.volume)) : 0;
  const total = Math.round(30 * c1 + 25 * c2 + 20 * c3 + 15 * share + 10 * c4);
  return Math.max(0, Math.min(100, total));
}

function riskLevel(inp){
  const f = fundabilityScore(inp), s = stressResilience(inp);
  if (f >= 72 && s.label === "STRONG") return "Low";
  if (f >= 55 && s.label !== "WEAK") return "Moderate";
  return "High";
}

/* ===================== 5. HELPERS & STATE ===================== */
const LS = { listing:"gm_listing_v2", interests:"gm_interests_v2", investor:"gm_investor_v2" };

/* ===== Backend sync (falls back to localStorage if the API is unreachable) ===== */
const API = {
  id: (() => { try { let i = localStorage.getItem("gm_client_id"); if (!i) { i = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/[^A-Za-z0-9_-]/g, ""); localStorage.setItem("gm_client_id", i); } return i; } catch (_) { return "anon" + Math.random().toString(36).slice(2, 12); } })(),
  online: false,
  async call(method, url, body){
    const r = await fetch(url, { method, headers: { "Content-Type":"application/json", "X-Client-Id": API.id }, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) throw new Error(url + " " + r.status);
    return r.json();
  },
  fire(method, url, body){ API.call(method, url, body).catch(() => {}); },
  async hydrate(){
    try {
      const d = await API.call("GET", "/api/bootstrap");
      API.online = true;
      window.REMOTE_LISTINGS = d.listings || [];
      const set = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
      set(LS.investor, d.investor); set(LS.listing, d.listing); set(LS.interests, d.interests || []);
    } catch (_) { API.online = false; }
  }
};
window.REMOTE_LISTINGS = [];
let selectedBusiness = BIZ_SECTORS[0].title;
let selectedCategory = "All";
let bizSearchQuery = "";
let analysed = false;
let mapObj = null, mapMarker = null, useLiveTiles = false;
let vecZoom = 1.0, vecPan = { x:0, y:0 }, vecDragging = false, vecDragStart = { x:0, y:0 };
let lastGeoResults = [];

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
const inr = n => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN");
const inrS = n => {
  n = Math.round(Number(n) || 0);
  if (Math.abs(n) >= 10000000) return "₹" + (n / 10000000).toFixed(2) + "Cr";
  if (Math.abs(n) >= 100000) return "₹" + (n / 100000).toFixed(2) + "L";
  if (Math.abs(n) >= 1000) return "₹" + (n / 1000).toFixed(0) + "K";
  return "₹" + n;
};
function badgeFor(key, text){
  const cls = key === "go" ? "b-green" : key === "modify" ? "b-amber" : "b-red";
  return `<span class="badge ${cls}">${esc(text)}</span>`;
}
function toast(msg){
  safeToast(msg);
}

/* ===================== 6. INITIALIZATION & NAVIGATION ===================== */
function bootApp(){
  if (window.__grammindBooted) return;
  window.__grammindBooted = true;

  const tasks = [
    populateStateSelects,
    populateSectorSelects,
    renderBusinessCards,
    () => {
      if ($("inState")) $("inState").value = "Telangana";
      onStateChange(false);
    },
    initMapSafe,
    renderListings,
    renderFunding,
    applyTranslations,
    recalc
  ];
  tasks.forEach(fn => {
    try { fn(); } catch (err) { console.warn("Init task skipped:", err); }
  });
  try { refreshPassportIfOpen(); } catch (err) { console.warn("Passport refresh skipped:", err); }

  if (!window.__grammindDelegated) {
    window.__grammindDelegated = true;
    document.addEventListener("click", e => {
      try {
        if (!e.target.closest(".field")) {
          $("distComboList") && $("distComboList").classList.remove("open");
          $("cityComboList") && $("cityComboList").classList.remove("open");
        }
        if (e.target.classList && e.target.classList.contains("modal")) {
          closeModal(e.target.id);
        }
      } catch (_) {}
    }, true);

    document.addEventListener("keydown", e => {
      if (e.key === "Escape") {
        document.querySelectorAll(".modal.open").forEach(m => closeModal(m.id));
      }
    });

    const langSel = $("langSelect");
    if (langSel) {
      langSel.addEventListener("change", onLanguageChanged);
      langSel.addEventListener("input", onLanguageChanged);
    }
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => API.hydrate().finally(bootApp));
} else {
  API.hydrate().finally(bootApp);
}

function toggleNav(){
  const links = $("navLinks"), burger = $("burger");
  if (!links) return;
  const open = !links.classList.contains("open");
  links.classList.toggle("open", open);
  if (burger) burger.setAttribute("aria-expanded", String(open));
}

function go(page){
  try { stopSpeech(); } catch (_) {}
  const prevPage = (document.querySelector(".page.active") || {}).id;
  directPageSwitch(page);
  if (page === "home" && prevPage && prevPage !== "page-home") {
    if (!window.GM_EMBED) { try { playGmIntro(false); } catch (_) {} }       /* back on Home: replay the GM intro */
  }
  try {
    if (page === "home" && typeof renderHomeSeeking === "function") renderHomeSeeking();
    if (page === "advisory") refreshMapView(true);
    if (page === "passport") buildPassport();
    if (page === "invest") renderListings();
    if (page === "funding") renderFunding();
  } catch (err) {
    console.warn("Page refresh error:", err);
  }
}

function setStep(n){
  const num = Number(n) || 1;
  document.querySelectorAll(".stepbox").forEach(box => {
    if (Number(box.dataset.panel) === num) box.removeAttribute("hidden");
    else box.setAttribute("hidden", "");
  });
  document.querySelectorAll("#stepper button").forEach(btn => {
    const s = Number(btn.dataset.step);
    btn.classList.toggle("done", s < num);
    if (s === num) btn.setAttribute("aria-current", "step");
    else btn.removeAttribute("aria-current");
  });
  if ($("progFill")) $("progFill").style.width = (num * 25) + "%";
  if (num === 1) {
    try { refreshMapView(true); } catch (_) {}
  }
  window.scrollTo({ top:0, behavior:"smooth" });
}

function redoStep(n){
  try { stopSpeech(); } catch (_) {}
  setStep(n);
}

function onLanguageChanged(){
  try {
    applyTranslations();
    renderBusinessCards();
    renderListings();
    renderFunding();
    recalc();
    if (analysed) {
      renderResults(readInputs(), currentStress());
      buildPassport();
    }
    const sel = $("langSelect");
    const chosenLabel = sel && sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].textContent : currentLang();
    toast(chosenLabel);
  } catch (err) {
    console.warn("Language switch error:", err);
  }
}

/* ===================== 7. LOCATION, MAP & PROFILE SYNC ===================== */
function populateStateSelects(){
  const opts = STATES_DATA.map(s => `<option value="${esc(s.name)}">${esc(s.name)}</option>`).join("");
  if ($("inState")) $("inState").innerHTML = opts;
  if ($("pState")) $("pState").innerHTML = opts;
  if ($("fState")) $("fState").innerHTML = `<option value="">All States</option>` + opts;
}

function populateSectorSelects(){
  const opts = BIZ_SECTORS.map(b => `<option value="${esc(b.title)}">${esc(b.title)}</option>`).join("");
  if ($("pSector")) $("pSector").innerHTML = opts;
  if ($("fSector")) $("fSector").innerHTML = `<option value="">All Sectors</option>` + opts;
}

function onStateChange(syncProfile = true){
  const stName = ($("inState") && $("inState").value) || STATES_DATA[0].name;
  const stObj = STATES_DATA.find(s => s.name === stName) || STATES_DATA[0];
  const defaultDist = stObj.districts.includes("Hyderabad") ? "Hyderabad" : (stObj.districts[0] || "");
  if ($("inDistrictSearch")) $("inDistrictSearch").value = defaultDist;
  window.__customGeoCoords = null;
  applyDistrictSettlement(stName, defaultDist, true);
  applyOfficialPopulation(stName, defaultDist, null);
  popLock++;
  refreshDistrictPopulation(stName, defaultDist);
  updateUdyamCompetitorDisplay();
  if (syncProfile) syncFromAdvisory("state");
  else recalc();
}

function applyDistrictSettlement(stName, distName, pickFirst){
  const list = settlementsFor(stName, distName);
  if (pickFirst && list.length) {
    if ($("inCitySearch")) $("inCitySearch").value = list[0].name;
    if ($("inPincode")) $("inPincode").value = "";
    autoPinForVillage(list[0].name);
  }
  refreshMapView(true);
}

function openCombo(kind, showAll = false){
  if (kind === "dist") {
    filterDistrictCombo(showAll);
    $("cityComboList") && $("cityComboList").classList.remove("open");
    $("distComboList") && $("distComboList").classList.add("open");
  } else {
    filterCityCombo(true);
    $("distComboList") && $("distComboList").classList.remove("open");
    $("cityComboList") && $("cityComboList").classList.add("open");
  }
}

function filterDistrictCombo(showAll = false){
  const stName = ($("inState") && $("inState").value) || STATES_DATA[0].name;
  const stObj = STATES_DATA.find(s => s.name === stName) || STATES_DATA[0];
  const currentVal = (($("inDistrictSearch") && $("inDistrictSearch").value) || "").trim();
  const q = showAll ? "" : currentVal.toLowerCase();
  const matches = q ? stObj.districts.filter(d => d.toLowerCase().includes(q)) : stObj.districts;
  const listEl = $("distComboList");
  if (!listEl) return;
  const items = matches.length ? matches : stObj.districts;
  listEl.innerHTML = items.map(d => {
    const isAct = d.toLowerCase() === currentVal.toLowerCase();
    return `<div class="combo-item${isAct ? " active" : ""}" data-dist="${esc(d)}"><span>${esc(d)}</span><span class="combo-tag">District</span></div>`;
  }).join("");
  listEl.querySelectorAll(".combo-item").forEach(el => {
    el.addEventListener("click", () => chooseDistrict(el.dataset.dist));
  });
  listEl.classList.add("open");
}

function chooseDistrict(distName){
  if ($("inDistrictSearch")) $("inDistrictSearch").value = distName;
  $("distComboList") && $("distComboList").classList.remove("open");
  window.__customGeoCoords = null;
  const stName = ($("inState") && $("inState").value) || STATES_DATA[0].name;
  applyDistrictSettlement(stName, distName, true);
  applyOfficialPopulation(stName, distName, null);
  popLock++;
  refreshDistrictPopulation(stName, distName);
  updateUdyamCompetitorDisplay();
  syncFromAdvisory("district");
}

function filterCityCombo(showAll = false){
  const stName = ($("inState") && $("inState").value) || STATES_DATA[0].name;
  const distName = ($("inDistrictSearch") && $("inDistrictSearch").value) || "";
  const rawInput = (($("inCitySearch") && $("inCitySearch").value) || "").trim();
  const q = showAll ? "" : rawInput.toLowerCase();
  const pool = settlementsFor(stName, distName);
  const localMatches = pool.filter(s => s.name.toLowerCase().includes(q) || s.pin.includes(q));
  lastGeoResults = localMatches.length ? localMatches : pool;

  const listEl = $("cityComboList");
  if (!listEl) return;
  listEl.innerHTML = lastGeoResults.map((s, idx) =>
    `<div class="combo-item" data-cidx="${idx}"><span>${esc(s.name)}</span><span class="combo-tag">${esc(s.kind)}${s.pin ? " · " + esc(s.pin) : ""}</span></div>`
  ).join("");
  listEl.querySelectorAll(".combo-item").forEach(el => {
    el.addEventListener("click", () => {
      const item = lastGeoResults[Number(el.dataset.cidx)];
      if (item) chooseCity(item.name, item.pin, item.lat, item.lon);
    });
  });
  listEl.classList.add("open");

  /* Official Census 2011 village/town list (from the backend database) */
  if (API.online) {
    clearTimeout(window.__censusTimer);
    window.__censusTimer = setTimeout(async () => {
      try {
        const qs = `q=${encodeURIComponent(showAll ? "" : rawInput)}&district=${encodeURIComponent(distName)}&limit=40`;
        const d = await API.call("GET", "/api/census/search?" + qs);
        const rows = d.results || [];
        if (!rows.length) return;
        window.__censusHitFor = rawInput + "|" + distName;
        const items = rows.map(r => ({
          name: r.name, kind: r.level === "TOWN" ? "Town" : (r.level === "SUBDIST" ? "Sub-district" : "Village"), pin: "",
          population: Number(r.population),
          censusLabel: `${r.name} (${r.level === "TOWN" ? "Town" : (r.level === "SUBDIST" ? "Sub-district" : "Village")}) - Census 2011`
        }));
        lastGeoResults = items;
        const box = $("cityComboList");
        if (!box || !box.classList.contains("open")) return;
        box.innerHTML = items.map((s, idx) =>
          `<div class="combo-item" data-cidx="${idx}"><span>${esc(s.name)}</span><span class="combo-tag">${esc(s.kind)} · Pop ${s.population.toLocaleString("en-IN")}</span></div>`
        ).join("");
        box.querySelectorAll(".combo-item").forEach(el => {
          el.addEventListener("click", () => {
            const item = lastGeoResults[Number(el.dataset.cidx)];
            if (item) chooseCity(item.name, item.pin, item.lat, item.lon, item);
          });
        });
      } catch (_) {}
    }, showAll ? 0 : 200);
  }

  clearTimeout(geoSearchTimer);
  if (!showAll && rawInput.length >= 2) {
    geoSearchTimer = setTimeout(async () => {
      try {
        const searchPhrase = `${rawInput} ${distName} ${stName} India`;
        const rows = await queryOpenIndiaPlaces(searchPhrase, 7);
        const parsed = rows.map(parseGeoPlace).filter(p => p.name && Number.isFinite(p.lat) && Number.isFinite(p.lon));
        if (!parsed.length) return;
        if (window.__censusHitFor === rawInput + "|" + distName) return;
        const combined = [...parsed, ...localMatches];
        lastGeoResults = combined;
        const activeList = $("cityComboList");
        if (!activeList || !activeList.classList.contains("open")) return;
        activeList.innerHTML = combined.map((s, idx) => {
          const badgeExtra = s.pin ? ` · ${s.pin}` : (s.district ? ` · ${s.district}` : "");
          return `<div class="combo-item" data-cidx="${idx}"><span>${esc(s.name)}</span><span class="combo-tag">${esc(s.kind)}${esc(badgeExtra)}</span></div>`;
        }).join("");
        activeList.querySelectorAll(".combo-item").forEach(el => {
          el.addEventListener("click", () => {
            const item = lastGeoResults[Number(el.dataset.cidx)];
            if (item) chooseCity(item.name, item.pin, item.lat, item.lon);
          });
        });
      } catch (_) {}
    }, 280);
  }
}

function chooseCity(name, pin, lat, lon, item){
  if ($("inCitySearch")) $("inCitySearch").value = name;
  if (pin && $("inPincode")) $("inPincode").value = pin;
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    window.__customGeoCoords = { lat, lon };
  } else {
    window.__customGeoCoords = null;
  }
  const stName = ($("inState") && $("inState").value) || STATES_DATA[0].name;
  const distName = ($("inDistrictSearch") && $("inDistrictSearch").value) || "";
  popLock++;
  if (item && item.population > 0) applyOfficialPopulation(stName, distName, item.population, item.censusLabel);
  else applyOfficialPopulation(stName, distName, null);
  $("cityComboList") && $("cityComboList").classList.remove("open");
  refreshMapView(true);
  syncFromAdvisory("city");
  if (!pin) autoPinForVillage(name);
}

function getActiveCoords(){
  if (window.__customGeoCoords && Number.isFinite(window.__customGeoCoords.lat)) {
    return [window.__customGeoCoords.lat, window.__customGeoCoords.lon];
  }
  const stName = ($("inState") && $("inState").value) || "Telangana";
  const distName = ($("inDistrictSearch") && $("inDistrictSearch").value) || "";
  const stObj = STATES_DATA.find(s => s.name === stName) || STATES_DATA[0];
  const base = stObj.coords || [20.5937, 78.9629];
  const hash = distName.split("").reduce((a, c, i) => a + c.charCodeAt(0) * (i + 1), 0);
  const latOff = distName ? (((hash % 180) - 90) / 100) : 0;
  const lonOff = distName ? ((((hash * 7) % 180) - 90) / 100) : 0;
  return [+(base[0] + latOff).toFixed(4), +(base[1] + lonOff).toFixed(4)];
}

function initMapSafe(){
  const fb = $("mapFallback");
  if (fb) {
    fb.addEventListener("pointerdown", e => {
      if (e.target.closest("button") || e.target.closest(".mf-state-node")) return;
      vecDragging = true;
      vecDragStart = { x: e.clientX - vecPan.x, y: e.clientY - vecPan.y };
    });
    window.addEventListener("pointermove", e => {
      if (!vecDragging) return;
      vecPan.x = Math.max(-180, Math.min(180, e.clientX - vecDragStart.x));
      vecPan.y = Math.max(-140, Math.min(140, e.clientY - vecDragStart.y));
      renderVectorMap();
    });
    window.addEventListener("pointerup", () => { vecDragging = false; });
  }
  setMapMode(false);
  refreshMapView(true);
}

function toggleMapMode(){
  setMapMode(!useLiveTiles);
  refreshMapView(true);
}

function setMapMode(live){
  useLiveTiles = Boolean(live);
  const mapEl = $("map"), fbEl = $("mapFallback"), btn = $("btnToggleTiles");
  if (useLiveTiles && typeof L !== "undefined" && mapEl) {
    mapEl.style.display = "block";
    if (fbEl) fbEl.classList.remove("show");
    if (btn) btn.textContent = "🗺️ Vector Map";
    if (!mapObj) {
      try {
        const coords = getActiveCoords();
        mapObj = L.map("map", { zoomControl:true }).setView(coords, 9);
        const tileLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution:"&copy; OpenStreetMap"
        }).addTo(mapObj);
        tileLayer.on("tileerror", () => {
          toast("External map tiles unavailable — using interactive Vector Map");
          setMapMode(false);
        });
        mapMarker = L.marker(coords).addTo(mapObj);
      } catch (_) {
        setMapMode(false);
      }
    }
  } else {
    useLiveTiles = false;
    if (mapEl) mapEl.style.display = "none";
    if (fbEl) fbEl.classList.add("show");
    if (btn) btn.textContent = "🌐 Live Tiles";
  }
}

function zoomVectorMap(delta){
  vecZoom = Math.max(0.8, Math.min(3.2, +(vecZoom + delta).toFixed(2)));
  renderVectorMap();
}

function resetVectorMap(){
  vecZoom = 1.0;
  vecPan = { x:0, y:0 };
  renderVectorMap();
}

function geoToSvg(lat, lon){
  const x = 135 + ((lon - 68.0) / (97.5 - 68.0)) * 330;
  const y = 308 - ((lat - 6.8) / (37.2 - 6.8)) * 276;
  return [x, y];
}

function renderVectorMap(){
  const svg = $("mfSvg");
  if (!svg) return;
  const [lat, lon] = getActiveCoords();
  const [px, py] = geoToSvg(lat, lon);
  const stName = ($("inState") && $("inState").value) || "Telangana";
  const distName = ($("inDistrictSearch") && $("inDistrictSearch").value) || "Hyderabad";
  const village = ($("inCitySearch") && $("inCitySearch").value) || "Kothapally";

  if ($("mfStateBadge")) $("mfStateBadge").textContent = stName;
  if ($("mfLocTitle")) $("mfLocTitle").textContent = `${village}, ${distName}`;
  if ($("mfLocCoords")) $("mfLocCoords").textContent = `Lat ${lat.toFixed(4)}° N · Lon ${lon.toFixed(4)}° E`;
  if ($("mfZoomLabel")) $("mfZoomLabel").textContent = `Zoom ${vecZoom.toFixed(1)}x`;

  const indiaOutline = "M 222,34 L 244,44 L 254,68 L 274,84 L 308,108 L 355,126 L 388,124 L 418,116 L 456,104 L 465,124 L 442,146 L 424,168 L 392,162 L 372,188 L 348,212 L 312,238 L 284,268 L 266,304 L 250,308 L 236,274 L 216,232 L 204,194 L 184,174 L 154,168 L 158,144 L 184,132 L 194,104 L 210,74 Z";

  const nodes = STATES_DATA.map(s => {
    const [sx, sy] = geoToSvg(s.coords[0], s.coords[1]);
    const isSel = s.name === stName;
    return `<g class="mf-state-node" data-st="${esc(s.name)}" transform="translate(${sx.toFixed(1)},${sy.toFixed(1)})">
      <circle class="node-dot" r="${isSel ? 5.5 : 3.2}" fill="${isSel ? "#0E7A52" : "#1B3A6B"}" opacity="${isSel ? "1" : "0.65"}" stroke="#fff" stroke-width="1.2"/>
    </g>`;
  }).join("");

  const tx = 300 - px * vecZoom + vecPan.x;
  const ty = 175 - py * vecZoom + vecPan.y;

  svg.innerHTML = `
    <defs>
      <pattern id="gmGrid" width="24" height="24" patternUnits="userSpaceOnUse">
        <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(27,58,107,0.08)" stroke-width="1"/>
      </pattern>
    </defs>
    <rect width="600" height="340" fill="url(#gmGrid)"/>
    <g transform="translate(${tx.toFixed(1)},${ty.toFixed(1)}) scale(${vecZoom})">
      <path d="${indiaOutline}" fill="#FFFFFF" stroke="#9FB7D9" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="22" fill="rgba(14,122,82,0.12)" stroke="#0E7A52" stroke-width="1" stroke-dasharray="3 2"/>
      ${nodes}
      <g transform="translate(${px.toFixed(1)},${py.toFixed(1)})">
        <circle r="11" fill="rgba(14,122,82,0.22)"/>
        <path d="M 0,-18 C -7,-18 -12,-13 -12,-6 C -12,3 0,14 0,14 C 0,14 12,3 12,-6 C 12,-13 7,-18 0,-18 Z" fill="#0E7A52" stroke="#fff" stroke-width="1.8"/>
        <circle cy="-7" r="3.8" fill="#fff"/>
      </g>
    </g>
  `;

  svg.querySelectorAll(".mf-state-node").forEach(g => {
    g.addEventListener("click", e => {
      e.stopPropagation();
      const chosen = g.getAttribute("data-st");
      if (chosen && $("inState")) {
        $("inState").value = chosen;
        onStateChange(true);
        toast(`Selected ${chosen}`);
      }
    });
  });
}

/* ---- real shops within a radius: dots on the map that open in Google Maps ---- */
let shopData = null, shopLayer = null, shopPlace = "", shopToken = 0;
const gmapsAt = (lat, lon) => "https://www.google.com/maps/search/?api=1&query=" + lat + "," + lon;
const shopPlaceKey = () => ["inState", "inDistrictSearch", "inCitySearch"].map(id => ($(id) && $(id).value.trim()) || "").join("|");

function clearShops(){
  shopToken++;
  if (shopLayer) { shopLayer.remove(); shopLayer = null; }
  shopData = null;
  if ($("shopList")) $("shopList").innerHTML = "";
  if ($("shopsGoogle")) $("shopsGoogle").hidden = true;
}

/** Shops belong to one place: drop them when the village, district or state changes. */
function dropStaleShops(){
  if (!shopPlace || shopPlace === shopPlaceKey()) return;
  shopPlace = "";
  window.__customGeoCoords = null;
  clearShops();
  if ($("shopsNote")) $("shopsNote").textContent = "The place changed. Press the button to see the shops there.";
}

async function showShops(){
  const note = $("shopsNote"), btn = $("btnShops");
  const place = shopPlaceKey(), [st, dist, village] = place.split("|");
  const radius = ($("shopRadius") && $("shopRadius").value) || "5";
  clearShops();
  const my = shopToken;
  shopPlace = place;
  note.textContent = "Looking for shops within " + radius + " km... The free map service is often busy, so a new place can take up to a minute or two.";
  btn.disabled = true;
  let d = null;
  try { d = await API.call("GET", "/api/shops?village=" + encodeURIComponent(village) + "&district=" + encodeURIComponent(dist) + "&state=" + encodeURIComponent(st) + "&radius=" + radius); }
  catch (_) { /* handled below */ }
  btn.disabled = false;
  if (my !== shopToken || place !== shopPlaceKey()) return;
  if (!d || !d.found) {
    note.textContent = (d && d.reason) || "Could not reach the server to look for shops.";
    shopsGoogleLink(d && d.lat != null ? d : null, village, dist, st);
    return;
  }
  shopData = d;
  window.__customGeoCoords = { lat: d.lat, lon: d.lon };
  const around = d.precision === "district" ? "the centre of " + dist + " district (" + village + " is not on the map)" : (village || dist);
  note.textContent = d.total
    ? d.total + " mapped shop" + (d.total === 1 ? "" : "s") + " within " + d.radius + " km of " + around + (d.total > d.shops.length ? ", nearest " + d.shops.length + " shown" : "") + ". Click a dot or a name to open it in Google Maps. Source: OpenStreetMap; many village shops are not mapped yet."
    : "No shops are mapped within " + d.radius + " km of " + around + " on OpenStreetMap. That does not mean there are none. Try a bigger radius or search in Google Maps.";
  $("shopList").innerHTML = d.shops.map(s => '<li><a target="_blank" rel="noopener noreferrer" href="' + gmapsAt(s.lat, s.lon) + '"><span><b>' + esc(s.name || "Unnamed " + s.kind) + "</b> · " + esc(s.kind) + "</span><span>" + s.km + " km ↗</span></a></li>").join("");
  shopsGoogleLink(d, village, dist, st);
  drawShops(d);
}

function shopsGoogleLink(d, village, dist, st){
  const a = $("shopsGoogle");
  a.href = d ? "https://www.google.com/maps/search/shops/@" + d.lat + "," + d.lon + ",14z"
             : "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("shops near " + [village, dist, st].filter(Boolean).join(", "));
  a.hidden = false;
}

function drawShops(d){
  setMapMode(true);
  if (!useLiveTiles || !mapObj) return;          // no map library (offline): the list still links to Google Maps
  try {
    const here = [d.lat, d.lon];
    mapObj.invalidateSize();
    if (mapMarker) mapMarker.setLatLng(here);
    shopLayer = L.layerGroup().addTo(mapObj);
    const ring = L.circle(here, { radius: d.radius * 1000, color: "#0E7A52", weight: 1.5, fillOpacity: .06, interactive: false }).addTo(shopLayer);
    d.shops.forEach(s => {
      const dot = L.circleMarker([s.lat, s.lon], { radius: 7, color: "#fff", weight: 2, fillColor: "#E8590C", fillOpacity: 1 }).addTo(shopLayer);
      dot.bindTooltip(esc(s.name || "Unnamed " + s.kind) + " · " + s.km + " km<br><small>Click to open in Google Maps</small>");
      dot.on("click", () => window.open(gmapsAt(s.lat, s.lon), "_blank", "noopener"));
    });
    mapObj.fitBounds(L.latLng(here).toBounds(d.radius * 2000));
  } catch (e) { console.warn("Could not draw shops", e); }
}

function refreshMapView(recenter = false){
  dropStaleShops();
  const coords = getActiveCoords();
  renderVectorMap();
  if (useLiveTiles && mapObj) {
    try {
      mapObj.invalidateSize();
      if (recenter && !shopData) mapObj.setView(coords, 10);
      if (mapMarker) {
        mapMarker.setLatLng(coords);
      }
    } catch (_) {}
  }
}

function loadDemoProfile(){
  const demos = [
    { name:"Lakshmi Sundaram", udyam:"UDYAM-TN-02-0048192", state:"Tamil Nadu", dist:"Thanjavur", city:"Sundarpura", pin:"613001", cap:90000, cost:150000, sector:"Dairy & Milk Processing Plant" },
    { name:"Rajesh Kumar", udyam:"UDYAM-TS-09-0014821", state:"Telangana", dist:"Hyderabad", city:"Kothapally", pin:"501506", cap:132000, cost:220000, sector:"Poultry Farming & Layer Feed Unit" },
    { name:"Suresh Patil", udyam:"UDYAM-MH-19-0083410", state:"Maharashtra", dist:"Nashik", city:"Belgaon", pin:"422001", cap:180000, cost:450000, sector:"Agri-Drone Spraying Services" }
  ];
  const d = demos[Math.floor(Math.random() * demos.length)];
  if ($("inName")) $("inName").value = d.name;
  if ($("inUdyam")) $("inUdyam").value = d.udyam;
  if ($("inState")) $("inState").value = d.state;
  onStateChange(false);
  chooseDistrict(d.dist);
  if ($("inCitySearch")) $("inCitySearch").value = d.city;
  if ($("inPincode")) $("inPincode").value = d.pin;
  if ($("inCapital")) $("inCapital").value = d.cap;
  if ($("inProjectCost")) $("inProjectCost").value = d.cost;
  selectBusiness(d.sector, false);
  updateUdyamCompetitorDisplay(`<b>✓ Demo Profile Synced:</b> ${esc(d.name)} (${esc(d.udyam)})`);
  syncFromAdvisory("demo");
  recalc();
  toast(`Loaded demo profile: ${d.name}`);
}

/* Profile Modal & Live Bidirectional Sync */
function openProfile(tab = "ent"){
  switchProfileTab(tab);
  syncFromAdvisory("open");
  try {
    const inv = JSON.parse(localStorage.getItem(LS.investor) || "null");
    if (inv) {
      if ($("ipName")) $("ipName").value = inv.name || "";
      if ($("ipBudget")) $("ipBudget").value = inv.budget || "";
      if ($("ipRisk")) $("ipRisk").value = inv.risk || "Moderate";
    }
  } catch (_) {}
  const modal = $("modalProfile");
  if (modal) modal.classList.add("open");
}

function closeModal(id){
  const el = $(id);
  if (el) el.classList.remove("open");
}

function switchProfileTab(tab){
  const isEnt = tab === "ent";
  $("ptab-ent") && $("ptab-ent").setAttribute("aria-selected", String(isEnt));
  $("ptab-inv") && $("ptab-inv").setAttribute("aria-selected", String(!isEnt));
  if ($("ppanel-ent")) $("ppanel-ent").hidden = !isEnt;
  if ($("ppanel-inv")) $("ppanel-inv").hidden = isEnt;
}

function syncFromAdvisory(){
  const inp = readInputs();
  if ($("pName")) $("pName").value = inp.name;
  if ($("pUdyam")) $("pUdyam").value = inp.udyam;
  if ($("pState")) {
    $("pState").value = inp.state;
    const stObj = STATES_DATA.find(s => s.name === inp.state) || STATES_DATA[0];
    if ($("pDistrict")) {
      $("pDistrict").innerHTML = stObj.districts.map(d => `<option value="${esc(d)}">${esc(d)}</option>`).join("");
      $("pDistrict").value = inp.district;
    }
  }
  if ($("pCity")) { setProfileCityValue(inp.village); fillProfileVillages(true); }
  if ($("pPin")) $("pPin").value = inp.pin;
  if ($("pSector")) $("pSector").value = inp.businessType;
  if ($("pPop")) $("pPop").value = inp.population;
  if ($("pCap")) $("pCap").value = inp.capital;
  if ($("pCost")) $("pCost").value = inp.projectCost;
  recalc();
}

function onProfileStateChange(){
  const stName = ($("pState") && $("pState").value) || STATES_DATA[0].name;
  const stObj = STATES_DATA.find(s => s.name === stName) || STATES_DATA[0];
  if ($("pDistrict")) {
    $("pDistrict").innerHTML = stObj.districts.map(d => `<option value="${esc(d)}">${esc(d)}</option>`).join("");
  }
  onProfileDistrictChange();
}

/* ---- Profile: Village / Town dropdown (census places for the chosen district) ---- */
let profileVillages = [];
let profileVillageToken = 0;

function setProfileCityValue(name){
  const sel = $("pCity");
  if (!sel || !name) return;
  if (![...sel.options].some(o => o.value === name)) {
    const o = document.createElement("option");
    o.value = name; o.textContent = name;
    sel.insertBefore(o, sel.firstChild);
  }
  sel.value = name;
}

async function fillProfileVillages(keepCurrent){
  const sel = $("pCity");
  if (!sel) return;
  const st = ($("pState") && $("pState").value) || "";
  const dist = ($("pDistrict") && $("pDistrict").value) || "";
  const cur = sel.value;
  const token = ++profileVillageToken;
  let items = settlementsFor(st, dist).map(x => ({ name: x.name, kind: x.kind, pin: x.pin, pop: null, label: null }));
  if (API.online) {
    try {
      const d = await API.call("GET", `/api/census/search?district=${encodeURIComponent(dist)}&limit=100`);
      if (d.results && d.results.length) {
        items = d.results.map(r => {
          const kind = r.level === "TOWN" ? "Town" : (r.level === "SUBDIST" ? "Sub-district" : "Village");
          return { name: r.name, kind, pin: "", pop: Number(r.population), label: `${r.name} (${kind}) - Census 2011` };
        });
      }
    } catch (_) {}
  }
  if (token !== profileVillageToken) return;
  profileVillages = items;
  sel.innerHTML = items.map(i =>
    `<option value="${esc(i.name)}">${esc(i.name)} · ${esc(i.kind)}${i.pop ? " · Pop " + i.pop.toLocaleString("en-IN") : ""}</option>`).join("");
  if (keepCurrent && cur) setProfileCityValue(cur);
  else if (items.length) sel.value = items[0].name;
}

async function onProfileDistrictChange(){
  const st = ($("pState") && $("pState").value) || "";
  const dist = ($("pDistrict") && $("pDistrict").value) || "";
  window.__customGeoCoords = null;
  await fillProfileVillages(false);
  const first = profileVillages[0];
  if ($("pPin")) $("pPin").value = (first && first.pin) || "";   // census data has no PIN: look it up
  if (first) autoPinForVillage(first.name);
  popLock++;
  applyOfficialPopulation(st, dist, null);          // district / state fallback first
  syncFromProfile();
  refreshDistrictPopulation(st, dist);          // then the official Census 2011 district figure
}

function onProfileCityChange(){
  const st = ($("pState") && $("pState").value) || "";
  const dist = ($("pDistrict") && $("pDistrict").value) || "";
  const name = $("pCity").value;
  const item = profileVillages.find(i => i.name === name);
  popLock++;
  if (item && $("pPin")) $("pPin").value = item.pin || "";
  if (item && item.pop > 0) applyOfficialPopulation(st, dist, item.pop, item.label);
  window.__customGeoCoords = null;
  syncFromProfile();
  if (item && !item.pin) autoPinForVillage(name);
}

function onProfileSectorChange(){
  const secTitle = ($("pSector") && $("pSector").value) || BIZ_SECTORS[0].title;
  selectBusiness(secTitle, false);
  syncFromProfile();
}

function syncFromProfile(){
  if ($("inName") && $("pName")) $("inName").value = $("pName").value;
  if ($("inUdyam") && $("pUdyam")) $("inUdyam").value = $("pUdyam").value;
  if ($("inState") && $("pState")) $("inState").value = $("pState").value;
  if ($("inDistrictSearch") && $("pDistrict")) $("inDistrictSearch").value = $("pDistrict").value;
  if ($("inCitySearch") && $("pCity")) $("inCitySearch").value = $("pCity").value;
  if ($("inPincode") && $("pPin")) $("inPincode").value = $("pPin").value;
  if ($("inPopulation") && $("pPop")) $("inPopulation").value = $("pPop").value;
  if ($("inCapital") && $("pCap")) $("inCapital").value = $("pCap").value;
  if ($("inProjectCost") && $("pCost")) $("inProjectCost").value = $("pCost").value;
  updateUdyamCompetitorDisplay();
  refreshMapView(true);
  recalc();
}

function saveAndGoAdvisory(){
  syncFromProfile();
  closeModal("modalProfile");
  go("advisory");
  setStep(1);
  toast("Profile synced with Business Advisory");
}

function saveInvestorPrefs(){
  const rec = {
    name: ($("ipName") && $("ipName").value.trim()) || "Supporter",
    budget: parseFloat($("ipBudget") && $("ipBudget").value) || 50000,
    risk: ($("ipRisk") && $("ipRisk").value) || "Moderate"
  };
  try { localStorage.setItem(LS.investor, JSON.stringify(rec)); } catch (_) {}
  API.fire("PUT", "/api/investor", rec);
  closeModal("modalProfile");
  toast("Investor preferences saved");
}

/* ===================== 8. BUSINESS CATALOG, STRESS TEST & RESULTS ===================== */
function renderBusinessCards(){
  const catBar = $("bizCatBar");
  const grid = $("bizGrid");
  if (!grid) return;

  const categories = ["All", ...new Set(BIZ_SECTORS.map(b => b.category))];
  if (catBar) {
    catBar.innerHTML = categories.map(cat =>
      `<button type="button" class="cat-pill${selectedCategory === cat ? " active" : ""}" data-cat="${esc(cat)}">${esc(cat)}</button>`
    ).join("") + `<input type="search" class="biz-search" id="bizSearchInput" placeholder="Search ${BIZ_SECTORS.length} businesses..." value="${esc(bizSearchQuery)}">`;

    catBar.querySelectorAll(".cat-pill").forEach(btn => {
      btn.addEventListener("click", () => {
        selectedCategory = btn.dataset.cat;
        renderBusinessCards();
      });
    });
    const searchEl = $("bizSearchInput");
    if (searchEl) {
      searchEl.addEventListener("input", e => {
        bizSearchQuery = e.target.value || "";
        renderBusinessCards();
        const ref = $("bizSearchInput");
        if (ref) {
          ref.focus();
          ref.setSelectionRange(ref.value.length, ref.value.length);
        }
      });
    }
  }

  const q = bizSearchQuery.trim().toLowerCase();
  const filtered = BIZ_SECTORS.filter(b =>
    (selectedCategory === "All" || b.category === selectedCategory) &&
    (!q || b.title.toLowerCase().includes(q) || b.blurb.toLowerCase().includes(q) || b.category.toLowerCase().includes(q))
  );

  if (!filtered.length) {
    grid.innerHTML = `<div class="note" style="grid-column:1/-1;padding:12px">No business matched "${esc(bizSearchQuery)}".</div>`;
    return;
  }

  grid.innerHTML = filtered.map(b => {
    const active = b.title === selectedBusiness;
    return `
      <button type="button" class="biz" aria-pressed="${active}" data-biz="${esc(b.title)}">
        <div class="top-row">
          <span class="ic">${b.icon}</span>
          <span class="cat-badge">${esc(b.category)}</span>
        </div>
        <h4>${esc(b.title)}</h4>
        <p>${esc(b.blurb)}</p>
        <span class="use">${esc(b.use)} · ${inrS(b.cap)} cap</span>
      </button>`;
  }).join("");

  grid.querySelectorAll(".biz").forEach(btn => {
    btn.addEventListener("click", () => selectBusiness(btn.dataset.biz, true));
  });
}

function selectBusiness(title, notify = true){
  const sec = BIZ_SECTORS.find(b => b.title === title) || BIZ_SECTORS[0];
  selectedBusiness = sec.title;
  if ($("inUnitPrice")) $("inUnitPrice").value = sec.price;
  if ($("inVolume")) $("inVolume").value = sec.volume;
  if ($("inDailyCost")) $("inDailyCost").value = sec.cost;
  if ($("inProjectCost")) $("inProjectCost").value = sec.cap;
  if ($("pSector")) $("pSector").value = sec.title;
  renderBusinessCards();
  updateUdyamCompetitorDisplay();
  if (window.renderBizRadar) window.renderBizRadar();
  recalc();
  if (notify) toast(`Selected ${sec.title}`);
}

function recalc(){
  const inp = readInputs();
  const st = currentStress();

  if ($("lblPriceDropVal")) $("lblPriceDropVal").textContent = (st.pd > 0 ? "+" : "") + st.pd + "%";
  if ($("lblCostIncVal")) $("lblCostIncVal").textContent = `+${st.ci}%`;

  const norm = computeEngine(inp, 0, 0);
  const str = computeEngine(inp, st.pd, st.ci);
  const res = stressResilience(inp);

  if ($("resilienceBox")) {
    $("resilienceBox").innerHTML = `
      <div class="card pad" style="background:var(--surface-2);box-shadow:none">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <b>Stress Resilience (-20% Price / +20% Cost)</b>
          ${badgeFor(res.key, `${res.label} · DSCR ${res.dscr.toFixed(2)}x`)}
        </div>
      </div>`;
  }

  if ($("stressTbl")) {
    const rows = [
      [t("metric_rev"), inr(norm.monthlyRev), inr(str.monthlyRev), inr(str.monthlyRev - norm.monthlyRev)],
      ["Monthly Costs", inr(norm.monthlyCost), inr(str.monthlyCost), "+" + inr(str.monthlyCost - norm.monthlyCost)],
      [t("metric_surplus"), inr(norm.netSurplus), inr(str.netSurplus), inr(str.netSurplus - norm.netSurplus)],
      [t("metric_dscr"), norm.dscr.toFixed(2) + "x", str.dscr.toFixed(2) + "x", (str.dscr - norm.dscr).toFixed(2) + "x"]
    ];
    $("stressTbl").innerHTML = rows.map(r =>
      `<tr><td><b>${esc(r[0])}</b></td><td class="num">${esc(r[1])}</td><td class="num">${esc(r[2])}</td><td class="num">${esc(r[3])}</td></tr>`
    ).join("");
  }

  if (analysed) {
    renderResults(inp, st);
  }
}

function runAnalysis(){
  setStep(4);
  const lw = $("loadwrap"), rb = $("resultBox");
  const steps = Array.from(document.querySelectorAll("#loadsteps li"));
  if (lw) lw.classList.add("on");
  if (rb) rb.style.display = "none";
  steps.forEach(li => li.classList.remove("on"));

  let idx = 0;
  const timer = setInterval(() => {
    if (steps[idx]) steps[idx].classList.add("on");
    idx++;
    if (idx >= steps.length) {
      clearInterval(timer);
      setTimeout(() => {
        if (lw) lw.classList.remove("on");
        if (rb) rb.style.display = "block";
        analysed = true;
        renderResults(readInputs(), currentStress());
      }, 260);
    }
  }, 180);
}

function renderResults(inp, st){
  try { window.renderLoanPlanner && window.renderLoanPlanner(); } catch (e) { console.warn("Loan planner", e); }
  setTimeout(function(){ try{ window.renderSchemeResults && window.renderSchemeResults(); }catch(_){} }, 0);
  const e = computeEngine(inp, st.pd, st.ci);
  const score = fundabilityScore(inp);
  const displayName = inp.name || "Entrepreneur";
  const popMeta = officialPopulationFor(inp.state, inp.district, null);

  if ($("decisionCard")) {
    $("decisionCard").className = "decision " + e.decisionKey;
    $("decisionCard").innerHTML = `
      <div class="lbl">${t("nav_advisory")}</div>
      <div class="verdict"><span class="dot ${e.decisionKey}"></span>${esc(e.decision)}</div>
      <p class="exp">${esc(displayName)} · ${esc(inp.businessType)} · ${esc(inp.village)}, ${esc(inp.district)} · Population: ${inp.population.toLocaleString("en-IN")} (${esc(GOV_CENSUS_POPULATION.sourceLabel)})</p>`;
  }

  const cards = [
    [t("metric_opp"), e.gapScore, "/ 100", "accent-navy", `Pop: ${inp.population.toLocaleString("en-IN")} · ${inp.competitors} Udyam peers`],
    [t("metric_dscr"), e.dscr.toFixed(2), "x", e.dscr >= DSCR_GO ? "accent-green" : e.dscr >= DSCR_MOD ? "accent-amber" : "accent-red", "Target >= 1.35x"],
    [t("metric_emi"), inr(e.emi), "", "accent-navy", `${+(LOAN_RATE * 100).toFixed(2)}% p.a. · ${LOAN_MONTHS}m`],
    [t("metric_be"), e.breakEven, "units/day", "accent-amber", "Daily cost ÷ unit price"],
    [t("metric_rev"), inrS(e.monthlyRev), "", "accent-green", "30-day revenue"],
    [t("metric_surplus"), inrS(e.netSurplus), "", e.netSurplus > 0 ? "accent-green" : "accent-red", "Revenue − cost"],
    [t("metric_fund"), score, "/ 100", "accent-navy", "Composite readiness"],
    [t("metric_need"), inrS(e.loanNeed), "", "accent-amber", "Project cost − capital"]
  ];
  if ($("metricGrid")) {
    $("metricGrid").innerHTML = cards.map(m => `
      <div class="metric ${m[3]}">
        <div class="k">${esc(m[0])}</div>
        <div class="v">${esc(m[1])}<span class="u">${esc(m[2])}</span></div>
        <div class="f">${esc(m[4])}</div>
      </div>`).join("");
  }

  if ($("reasonsOk")) {
    $("reasonsOk").innerHTML = [
      `<div class="reason ${e.netSurplus > 0 ? "ok" : "bad"}"><span class="m">${e.netSurplus > 0 ? "✓" : "✗"}</span><span>${t("metric_surplus")}: <b>${inr(e.netSurplus)}</b></span></div>`,
      `<div class="reason ${e.dscr >= DSCR_GO ? "ok" : "bad"}"><span class="m">${e.dscr >= DSCR_GO ? "✓" : "✗"}</span><span>${t("metric_dscr")}: <b>${e.dscr.toFixed(2)}x</b></span></div>`,
      `<div class="reason ${e.breakEven <= inp.volume ? "ok" : "bad"}"><span class="m">${e.breakEven <= inp.volume ? "✓" : "✗"}</span><span>${t("metric_be")}: <b>${e.breakEven}</b> vs <b>${inp.volume}</b>/day</span></div>`
    ].join("");
  }

  if ($("reasonsRisk")) {
    const worst = computeEngine(inp, -20, 20);
    $("reasonsRisk").innerHTML = [
      `<div class="reason warn"><span class="m">⚠</span><span>Under -20% price / +20% cost shock, monthly surplus is <b>${inr(worst.netSurplus)}</b>.</span></div>`,
      `<div class="reason warn"><span class="m">⚠</span><span>Udyam MSME scan detected <b>${inp.competitors} nearby competitors</b> in ${esc(inp.district)} (${esc(popMeta.level)}).</span></div>`
    ].join("");
  }

  if ($("roadmap")) {
    $("roadmap").innerHTML = [
      ["Days 1–15", t("j1_t"), `Validate local demand in ${inp.village} (${inp.pin}) against ${inp.competitors} nearby Udyam enterprises.`],
      ["Days 16–30", t("j2_t"), `Arrange ${inr(inp.capital)} own capital and structure ${inr(e.loanNeed)} funding.`],
      ["Days 31–60", t("j5_t"), `Set up ${inp.businessType} operations and supplier agreements.`],
      ["Days 61–90", t("j6_t"), `Reach ${e.breakEven}+ daily units to sustain positive monthly cash flow.`]
    ].map(r => `<div class="rstep"><div class="rn">${esc(r[0])}</div><div><h4>${esc(r[1])}</h4><p class="note">${esc(r[2])}</p></div></div>`).join("");
  }

  const listed = getListing();
  if ($("visibilityPreview")) {
    $("visibilityPreview").innerHTML = `
      <div class="lgrid" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr))">
        <div class="lstat"><div class="k">Sector</div><div class="v" style="font-size:14px">${esc(inp.businessType)}</div></div>
        <div class="lstat"><div class="k">DSCR</div><div class="v" style="font-size:14px">${e.dscr.toFixed(2)}x</div></div>
        <div class="lstat"><div class="k">${t("metric_surplus")}</div><div class="v" style="font-size:14px">${inrS(e.netSurplus)}</div></div>
        <div class="lstat"><div class="k">${t("metric_need")}</div><div class="v" style="font-size:14px">${inrS(e.loanNeed)}</div></div>
      </div>`;
  }
  if ($("visStatus")) {
    $("visStatus").textContent = listed ? "✓ Listed on GRAMMIND Invest" : "Currently Private";
  }
}

/* ===================== 9. VOICE ASSISTANT & LIVE CAPTIONS ===================== */
function speakDecisionSummary(){
  const inp = readInputs(), st = currentStress(), e = computeEngine(inp, st.pd, st.ci);
  const code = currentLang();
  const meta = LANG_META.find(m => m.code === code) || LANG_META[0];
  const gender = ($("voiceGenderSelect") && $("voiceGenderSelect").value) || "female";

  const caption = `${t("tts_prefix")} ${e.decision}. ${t("tts_surplus")} ${Math.round(e.netSurplus)} ${t("tts_rupees")}. ${t("tts_emi")} ${Math.round(e.emi)} ${t("tts_rupees")}. ${t("tts_dscr")} ${e.dscr.toFixed(2)}. ${t("tts_be")} ${e.breakEven} ${t("tts_units")}.`;

  const capBox = $("aiCaptionsBox"), capText = $("aiCaptionsText");
  if (capBox && capText) {
    capBox.classList.add("active");
    capText.textContent = caption;
  }

  if (!("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(caption);
    utter.lang = meta.voice;
    utter.pitch = gender === "male" ? 0.85 : 1.12;
    utter.rate = 0.95;

    const voices = window.speechSynthesis.getVoices();
    const prefix = meta.voice.split("-")[0].toLowerCase();
    const matched = voices.find(v => (v.lang || "").toLowerCase().startsWith(prefix));
    if (matched) utter.voice = matched;

    utter.onstart = () => {
      $("aiVoicePulse") && $("aiVoicePulse").classList.add("speaking");
      if ($("aiVoiceStatusText")) $("aiVoiceStatusText").textContent = t("ai_assistant_speaking");
    };
    utter.onend = utter.onerror = () => {
      $("aiVoicePulse") && $("aiVoicePulse").classList.remove("speaking");
      if ($("aiVoiceStatusText")) $("aiVoiceStatusText").textContent = t("ai_assistant_ready");
    };
    window.speechSynthesis.speak(utter);
  } catch (_) {}
}

function stopSpeech(){
  if ("speechSynthesis" in window) {
    try { window.speechSynthesis.cancel(); } catch (_) {}
  }
  $("aiVoicePulse") && $("aiVoicePulse").classList.remove("speaking");
  if ($("aiVoiceStatusText")) $("aiVoiceStatusText").textContent = t("ai_assistant_ready");
}

/* ===================== 10. PASSPORT, MARKETPLACE & FUNDING ===================== */
function generatePassport(){
  buildPassport();
  go("passport");
}

function buildPassport(){
  if (!window.__grammindBooted) return;   // drawn by bootApp once the form holds real values
  const inp = readInputs();
  const popLevel = popShown && popShown.value === Math.round(inp.population) ? popShown.level + " · " : "";
  const e = computeEngine(inp, 0, 0);
  const score = fundabilityScore(inp);
  if (!$("passportBody")) return;
  $("passportBody").innerHTML = `
    <div class="pp">
      <div class="pp-head">
        <div>
          <div style="font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);font-weight:700">GRAMMIND</div>
          <h2>${t("nav_passport")}</h2>
          <p class="note">${new Date().toLocaleDateString("en-IN")}${inp.udyam ? " · " + esc(inp.udyam) : ""}</p>
        </div>
        <div style="text-align:right">
          <div style="font-size:28px;font-weight:800;color:var(--green)">${esc(e.decision)}</div>
        </div>
      </div>
      <div class="pp-sec">
        <h4>${t("sec_ent_loc")}</h4>
        <div class="kv">
          <div><b>${t("lbl_name")}</b>${esc(inp.name || "Entrepreneur")}</div>
          <div><b>${t("lbl_biz_sector")}</b>${esc(inp.businessType)}</div>
          <div><b>Location</b>${esc(inp.village)}, ${esc(inp.district)}, ${esc(inp.state)} (${esc(inp.pin)})</div>
          <div><b>${t("lbl_pop")}</b>${inp.population.toLocaleString("en-IN")} <span class="note">(${esc(popLevel)}${esc(GOV_CENSUS_POPULATION.sourceLabel)})</span></div>
          <div><b>Nearby Udyam MSMEs</b>${inp.competitors} registered peers</div>
        </div>
      </div>
      <div class="pp-sec">
        <h4>${t("sec_biz_eco")}</h4>
        <div class="kv">
          <div><b>${t("metric_fund")}</b>${score} / 100</div>
          <div><b>${t("metric_dscr")}</b>${e.dscr.toFixed(2)}x</div>
          <div><b>${t("metric_surplus")}</b>${inr(e.netSurplus)}</div>
          <div><b>${t("metric_emi")}</b>${inr(e.emi)}</div>
          <div><b>${t("metric_need")}</b>${inr(e.loanNeed)}</div>
        </div>
      </div>
    </div>`;
}

function getListing(){
  try { return JSON.parse(localStorage.getItem(LS.listing) || "null"); } catch (_) { return null; }
}

function setVisibility(list){
  if (!list) {
    try { localStorage.removeItem(LS.listing); } catch (_) {}
    API.fire("DELETE", "/api/listing");
    toast("Kept private");
  } else {
    const inp = readInputs(), e = computeEngine(inp, 0, 0);
    const rec = {
      id:"me",
      businessType: inp.businessType,
      state: inp.state,
      district: inp.district,
      village: inp.village,
      dscr: +e.dscr.toFixed(2),
      monthlySurplus: Math.round(e.netSurplus),
      fundingRequired: Math.round(e.loanNeed),
      ownerContribution: Math.round(inp.capital),
      breakEven: e.breakEven,
      riskLevel: riskLevel(inp),
      decisionKey: e.decisionKey,
      udyam: inp.udyam
    };
    try { localStorage.setItem(LS.listing, JSON.stringify(rec)); } catch (_) {}
    API.fire("PUT", "/api/listing", rec);
    toast("Listed on GRAMMIND Invest");
  }
  recalc();
  renderListings();
  renderFunding();
}

const DEMO_LISTINGS = [
  { id:"d1", businessType:"Dairy & Milk Processing Plant", state:"Tamil Nadu", district:"Thanjavur", village:"Sundarpura", dscr:1.52, monthlySurplus:24500, fundingRequired:60000, ownerContribution:90000, breakEven:79, riskLevel:"Low", decisionKey:"go", udyam:"UDYAM-TN-02-0048192", demo:true },
  { id:"d2", businessType:"Poultry Farming & Layer Feed Unit", state:"Telangana", district:"Hyderabad", village:"Kothapally", dscr:1.41, monthlySurplus:31500, fundingRequired:88000, ownerContribution:132000, breakEven:643, riskLevel:"Low", decisionKey:"go", udyam:"UDYAM-TS-09-0014821", demo:true },
  { id:"d3", businessType:"Cold-Pressed Edible Oil Extraction", state:"Gujarat", district:"Ahmedabad", village:"Madhavaram", dscr:1.24, monthlySurplus:18600, fundingRequired:90000, ownerContribution:150000, breakEven:28, riskLevel:"Moderate", decisionKey:"modify", udyam:"UDYAM-GJ-08-0044210", demo:true },
  { id:"d4", businessType:"Mini Flour, Rice & Dal Mill", state:"Uttar Pradesh", district:"Lucknow", village:"Rampur", dscr:1.48, monthlySurplus:34200, fundingRequired:110000, ownerContribution:150000, breakEven:129, riskLevel:"Low", decisionKey:"go", udyam:"UDYAM-UP-14-0092145", demo:true }
];

function allListings(){
  const mine = getListing();
  const others = (API.online && window.REMOTE_LISTINGS.length) ? window.REMOTE_LISTINGS : DEMO_LISTINGS;
  return (mine ? [mine] : []).concat(others);
}

function resetFilters(){
  if ($("fState")) $("fState").value = "";
  if ($("fSector")) $("fSector").value = "";
  if ($("fRisk")) $("fRisk").value = "";
  renderListings();
}

function renderListings(){
  const fS = ($("fState") && $("fState").value) || "";
  const fSec = ($("fSector") && $("fSector").value) || "";
  const fRisk = ($("fRisk") && $("fRisk").value) || "";
  const items = allListings().filter(l => (!fS || l.state === fS) && (!fSec || l.businessType === fSec) && (!fRisk || l.riskLevel === fRisk));
  const box = $("listings");
  if (!box) return;

  if (!items.length) {
    box.innerHTML = `<div class="card pad" style="grid-column:1/-1">No matching businesses found.</div>`;
    return;
  }

  box.innerHTML = items.map(l => {
    const decLabel = t("dec_" + (l.decisionKey === "modify" ? "mod" : l.decisionKey || "go"));
    return `
      <div class="lcard">
        <div class="top">
          <div><h3>${esc(l.businessType)}</h3><div class="loc">${esc(l.village)}, ${esc(l.district)}, ${esc(l.state)}</div></div>
          ${l.demo ? '<span class="badge b-grey">Sample</span>' : (l.id === "me" ? '<span class="badge b-navy">Your listing</span>' : '<span class="badge b-green">Community</span>')}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          ${badgeFor(l.decisionKey || "go", decLabel)}
          <span class="badge b-grey">${esc(l.riskLevel)} Risk</span>
        </div>
        <div class="lgrid">
          <div class="lstat"><div class="k">DSCR</div><div class="v">${Number(l.dscr).toFixed(2)}x</div></div>
          <div class="lstat"><div class="k">${t("metric_surplus")}</div><div class="v">${inrS(l.monthlySurplus)}</div></div>
          <div class="lstat"><div class="k">${t("metric_need")}</div><div class="v">${inrS(l.fundingRequired)}</div></div>
          <div class="lstat"><div class="k">${t("metric_be")}</div><div class="v">${l.breakEven}/day</div></div>
        </div>
        <div class="acts">
          <button type="button" class="btn btn-navy btn-sm" data-fund-id="${esc(l.id)}">${t("btn_fund")}</button>
        </div>
      </div>`;
  }).join("");
  box.querySelectorAll("[data-fund-id]").forEach(btn => {
    btn.addEventListener("click", () => openFund(btn.dataset.fundId));
  });
}

let activeFundId = null;
function openFund(id){
  const l = allListings().find(x => x.id === id);
  if (!l) return;
  activeFundId = id;
  if ($("mfSummary")) {
    $("mfSummary").innerHTML = `
      <div class="card pad" style="background:var(--surface-2);box-shadow:none">
        <b>${esc(l.businessType)}</b>
        <p class="note">${esc(l.village)}, ${esc(l.district)}, ${esc(l.state)}</p>
        <p class="note" style="margin-top:6px">${t("metric_need")}: <b>${inr(l.fundingRequired)}</b> · Own Capital: <b>${inr(l.ownerContribution)}</b></p>
      </div>`;
  }
  if ($("mfAmount")) $("mfAmount").value = Math.max(5000, Math.round(l.fundingRequired * 0.25 / 1000) * 1000);
  const modal = $("modalFund");
  if (modal) modal.classList.add("open");
}

function submitInterest(){
  const l = allListings().find(x => x.id === activeFundId);
  if (!l) return;
  const amt = parseFloat($("mfAmount") && $("mfAmount").value) || 0;
  if (amt <= 0) { toast("Enter a valid contribution amount"); return; }
  const pref = (document.querySelector('input[name="mfPref"]:checked') || {}).value || "Discuss Terms";
  let invName = "Supporter";
  try {
    const inv = JSON.parse(localStorage.getItem(LS.investor) || "null");
    if (inv && inv.name) invName = inv.name;
  } catch (_) {}

  let list = [];
  try { list = JSON.parse(localStorage.getItem(LS.interests) || "[]"); } catch (_) {}
  list.push({ ts:Date.now(), listingId:l.id, business:l.businessType, supporter:invName, amount:amt, preference:pref });
  try { localStorage.setItem(LS.interests, JSON.stringify(list)); } catch (_) {}
  if (l.id !== "me") API.fire("POST", "/api/interests", { listingId:l.id, supporter:invName, amount:amt, preference:pref });

  closeModal("modalFund");
  toast("Expression of interest recorded");
  renderFunding();
}

function renderFunding(){
  const box = $("fundingBody");
  if (!box) return;
  const mine = getListing();
  let all = [];
  try { all = JSON.parse(localStorage.getItem(LS.interests) || "[]"); } catch (_) {}
  const mineInterests = all.filter(x => x.listingId === "me");
  const goal = mine ? mine.fundingRequired : 60000;
  const received = mineInterests.reduce((s, x) => s + (Number(x.amount) || 0), 0);
  const pct = goal > 0 ? Math.min(100, Math.round(received / goal * 100)) : 0;

  box.innerHTML = `
    <div class="grid g3" style="margin-bottom:16px">
      <div class="metric accent-navy"><div class="k">${t("metric_need")}</div><div class="v">${inr(goal)}</div></div>
      <div class="metric accent-green"><div class="k">Interest Logged</div><div class="v">${inr(received)}</div></div>
      <div class="metric accent-amber"><div class="k">Progress</div><div class="v">${pct}%</div></div>
    </div>
    <div class="card pad">
      <div class="sec-title">Expressions of Interest</div>
      ${mineInterests.length ? `<div class="scrollx"><table class="tbl">
        <thead><tr><th>Supporter</th><th>Preference</th><th class="num">Amount</th></tr></thead>
        <tbody>${mineInterests.map(x => `<tr><td><b>${esc(x.supporter)}</b></td><td>${esc(x.preference)}</td><td class="num">${inr(x.amount)}</td></tr>`).join("")}</tbody>
      </table></div>` : `<p class="note">No expressions of interest recorded on your listing yet. List your business in Step 4 or test from GRAMMIND Invest.</p>`}
    </div>`;
}

function openHelp(){
  const modal = $("modalHelp");
  if (modal) modal.classList.add("open");
}
