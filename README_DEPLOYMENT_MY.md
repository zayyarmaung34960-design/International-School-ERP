# International School ERP — Complete Enterprise Edition (Phase 1 + 2 + 3, v3.0.0)

## ၁။ ပါဝင်သော စနစ်အားလုံး (All 3 Phases + 3-Tier Feature Control)
App Founder → School Owner → Delegated Operator (၃ ဆင့်) ဖြင့် Function တိုင်းကို အဖွင့်/အပိတ်နှင့် စိတ်ကြိုက်ပြင်ဆင်နိုင်ပါသည်။

### Phase 1 — Core Stable
- Multi-Campus Management၊ SIS & Barcode ID Cards၊ Optional Auto-Compressed Photos (`media_blobs`)
- ID Barcode Attendance (Myanmar Keyboard Auto-Fix) & Parent-Teacher Drop-off/Pick-up Sync
- Tuition Billing & Two-Way Payment Verification (Receipt Photo + Last 5 Digits + Sender Account + Duplicate Warning + Multi-Currency MMK/USD Rate Lock)
- HR, Leave/Substitute, KPay 1-Tap Copy Two-Way Payroll, Append-Only Master Ledger & Immutable Audit Logs

### Phase 2 — Operations
- Uniform & Bookshop POS (Size/Color Matrix, Auto Bundle Discount, Hang-Tag Barcode Sticker, Size Exchange)
- School Bus / Ferry Tracker (Route Stops, Bulk Monthly Bus Invoice, Boarding/Arrival/Drop-off Alerts)
- Authorized Guardian QR/PIN Gate Pass (Optional Photo + One-Time 6-Digit PIN Security Verification)
- Cashless Canteen Wallet & Allergy Guard (Auto-Block Allergens + Red Banner + Daily Spend Limit)
- Barcode Library & Textbook Lending (Book Barcode Stickers + Auto Overdue Fine to Ledger)
- Smart Timetable (Substitute Conflict Checker), Homework Tracker & 15-Min PTC Booking

### Phase 3 — Enterprise
- **Multi-Curriculum Grading (`multi_curriculum_grading`):** KG/Primary Rubric, Cambridge IGCSE (A*–G), IB (1–7), Weighted Coursework/Exam % & QR Verified Official Report Cards
- **Maker-Checker, Dunning & Executive Finance (`maker_checker_dunning`):** 2-Step Approval (Waiver/Void/Credit Note), 30/60/90+ Aging Dunning + Report Card Hold, Security Deposit Multi-Department No-Dues Clearance & 12-Month Board Cash-Flow Forecast
- **Safeguarding Vault & SEN/IEP (`safeguarding_sen_vault`):** Strict Owner/Founder-Only Confidential Safeguarding Vault with Immutable Access Log Audit Trail + SEN/EAL/ESL IEP Accommodations
- **Expat Visa, ECA Clubs, Visitor Pass & Alumni (`expat_visa_eca_alumni`):** Expat Passport/Visa/FRC 90/60/30 Alerts + CPD Hours, ECA Seat Cap & External Coach Revenue Share, 58/80mm Thermal VISITOR PASS, and Alumni Lifetime QR Official Transcript

## ၂။ ချက်ချင်း စမ်းသုံးနည်း & Browser-Only Deploy
1. GitHub Repository (`International-School-ERP`) ထဲသို့ ဤ ZIP ကိုဖြည်၍ ဖိုင်အားလုံး Upload တင်ပါ။
2. **Netlify:** `npm run build` | Publish: `dist` → Firebase Config မထည့်ရသေးမီပင် **Interactive Demo Mode** ဖြင့် Founder / Owner / Operator / Teacher / Parent (၅) နေရာလုံး ချက်ချင်းစမ်းသပ်နိုင်ပါသည်။
3. **Firebase Live:** `src/firebase.js` တွင် Firebase Web Config ထည့်၍ `firestore.rules` ကို Publish လုပ်ပါ။
4. **Android APK:** GitHub → **Actions** → **Build International School ERP Android APK** → **Run workflow** နှိပ်၍ APK ဒေါင်းယူပါ။
