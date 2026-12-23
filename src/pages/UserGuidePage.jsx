import React, { useState } from 'react';
import {
  BookOpen,
  ShieldCheck,
  Users,
  GraduationCap,
  CalendarCheck,
  CreditCard,
  Settings,
  ArrowRightLeft,
  CheckCircle2,
  Printer,
  Search
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { openPrintPreview } from '../utils/printEngine';

const GUIDE_SECTIONS = [
  {
    id: 'login',
    title: '၁။ စနစ်အတွင်း ဝင်ရောက်ခြင်း (Login နည်းလမ်း ၄ မျိုး)',
    icon: ShieldCheck,
    audience: 'Owner, Operator, Teacher, Parent, Student',
    summary: 'OTP လုံးဝမလိုဘဲ မိမိ၏ အကောင့်တစ်ခုတည်းသို့ အောက်ပါ နည်းလမ်း (၄) မျိုးလုံးဖြင့် တိုက်ရိုက် ဝင်ရောက်နိုင်ပါသည်။',
    steps: [
      'Google Account (Native APK & Web): "Google Account ဖြင့် ဝင်မည်" ခလုတ်ကို နှိပ်ပြီး ကျောင်းနှင့် ချိတ်ဆက်ထားသော မိမိ၏ Gmail အကောင့်ကို ရွေးချယ်ဝင်ရောက်ပါ။',
      'Gmail + Password: "Gmail + PW" Tab ကို ရွေးချယ်ပြီး မိမိ၏ Gmail အပြည့်အစုံနှင့် Password (အနည်းဆုံး ၆ လုံး) ရိုက်ထည့်ကာ "ID / Password ဖြင့် ဝင်မည်" ကို နှိပ်ပါ။',
      'Phone + Password: "Phone + PW" Tab ကို ရွေးချယ်ပြီး စာရင်းသွင်းထားသော ဖုန်းနံပါတ် (ဥပမာ- 09xxxxxxxxx) နှင့် Password ရိုက်ထည့်၍ ဝင်ရောက်ပါ။',
      'Code + Password: "Code + PW" Tab ကို ရွေးချယ်ပြီး School Code (ဥပမာ- INTL01)၊ မိမိ၏ User Code (ဥပမာ- owner / teacher1 / studentCode) နှင့် Password တို့ကို ရိုက်ထည့်ဝင်ရောက်ပါ။'
    ],
    tips: [
      'မည်သည့်နည်းလမ်းဖြင့် ဝင်ရောက်သည်ဖြစ်စေ တူညီသော Unified User Profile တစ်ခုတည်းနှင့် တူညီသော ဒေတာများသို့သာ ရောက်ရှိပါမည်။',
      'Android APK ထဲတွင် Google Sign-In အတွက် Browser Popup မသုံးဘဲ Google Play Services ဖြင့် တိုက်ရိုက်ဝင်ရောက်ပါမည်။'
    ]
  },
  {
    id: 'owner',
    title: '၂။ ကျောင်းပိုင်ရှင် (School Owner) လမ်းညွှန်',
    icon: Settings,
    audience: 'School Owner',
    summary: 'မိမိကျောင်း၏ လုပ်ငန်းစဉ်အားလုံး၊ ဝန်ထမ်း/ဆရာ စီမံခန့်ခွဲမှု၊ Grade များနှင့် စာရင်းချုပ် (Master Ledger) တို့ကို အပြည့်အစုံ စီမံနိုင်ပါသည်။',
    steps: [
      'Operator / Admin အကောင့်များ ထပ်တိုးခြင်း: Settings → Users Tab သို့ ဝင်ပြီး "App Operator / Admin" ရာထူးကို ရွေးချယ်ကာ အနည်းဆုံး (၁) ဦး ဖွင့်ထားပေးပါ။ လိုအပ်ပါက ၂ ဦး၊ ၃ ဦး သို့မဟုတ် ထို့ထက်ပို၍ အကန့်အသတ်မရှိ ထပ်တိုးနိုင်ပါသည်။',
      'စိတ်ကြိုက် Grade / အတန်းများ သတ်မှတ်ခြင်း: Settings → Config Tab → Custom Grade Manager တွင် Playgroup, Pre-KG, KG, Grade 1–12 သို့မဟုတ် မိမိကျောင်းသုံး အတန်းအမည်များကို စိတ်ကြိုက် ထည့်သွင်း/ဖယ်ရှားပြီး Save နှိပ်ပါ။',
      'အတန်းအားလုံး၏ အကြို/အပို့ စာရင်းချုပ် စစ်ဆေးခြင်း: Attendance စာမျက်နှာတွင် Operator မှ စုစည်းပေးပို့လာသော "ALL GRADES" အနှစ်ချုပ်စာရင်း (စုစုပေါင်းကျောင်းသား၊ ရောက်ရှိ၊ ပျက်ကွက်၊ ခွင့်၊ လွှဲအပ်ပြီး) ကို စစ်ဆေးနိုင်ပါသည်။',
      'ငွေစာရင်းနှင့် လစာ အတည်ပြုခြင်း: Billing & Payments တွင် မိဘတင်ထားသော KPay/Bank/Cash ပြေစာများကို စစ်ဆေးအတည်ပြု/ငြင်းပယ်နိုင်ပြီး HR & Payroll တွင် ဆရာ/ဝန်ထမ်း လစာလွှဲပေးခြင်းနှင့် ခွင့်အတည်ပြုခြင်းများ ပြုလုပ်နိုင်ပါသည်။',
      'Master Summary Ledger & Reports: အတည်ပြုပြီးသား ဝင်ငွေ၊ လစာထွက်ငွေနှင့် အထွေထွေအသုံးစရိတ်အားလုံးကို Master Ledger တွင် တစ်စုတစ်စည်းတည်း စစ်ဆေးပြီး Excel / PDF ထုတ်ယူနိုင်ပါသည်။'
    ],
    tips: [
      'Owner သည် Operator ထက် အဆင့်မြင့်သဖြင့် မလိုအပ်တော့သော အကောင့်များကို Remote Force-Logout ပြုလုပ်နိုင်ပါသည်။'
    ]
  },
  {
    id: 'operator',
    title: '၃။ စီမံခန့်ခွဲသူ (App Operator / Admin) လမ်းညွှန်',
    icon: Users,
    audience: 'App Operator / Admin',
    summary: 'ကျောင်းပိုင်ရှင် (Owner) အောက်တွင် နေ့စဉ် ကျောင်းလုပ်ငန်းဆောင်တာများကို စီမံခန့်ခွဲပြီး အတန်းအားလုံး၏ စာရင်းချုပ်ကို Owner ထံ တင်ပြရပါသည်။',
    steps: [
      'ကျောင်းသားအသစ် + မိဘ/ကျောင်းသား အကောင့် တစ်ပါတည်းဖွင့်ခြင်း: Students စာမျက်နှာ → Add Student တွင် ကျောင်းသားအချက်အလက် ဖြည့်ပြီး "မိဘ (Parent) Login အကောင့်" နှင့် "ကျောင်းသား (Student) Login အကောင့်" Checkbox များကို ရွေး၍ Gmail/Phone/Password ထည့်သွင်းသိမ်းဆည်းပါ။',
      'အတန်းအလိုက် လူစုံစာရင်း စုစည်းစစ်ဆေးခြင်း: Attendance စာမျက်နှာတွင် ဆရာ/ဆရာမများ ပေးပို့လာသည့် "Submitted to Operator" အတန်းများနှင့် မပို့ရသေးသော အတန်းများကို စစ်ဆေးပါ။',
      'Owner ထံ စာရင်းချုပ် ပေးပို့ခြင်း: အတန်းအားလုံး စုံလင်ချိန်တွင် "အတန်းအားလုံးစာရင်း Owner ထံ ပေးပို့မည်" ခလုတ်ကို နှိပ်၍ တစ်ပြိုင်နက် ပေးပို့ပါ။',
      'ငွေလွှဲပြေစာနှင့် ခွင့်တိုင်ကြားမှုများ: မိဘတင်ထားသော ကျောင်းလခပြေစာများကို Duplicate Reference စစ်ဆေး၍ အတည်ပြု/ငြင်းပယ်နိုင်ပြီး ဆရာများ၏ ခွင့်တင်မှုကို အစားထိုးဆရာ (Substitute Teacher) ချိတ်ဆက်အတည်ပြုနိုင်ပါသည်။'
    ],
    tips: [
      'Operator သည် Owner အကောင့်ကို ပြင်ဆင်/ဖျက်ဆီးခြင်းနှင့် ပိုင်ဆိုင်မှုဆိုင်ရာ ဆက်တင်များကို ပြောင်းလဲခွင့် မရှိပါ။'
    ]
  },
  {
    id: 'teacher',
    title: '၄။ ဆရာ/ဆရာမ (Teacher) လမ်းညွှန်',
    icon: CalendarCheck,
    audience: 'Teacher',
    summary: 'နေ့စဉ် အတန်းတက်ရောက်မှု မှတ်သားခြင်း၊ မိဘနှင့် အကြို/အပို့ နှစ်ဖက်တိုက်ဆက် အတည်ပြုခြင်းနှင့် Operator ထံ လူစုံစာရင်းပေးပို့ခြင်းတို့ကို လုပ်ဆောင်ရပါသည်။',
    steps: [
      'နေ့စဉ် အတန်းတက်ရောက်မှု: Attendance စာမျက်နှာတွင် မိမိအတန်းရှိ ကျောင်းသားများကို Barcode Scan သို့မဟုတ် ခလုတ်ဖြင့် ရောက်ရှိ / ပျက်ကွက် / ခွင့် မှတ်သားပါ (Cut-off Time မကျော်မီ သွင်းပေးပါ)။',
      'မိဘ ↔ ဆရာ အကြို/အပို့ အတည်ပြုခြင်း (Real-time Sync): မိဘဘက်မှ "ကျောင်းပို့ပြီး" အတည်ပြုချက် ဝင်လာလျှင် ဆရာမက ကလေးလက်ခံရရှိကြောင်း ပြန်လည်အတည်ပြုပါ။ ညနေ ကျောင်းဆင်းချိန်တွင်လည်း မိဘ၏ ကျောင်းကြိုအတည်ပြုချက်အပေါ် "လွှဲအပ်ပြီး" ဟု ပြန်လည်အတည်ပြုပါ။',
      'လူစုံစာရင်း Operator ထံ ပေးပို့ခြင်း: မိမိအတန်းရှိ ကလေးအားလုံး စုံလင်စွာ မှတ်တမ်းတင်ပြီးချိန်တွင် "↗ [Grade] စာရင်း Operator ထံပို့မည်" ခလုတ်ကို နှိပ်၍ ပေးပို့ပါ။',
      'ခွင့်တင်ခြင်းနှင့် လစာလက်ခံအတည်ပြုခြင်း: HR & Payroll စာမျက်နှာတွင် ခွင့်တိုင်ကြားနိုင်ပြီး ကျောင်းမှ လစာလွှဲပေးပြီးပါက KPay/Bank ပြေစာစစ်ဆေး၍ "လက်ခံရရှိပြီး" ဟု အတည်ပြုပေးပါ။'
    ],
    tips: [
      'ပေးပို့ပြီးမှ ကလေးနောက်ကျရောက်လာပါက အခြေအနေပြောင်း၍ Operator ထံ ထပ်မံပေးပို့ (Update/Re-submit) နိုင်ပါသည်။'
    ]
  },
  {
    id: 'handover',
    title: '၅။ အကြို/အပို့ စီးဆင်းမှုပုံစံ (Parent ↔ Teacher → Operator → Owner)',
    icon: ArrowRightLeft,
    audience: 'Owner, Operator, Teacher, Parent',
    summary: 'ကလေးတစ်ဦးချင်းစီ၏ ကျောင်းပို့/ကျောင်းကြို အတည်ပြုချက်များကို သက်ဆိုင်ရာ မိဘနှင့် ဆရာမ အကြား Real-time ချိတ်ဆက်ပြီး လူစုံချိန်မှသာ အဆင့်ဆင့် စာရင်းချုပ် ပေးပို့သည့် စနစ်ဖြစ်ပါသည်။',
    steps: [
      'အဆင့် ၁ (မိဘ ↔ ဆရာမ): မိဘက "ကလေးကျောင်းပို့ပြီး / ကြိုပြီး" နှိပ်လိုက်သည်နှင့် သက်ဆိုင်ရာ အတန်းပိုင်ဆရာမထံ Real-time ရောက်ရှိပါမည်။ ဆရာမက "လက်ခံပြီး / လွှဲအပ်ပြီး" ပြန်နှိပ်လိုက်သည်နှင့် မိဘထံ အချိန်မှတ်တမ်း (Timestamp) နှင့်အတူ ချက်ချင်း ပြန်ပေါ်ပါမည်။',
      'အဆင့် ၂ (ဆရာမ → Operator): အတန်းတွင်း ကလေးအားလုံး စုံလင်ချိန်တွင် ဆရာမမှ "↗ [Grade] စာရင်း Operator ထံပို့မည်" ကို နှိပ်ပါသည်။ Status သည် Submitted to Operator ဖြစ်သွားပါမည်။',
      'အဆင့် ၃ (Operator → Owner): Operator သည် အတန်းအားလုံး စုံလင်ကြောင်း စစ်ဆေးပြီး "အတန်းအားလုံးစာရင်း Owner ထံ ပေးပို့မည်" ကို နှိပ်ပါသည်။ Owner ထံသို့ အတန်းအားလုံး၏ အနှစ်ချုပ်စာရင်း ရောက်ရှိပါမည်။'
    ],
    tips: [
      'အင်တာနက်လိုင်း ခေတ္တပြတ်နေချိန်တွင် မှတ်သားမှုများကို ယာယီသိမ်းထားပြီး လိုင်းပြန်ချိတ်ချိန် အလိုအလျောက် Sync လုပ်ပေးပါသည်။'
    ]
  },
  {
    id: 'parent',
    title: '၆။ မိဘ / အုပ်ထိန်းသူ (Parent) လမ်းညွှန်',
    icon: GraduationCap,
    audience: 'Parent',
    summary: 'မိမိနှင့် ချိတ်ဆက်ထားသော သား/သမီး (၁ ဦး သို့မဟုတ် အများအပြား) ၏ တက်ရောက်မှု၊ အကြို/အပို့ အတည်ပြုချက်နှင့် ကျောင်းလခပေးချေမှုတို့ကို တစ်နေရာတည်းတွင် ကြည့်ရှုဆောင်ရွက်နိုင်ပါသည်။',
    steps: [
      'ကလေးကျောင်းပို့ / ကျောင်းကြို အတည်ပြုခြင်း: Parent Portal တွင် ကလေးအမည်ရွေးချယ်ပြီး "ကလေးကျောင်းပို့ပြီး (Drop-Off)" သို့မဟုတ် "ကလေးကျောင်းကြိုမည်/ကြိုပြီး (Pick-Up)" ခလုတ်ကို နှိပ်ပါ။ ဆရာမ လက်ခံ/လွှဲအပ်ပြီးသည်နှင့် Timestamp နှင့်တကွ ပြသပေးပါမည်။',
      'ကျောင်းလခ ပေးချေခြင်း: Invoices ကဏ္ဍတွင် ကျသင့်ငွေကို KPay / Mobile Banking / Bank Transfer ဖြင့် လွှဲပြီးနောက် ပြေစာဓာတ်ပုံနှင့် ငွေလွှဲနံပါတ် နောက်ဆုံး ၅ လုံး (Last 5 Digits) တင်သွင်းပါ။',
      'ပြေစာထုတ်ယူခြင်း: ကျောင်း (Owner/Operator) မှ အတည်ပြုပြီးသည်နှင့် Verified ပြေစာကို ကြည့်ရှုခြင်း / Print ထုတ်ခြင်း ပြုလုပ်နိုင်ပါသည်။',
      'ညီအစ်ကို မောင်နှမ အများအပြား: မိဘအကောင့်တစ်ခုတည်းအောက်တွင် ကလေး ၂ ဦးနှင့်အထက် ချိတ်ဆက်ထားပါက တစ်နေရာတည်းမှ အလွယ်တကူ ပြောင်းလဲကြည့်ရှုနိုင်ပါသည်။'
    ],
    tips: [
      'Gate Pass၊ Bus/Ferry လမ်းကြောင်း၊ Canteen Wallet အသုံးစရိတ်နှင့် Homework များကိုလည်း Parent Portal Tab များမှ စစ်ဆေးနိုင်ပါသည်။'
    ]
  },
  {
    id: 'student',
    title: '၇။ ကျောင်းသား (Student) လမ်းညွှန်',
    icon: GraduationCap,
    audience: 'Student',
    summary: 'မိမိကိုယ်ပိုင် Profile၊ သတ်မှတ် Grade / အတန်း၊ တက်ရောက်မှုမှတ်တမ်းနှင့် သင်ကြားရေး အချက်အလက်များကို ဝင်ရောက်ကြည့်ရှုနိုင်ပါသည်။',
    steps: [
      'Login ဝင်ခြင်း: ကျောင်းမှ ပေးအပ်ထားသော Gmail၊ ဖုန်းနံပါတ် သို့မဟုတ် Student Code နှင့် Password (သို့မဟုတ် Google Account) ဖြင့် ဝင်ရောက်ပါ။',
      'အချက်အလက် စစ်ဆေးခြင်း: မိမိ၏ Grade / Section၊ နေ့စဉ် အတန်းတက်ရောက်မှုနှင့် ချိတ်ဆက်ထားသော မိဘအချက်အလက်များကို ကြည့်ရှုနိုင်ပါသည်။',
      'သင်ကြားရေးနှင့် စာကြည့်တိုက်: ခွင့်ပြုထားသော Module များအလိုက် အချိန်စာရင်း (Timetable)၊ အိမ်စာ (Homework) နှင့် အမှတ်စာရင်း (Grade Reports) တို့ကို ဝင်ရောက်ကြည့်ရှုနိုင်ပါသည်။'
    ],
    tips: [
      'ကျောင်းသားအကောင့်သည် မိဘအကောင့်နှင့် တစ်ပါတည်း ချိတ်ဆက်ထားပြီး အချက်အလက် ပြင်ဆင်ခွင့်မရှိ (ကြည့်ရှုခွင့်သာ) ဖြစ်ပါသည်။'
    ]
  },
  {
    id: 'billing',
    title: '၈။ ကျောင်းလခ၊ လစာ နှင့် ပြေစာထုတ်ယူခြင်း (Billing, Payroll & Print)',
    icon: CreditCard,
    audience: 'Owner, Operator, Teacher, Parent',
    summary: 'ငွေကြေးမှားယွင်းမှု မရှိစေရန် Two-Way Verification နှင့် Duplicate Check စနစ်တို့ဖြင့် ချိတ်ဆက်ထားပါသည်။',
    steps: [
      'Effective Date Versioning: ကျောင်းလခနှင့် ဆရာလစာ နှုန်းထားအသစ် ပြောင်းလဲပါက စတင်အသက်ဝင်မည့် ရက်စွဲ (Effective Date) ဖြင့် မှတ်တမ်းတင်သဖြင့် ယခင်လများ၏ ဘောက်ချာဟောင်းများ မပြောင်းလဲပါ။',
      'Duplicate Reference Warning: တူညီသော ငွေလွှဲနံပါတ် နောက်ဆုံး ၅ လုံးနှင့် ပမာဏကို နှစ်ခါထပ်တင်မိပါက စနစ်က အလိုအလျောက် သတိပေးပါမည်။',
      'Print / Export: Thermal Printer (58mm / 80mm) ဖြင့် ဘောက်ချာထုတ်ခြင်းနှင့် Excel / PDF အစီရင်ခံစာ ထုတ်ယူခြင်းတို့ကို မြန်မာ Unicode မှန်ကန်စွာ အသုံးပြုနိုင်ပါသည်။'
    ],
    tips: [
      'ပြေစာအားလုံးကို Immutable Audit Log နှင့် Master Summary Ledger တွင် အလိုအလျောက် စာရင်းသွင်းပေးပါသည်။'
    ]
  },
  {
    id: 'pro_tools',
    title: '၉။ Barcode / Camera Scanner၊ Notification၊ မြန်မာအမှတ်စာရင်း & ကန်တင်းမီနူး',
    icon: ShieldCheck,
    audience: 'Owner, Operator, Teacher, Staff',
    summary: 'ဖုန်း/တက်ဘလက်ပေါ်တွင် Barcode ထုတ်ခြင်း၊ ကင်မရာဖြင့် Scan ဖတ်ခြင်း၊ Print ပြန်ထွက်ခြင်းနှင့် မြန်မာသင်ရိုး Report Card တို့ကို အဆင်ပြေစွာ သုံးနိုင်ရန် လမ်းညွှန်ဖြစ်ပါသည်။',
    steps: [
      'Barcode & Camera Scanner: Students / Library / Uniform POS / Gate Pass / Attendance / Canteen တို့တွင် "Barcode PNG" ဖြင့် ပုံသိမ်းနိုင်ပြီး "Camera Scan" ခလုတ်နှိပ်၍ ကင်မရာ (သို့မဟုတ်) ဓာတ်ပုံ / USB Scanner ဖြင့် စကင်ဖတ်နိုင်ပါသည်။',
      'Print / Report Card & Back ခလုတ်: Print နှိပ်ပါက App အတွင်း Preview မျက်နှာပြင် ပွင့်လာမည်ဖြစ်ပြီး ဘယ်ဘက်အပေါ် "← ပြန်ထွက်မည် (Back)" ခလုတ် (သို့မဟုတ် ဖုန်း Back ခလုတ်) ဖြင့် အလွယ်တကူ ပြန်ထွက်နိုင်ပါသည်။',
      'အပေါ်ဘား Notification: ညာဘက်အပေါ် ခေါင်းလောင်းပုံ → "အပေါ်ဘား Notification ဖွင့် / စမ်းသပ်မည်" ကို နှိပ်၍ Permission ဖွင့်ထားပေးပါ။',
      'မြန်မာနိုင်ငံ သင်ရိုး Report Card: IGCSE / IB / KG အပြင် "မြန်မာနိုင်ငံ အခြေခံပညာ သင်ရိုး" ဖြင့် KG–Grade 12 (STEAMS-1/2/Arts) ဘာသာရပ်များကို 1-Click ထည့်သွင်း၍ ဂုဏ်ထူး (80+) အလိုအလျောက် တွက်ချက်နိုင်ပြီး စိတ်ကြိုက် ဘာသာရပ်များ ထည့်/ပြင်/ဖျက် နိုင်ပါသည်။',
      'ကန်တင်းမီနူး & နေ့စဉ်စာရင်း: "မီနူး & နေ့စဉ်စာရင်း" Tab တွင် အစားအသောက်များ ထည့်/ပြင်/ဖျက် နိုင်ပြီး နေ့စဉ်မီနူးကို တင်လိုပါက တင်နိုင်သလို မတင်ဘဲလည်း ပိတ်ထားနိုင်ပါသည်။',
      'Role & လုပ်ပိုင်ခွင့်များ (RBAC): Owner နှင့် ခွင့်ပြုခံ Operator သည် Settings → "Role & လုပ်ပိုင်ခွင့်များ (RBAC)" တွင် ဝန်ထမ်း Role အလိုက် လုပ်ပိုင်ခွင့် အဖွင့်/အပိတ်နှင့် Role/Permission အသစ်များ ထပ်တိုးနိုင်ပါသည်။'
    ],
    tips: [
      'ဆရာ/ဆရာမ အသစ်ထည့်သွင်းချိန်တွင် HR & Payroll ၌ အတန်း (Grade/Section) နှင့် ဘာသာရပ်ကို တစ်ပါတည်း တွဲဖက်သတ်မှတ်ပေးနိုင်ပါသည်။',
      'Printer/Barcode/Scanner အားလုံး ချိတ်ဆက်ချိန်ညှိရန် Settings → Hardware စင်တာတွင် Xprinter (58/80mm/365B/420B), Epson, Rongta, Sunmi, PT-210, Zebra, TSC, Canon/HP/Brother A4, RawBT (Bitmap မြန်မာစာမှန်), Web Bluetooth, WebUSB, LAN/Wi-Fi IP:9100 နှင့် USB/BT/Camera Scanner များကို စက်တစ်လုံးချင်း သီးသန့် (သို့) ကျောင်းDefault အဖြစ် သိမ်းဆည်းနိုင်ပါသည်။'
    ]
  },
  {
    id: 'student_leave',
    title: '၁၀။ ကျောင်းသား ခွင့်တိုင်စနစ် (မိဘ၊ ကျောင်းသား၊ ဆရာ/ဆရာမ၊ ဖယ်ရီ & သူနာပြု)',
    icon: CalendarCheck,
    audience: 'Owner, Operator, Teacher, Nurse, Driver, Parent, Student',
    summary: 'မိဘနှင့် ကျောင်းသားကိုယ်တိုင် ခွင့်တိုင်ကြားနိုင်ပြီး၊ မိဘသိရှိအတည်ပြုချက်၊ ဆေးလက်မှတ်ပူးတွဲ၊ Attendance နှင့် ဖယ်ရီစနစ်များသို့ အလိုအလျောက် ချိတ်ဆက်ပေးပါသည်။',
    steps: [
      'ခွင့်တိုင်စာ တင်ခြင်း: မိဘ Portal → "ခွင့်တိုင်စနစ်" (သို့မဟုတ်) Menu မှ "ကျောင်းသား ခွင့်တိုင်စနစ်" → "ခွင့်တိုင်မည်" ကို နှိပ်၍ ခွင့်အမျိုးအစား (နေမကောင်း/မိသားစု/အရေးပေါ်/ဘာသာရေး/ပြိုင်ပွဲ/တစ်ပိုင်းခွင့် စောပြန်-နောက်ကျ) ရွေးချယ်တင်ပြနိုင်ပါသည်။',
      'ကျောင်းသားကိုယ်တိုင် ခွင့်တိုင်ခြင်း & မိဘအတည်ပြုချက်: ကျောင်းစည်းမျဉ်း ဖွင့်ထားပါက ကျောင်းသားကိုယ်တိုင် တိုင်နိုင်ပြီး မိဘထံ ချက်ချင်း Alert ဝင်ပါမည်။ မိဘမှ "✓ မိဘ အတည်ပြုမည်" နှိပ်ပေးမှ စိစစ်အတည်ပြုမှု ပိုမိုခိုင်မာပါမည်။',
      'ဆရာ/ဆရာမ ခွင့်ပြုခြင်း & Escalation: သတ်မှတ်ရက် (ဥပမာ- ၂ ရက်) အထိ ဆရာမမှ တိုက်ရိုက် ခွင့်ပြုနိုင်ပြီး ရက်ပိုများပါက "တင်ပြမည် (Escalate)" ဖြင့် Operator/Owner ထံ ပေးပို့နိုင်ပါသည်။',
      'Attendance & ဖယ်ရီ Auto-Sync: ခွင့်အတည်ပြုသည်နှင့် Attendance ဇယားတွင် "ခွင့် (LEAVE)" အဖြစ် အလိုအလျောက် မှတ်သားပေးပြီး ဖယ်ရီစီးကျောင်းသားဖြစ်ပါက ယာဉ်မောင်းထံ Alert ဝင်ကာ Bus Tracker တွင် ခွင့် Badge ပြသပေးပါသည်။',
      'ဆေးစစ်/ပြန်တက်ခွင့် & Leave Slip Print: နေမကောင်းခွင့် ပြီးဆုံးချိန် သူနာပြု/Owner မှ "ပြန်တက်ခွင့်" မှတ်တမ်းတင်နိုင်ပြီး မည်သည့်ခွင့်စာကိုမဆို "Print Slip" ဖြင့် Barcode ပါ တရားဝင် ခွင့်ပြုလက်မှတ် ထုတ်ယူနိုင်ပါသည်။'
    ],
    tips: [
      'Settings → Config → Student Leave Policy တွင် ကျောင်းသားကိုယ်တိုင် ခွင့်တိုင်ခွင့်၊ မိဘအတည်ပြုလို/မလို၊ ဆရာမခွင့်ပြုနိုင်ရက်နှင့် ဆေးလက်မှတ်လိုရက်တို့ကို စိတ်ကြိုက် ပြင်ဆင်နိုင်ပါသည်။'
    ]
  }
];

export default function UserGuidePage() {
  const { currentUser } = useApp();
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState('all');

  const q = query.trim().toLowerCase();
  const filtered = GUIDE_SECTIONS.filter((sec) => {
    if (selectedId !== 'all' && sec.id !== selectedId) return false;
    if (!q) return true;
    const blob = [sec.title, sec.audience, sec.summary, ...sec.steps, ...sec.tips].join(' ').toLowerCase();
    return blob.includes(q);
  });

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-indigo-900 to-slate-900 text-white p-6 rounded-2xl shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-amber-400 text-xs font-extrabold uppercase tracking-wider">
            <BookOpen className="w-4 h-4" /> Official User Guide Book
          </div>
          <h1 className="text-2xl font-extrabold mt-1">အသုံးပြုနည်း လမ်းညွှန်စာအုပ်</h1>
          <p className="text-xs text-indigo-200 mt-1">
            ကျောင်းပိုင်ရှင် (Owner)၊ Operator၊ ဆရာ/ဆရာမ၊ မိဘနှင့် ကျောင်းသားများအတွက် အပြည့်အစုံ လမ်းညွှန်
            {currentUser?.role ? ` • လက်ရှိအသုံးပြုသူ: ${currentUser.fullName}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            const body = filtered.map((sec) => `
              <div style="border:1px solid #cbd5e1;border-radius:10px;padding:14px;margin-bottom:14px;">
                <h2 style="margin:0 0 6px;color:#1e1b4b;font-size:15px;">${sec.title}</h2>
                <p style="font-size:11px;color:#475569;margin:0 0 8px;"><b>သက်ဆိုင်သူ:</b> ${sec.audience}</p>
                <p style="font-size:12px;margin:0 0 8px;">${sec.summary}</p>
                <ol style="font-size:12px;line-height:1.6;padding-left:18px;margin:0;">
                  ${sec.steps.map((st) => `<li>${st}</li>`).join('')}
                </ol>
              </div>
            `).join('');
            openPrintPreview({ title: 'User-Guide-Book', htmlBody: body, paperSize: 'a4' });
          }}
          className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs flex items-center gap-2 shadow print:hidden"
        >
          <Printer className="w-4 h-4" /> လမ်းညွှန် Print / PDF ထုတ်မည်
        </button>
      </div>

      {/* Search & Section Filter */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 print:hidden">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="လမ်းညွှန်ရှာဖွေရန် (ဥပမာ- Login, KPay, Drop-Off, Grade, Operator)..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-indigo-600 outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedId('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
              selectedId === 'all'
                ? 'bg-indigo-700 text-white border-indigo-700'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
            }`}
          >
            အားလုံး ({GUIDE_SECTIONS.length})
          </button>
          {GUIDE_SECTIONS.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => setSelectedId(sec.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                selectedId === sec.id
                  ? 'bg-indigo-700 text-white border-indigo-700'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {sec.title.split('(')[0].trim()}
            </button>
          ))}
        </div>
      </div>

      {/* Guide Chapters */}
      <div className="space-y-4">
        {filtered.map((sec) => {
          const Icon = sec.icon;
          return (
            <div key={sec.id} className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-extrabold text-slate-900">{sec.title}</h2>
                    <span className="inline-block mt-0.5 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">
                      သက်ဆိုင်သူ: {sec.audience}
                    </span>
                  </div>
                </div>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed">{sec.summary}</p>

              <ol className="space-y-2.5 pl-1">
                {sec.steps.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-800 leading-relaxed">
                    <span className="w-6 h-6 rounded-full bg-indigo-700 text-white text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>

              {sec.tips.length > 0 && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 space-y-1.5">
                  {sec.tips.map((tip, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-xs font-semibold text-emerald-900">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{tip}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {filtered.length === 0 && (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            ရှာဖွေထားသော စာသားနှင့် ကိုက်ညီသည့် လမ်းညွှန် မတွေ့ရှိပါ။
          </div>
        )}
      </div>
    </div>
  );
}
