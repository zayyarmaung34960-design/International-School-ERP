import { doc, getDoc, setDoc, updateDoc, increment, runTransaction, serverTimestamp } from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase';
import {
  loadDemoDB,
  saveDemoDB,
  ensureSchoolBucket,
  appendAuditLog,
  pushNotification,
  markAttendanceRecord,
  createInvoice
} from './erpService';
import { safeInt, generateSafeCode, normalizeMyanmarText, getLocalDateStr, getLocalTimeStr, getLocalMonthStr } from '../utils/guardrails';

// ================= 1. UNIFORM & BOOKSHOP POS =================
export async function upsertUniformItem(schoolId, itemData, actor, mode = 'demo') {
  const id = itemData.id || generateSafeCode('UNI');
  const sku = String(itemData.sku || id).trim().toUpperCase();
  const record = {
    id,
    sku,
    name: normalizeMyanmarText(itemData.name),
    category: itemData.category || 'Uniform',
    size: itemData.size || 'M',
    color: itemData.color || 'Navy',
    priceMMK: safeInt(itemData.priceMMK, 25000),
    stock: safeInt(itemData.stock, 0),
    campusId: itemData.campusId || 'campus_ygn',
    isArchived: Boolean(itemData.isArchived),
    createdAt: itemData.createdAt || new Date().toISOString()
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'uniform_items', id), { ...record, updatedAtServer: serverTimestamp() }, { merge: true });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.uniformItems = bucket.uniformItems || [];
    const idx = bucket.uniformItems.findIndex((x) => x.id === id);
    if (idx >= 0) bucket.uniformItems[idx] = record;
    else bucket.uniformItems.unshift(record);
    saveDemoDB(state);
  }
  await appendAuditLog(schoolId, {
    action: 'UNIFORM_ITEM_SAVED',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `${record.name} (${record.size}/${record.color}) SKU ${record.sku} — Stock: ${record.stock}`
  }, mode);
  return record;
}

export async function checkoutUniformSale(schoolId, { campusId, studentId, studentName, items, discountMMK = 0, method = 'Cash' }, actor, mode = 'demo') {
  const receiptNo = generateSafeCode('UNI');
  const subtotalMMK = items.reduce((a, it) => a + safeInt(it.priceMMK) * safeInt(it.qty, 1), 0);
  const disc = Math.min(subtotalMMK, safeInt(discountMMK, 0));
  const totalMMK = Math.max(0, subtotalMMK - disc);
  const nowIso = new Date().toISOString();

  const sale = {
    id: receiptNo,
    receiptNo,
    campusId: campusId || 'campus_ygn',
    studentId: studentId || '',
    studentName: studentName || 'Walk-in Parent',
    items: items.map((it) => ({
      itemId: it.itemId || it.id,
      sku: it.sku,
      name: it.name,
      size: it.size,
      color: it.color,
      qty: safeInt(it.qty, 1),
      priceMMK: safeInt(it.priceMMK)
    })),
    subtotalMMK,
    discountMMK: disc,
    totalMMK,
    method,
    exchanges: [],
    createdAt: nowIso
  };

  const ledId = generateSafeCode('LED');
  const ledgerEntry = {
    id: ledId,
    entryNo: ledId,
    campusId: sale.campusId,
    type: 'income',
    category: 'Uniform & Books',
    description: `${sale.studentName} — ${sale.receiptNo} (${sale.items.length} items)`,
    amountMMK: totalMMK,
    method,
    refId: receiptNo,
    actorName: actor?.fullName || 'POS Staff',
    createdAt: nowIso
  };

  if (mode === 'live' && isFirebaseConfigured() && db) {
    await runTransaction(db, async (tx) => {
      const itemRefs = sale.items.map((it) => doc(db, 'schools', schoolId, 'uniform_items', it.itemId));
      const snaps = await Promise.all(itemRefs.map((r) => tx.get(r)));
      for (let i = 0; i < sale.items.length; i++) {
        const it = sale.items[i];
        const s = snaps[i];
        if (!s.exists()) throw new Error(`ပစ္စည်း "${it.name}" ရှာမတွေ့ပါ။`);
        const curStock = safeInt(s.data().stock, 0);
        if (curStock < it.qty) throw new Error(`"${it.name}" လက်ကျန် (${curStock}) မလုံလောက်ပါ။`);
      }
      tx.set(doc(db, 'schools', schoolId, 'uniform_sales', sale.id), { ...sale, createdAtServer: serverTimestamp() });
      tx.set(doc(db, 'schools', schoolId, 'ledger', ledId), { ...ledgerEntry, createdAtServer: serverTimestamp() });
      for (let i = 0; i < sale.items.length; i++) {
        const curStock = safeInt(snaps[i].data().stock, 0);
        tx.update(itemRefs[i], { stock: curStock - sale.items[i].qty });
      }
    });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.uniformSales = bucket.uniformSales || [];
    bucket.uniformSales.unshift(sale);
    bucket.ledger = bucket.ledger || [];
    bucket.ledger.unshift(ledgerEntry);
    for (const it of sale.items) {
      const target = (bucket.uniformItems || []).find((u) => u.id === it.itemId);
      if (target) target.stock = Math.max(0, safeInt(target.stock) - it.qty);
    }
    saveDemoDB(state);
  }
  await appendAuditLog(schoolId, {
    action: 'UNIFORM_SALE_COMPLETED',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `POS Sale ${receiptNo} (${totalMMK.toLocaleString()} MMK, ${method})`
  }, mode);
  return sale;
}

export async function processUniformSizeExchange(schoolId, { sale, returnedItemId, replacementItem, qty = 1 }, actor, mode = 'demo') {
  const nowIso = new Date().toISOString();
  const exchangeRecord = {
    id: generateSafeCode('EXCH'),
    returnedItemId,
    replacementItemId: replacementItem.id,
    replacementLabel: `${replacementItem.name} (${replacementItem.size}/${replacementItem.color})`,
    qty: safeInt(qty, 1),
    actorName: actor?.fullName || 'POS Staff',
    exchangedAt: nowIso
  };
  const updatedExchanges = [...(sale.exchanges || []), exchangeRecord];

  if (mode === 'live' && isFirebaseConfigured() && db) {
    await updateDoc(doc(db, 'schools', schoolId, 'uniform_sales', sale.id), { exchanges: updatedExchanges });
    await updateDoc(doc(db, 'schools', schoolId, 'uniform_items', returnedItemId), { stock: increment(exchangeRecord.qty) });
    await updateDoc(doc(db, 'schools', schoolId, 'uniform_items', replacementItem.id), { stock: increment(-exchangeRecord.qty) });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    const s = (bucket.uniformSales || []).find((x) => x.id === sale.id);
    if (s) s.exchanges = updatedExchanges;
    const oldItem = (bucket.uniformItems || []).find((x) => x.id === returnedItemId);
    const newItem = (bucket.uniformItems || []).find((x) => x.id === replacementItem.id);
    if (oldItem) oldItem.stock = safeInt(oldItem.stock) + exchangeRecord.qty;
    if (newItem) newItem.stock = Math.max(0, safeInt(newItem.stock) - exchangeRecord.qty);
    saveDemoDB(state);
  }
  await appendAuditLog(schoolId, {
    action: 'UNIFORM_SIZE_EXCHANGE',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `Receipt ${sale.receiptNo}: swapped -> ${exchangeRecord.replacementLabel} (x${exchangeRecord.qty})`
  }, mode);
  return exchangeRecord;
}

// ================= 2. SCHOOL BUS / FERRY TRACKER =================
export async function upsertBusRoute(schoolId, routeData, actor, mode = 'demo') {
  const id = routeData.id || generateSafeCode('BUS');
  const record = {
    id,
    routeCode: String(routeData.routeCode || id).toUpperCase(),
    name: normalizeMyanmarText(routeData.name),
    vehiclePlate: routeData.vehiclePlate || '',
    driverName: normalizeMyanmarText(routeData.driverName || ''),
    driverPhone: routeData.driverPhone || '',
    attendantName: normalizeMyanmarText(routeData.attendantName || ''),
    monthlyFeeMMK: safeInt(routeData.monthlyFeeMMK, 120000),
    campusId: routeData.campusId || 'campus_ygn',
    assignedStudentIds: Array.isArray(routeData.assignedStudentIds) ? routeData.assignedStudentIds : [],
    stops: Array.isArray(routeData.stops)
      ? routeData.stops
      : String(routeData.stops || '').split(',').map((s) => s.trim()).filter(Boolean),
    createdAt: routeData.createdAt || new Date().toISOString()
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'bus_routes', id), { ...record, updatedAtServer: serverTimestamp() }, { merge: true });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.busRoutes = bucket.busRoutes || [];
    const idx = bucket.busRoutes.findIndex((r) => r.id === id);
    if (idx >= 0) bucket.busRoutes[idx] = record;
    else bucket.busRoutes.unshift(record);
    saveDemoDB(state);
  }
  return record;
}

export async function recordBusBoardingStep(schoolId, { route, student, date, stepField }, actor, mode = 'demo') {
  const nowTime = getLocalTimeStr();
  const id = `blog_${date}_${student.id}`;
  const patch = {
    id,
    date,
    routeId: route.id,
    routeName: route.name,
    studentId: student.id,
    studentName: student.fullName,
    studentCode: student.studentCode,
    campusId: student.campusId,
    [stepField]: nowTime,
    updatedAt: new Date().toISOString()
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'bus_logs', id), { ...patch, updatedAtServer: serverTimestamp() }, { merge: true });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.busLogs = bucket.busLogs || [];
    const idx = bucket.busLogs.findIndex((b) => b.id === id);
    if (idx >= 0) bucket.busLogs[idx] = { ...bucket.busLogs[idx], ...patch };
    else bucket.busLogs.unshift({ morningBoardedAt: '', arrivedSchoolAt: '', afternoonDroppedAt: '', ...patch });
    saveDemoDB(state);
  }
  const labels = {
    morningBoardedAt: 'မနက် ဖယ်ရီကားပေါ် တက်ရောက်ပြီး',
    arrivedSchoolAt: 'ကျောင်းဝင်းသို့ ဘေးကင်းစွာ ရောက်ရှိပြီး',
    afternoonDroppedAt: 'ညနေ အိမ်သို့ ဘေးကင်းစွာ ပြန်ရောက်ပြီး'
  };
  await pushNotification(schoolId, {
    title: `🚌 ဖယ်ရီအသိပေးချက် — ${student.fullName}`,
    body: `${labels[stepField] || stepField} (${nowTime}) • ${route.name} (${route.vehiclePlate})`,
    targetRoles: ['parent', 'owner', 'operator']
  }, mode);
}

export async function generateMonthlyBusInvoices(schoolId, route, students = [], academicYear = '2026-2027', actor, mode = 'demo') {
  const ym = getLocalMonthStr();
  const assigned = students.filter((s) => (route.assignedStudentIds || []).includes(s.id) && !s.isArchived);
  let count = 0;
  for (const stu of assigned) {
    await createInvoice(schoolId, {
      studentId: stu.id,
      studentNameSnapshot: stu.fullName,
      studentCodeSnapshot: stu.studentCode,
      gradeSnapshot: stu.grade,
      campusId: stu.campusId,
      academicYear,
      monthLabel: ym,
      category: 'Bus / Ferry Fee',
      currency: 'MMK',
      exchangeRateLocked: 4500,
      originalAmount: route.monthlyFeeMMK,
      discountMMK: 0,
      dueDate: `${ym}-10`
    }, actor, mode);
    count += 1;
  }
  return count;
}

// ================= 3. GUARDIAN QR/PIN GATE PASS =================
export async function issueGuardianGatePass(schoolId, payload, actor, mode = 'demo') {
  const passCode = generateSafeCode('PASS');
  const pinCode = String(Math.floor(100000 + Math.random() * 900000));
  const record = {
    id: passCode,
    passCode,
    pinCode,
    studentId: payload.studentId,
    studentName: payload.studentName,
    grade: payload.grade,
    campusId: payload.campusId || 'campus_ygn',
    guardianName: normalizeMyanmarText(payload.guardianName),
    relation: payload.relation || 'Authorized Guardian',
    guardianPhone: payload.guardianPhone || '',
    validDate: payload.validDate || getLocalDateStr(),
    note: payload.note || '',
    photoBlobId: payload.photoBlobId || null,
    status: 'active',
    issuedBy: actor?.fullName || 'Parent',
    verifiedBy: '',
    verifiedAt: '',
    createdAt: new Date().toISOString()
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'gate_passes', passCode), { ...record, createdAtServer: serverTimestamp() });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.gatePasses = bucket.gatePasses || [];
    bucket.gatePasses.unshift(record);
    saveDemoDB(state);
  }
  await pushNotification(schoolId, {
    title: `🔐 Gate Pass အသစ်ထုတ်ထားပါသည် (${record.studentName})`,
    body: `လာကြိုမည့်သူ: ${record.guardianName} (${record.relation}) • PIN: ${pinCode} • Date: ${record.validDate}`,
    targetRoles: ['owner', 'operator', 'teacher']
  }, mode);
  await appendAuditLog(schoolId, {
    action: 'GATE_PASS_ISSUED',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `Issued ${passCode} (PIN ${pinCode}) for ${record.studentName} -> ${record.guardianName}`
  }, mode);
  return record;
}

export async function verifyAndUseGatePass(schoolId, pass, decision = 'use', actor, mode = 'demo') {
  const nowIso = new Date().toISOString();
  const nextStatus = decision === 'use' ? 'used' : 'revoked';
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await updateDoc(doc(db, 'schools', schoolId, 'gate_passes', pass.id), {
      status: nextStatus,
      verifiedBy: actor?.fullName || 'Gate Staff',
      verifiedAt: nowIso
    });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    const p = (bucket.gatePasses || []).find((x) => x.id === pass.id);
    if (p) {
      p.status = nextStatus;
      p.verifiedBy = actor?.fullName || 'Gate Staff';
      p.verifiedAt = nowIso;
      saveDemoDB(state);
    }
  }
  if (decision === 'use') {
    const today = getLocalDateStr();
    const nowTime = getLocalTimeStr();
    const attId = `att_${today}_${pass.studentId}`;
    let existingAtt = {};
    if (mode === 'live' && isFirebaseConfigured() && db) {
      try {
        const snap = await getDoc(doc(db, 'schools', schoolId, 'attendance', attId));
        if (snap.exists()) existingAtt = snap.data();
      } catch {}
    } else {
      const state = loadDemoDB();
      existingAtt = (ensureSchoolBucket(state, schoolId).attendance || []).find((a) => a.id === attId) || {};
    }
    await markAttendanceRecord(schoolId, {
      ...existingAtt,
      id: attId,
      studentId: pass.studentId,
      studentName: existingAtt.studentName || pass.studentName,
      studentCode: existingAtt.studentCode || pass.studentCode || '',
      grade: existingAtt.grade || pass.grade,
      campusId: existingAtt.campusId || pass.campusId,
      date: today,
      status: existingAtt.status || 'present',
      pickUpConfirmedByTeacher: true,
      pickUpTeacherTime: nowTime,
      pickUpConfirmedByParent: true,
      pickUpParentTime: existingAtt.pickUpParentTime || nowTime,
      releasedViaPass: pass.passCode,
      releasedToGuardian: pass.guardianName
    }, actor, mode);
    await pushNotification(schoolId, {
      title: `✅ ကလေးလွှဲပြောင်းအတည်ပြုပြီး (${pass.studentName})`,
      body: `${pass.guardianName} (PIN ${pass.pinCode}) ထံသို့ ${actor?.fullName} မှ စစ်ဆေးလွှဲပေးပြီးပါပြီ။`,
      targetRoles: ['parent', 'owner', 'operator']
    }, mode);
  }
  await appendAuditLog(schoolId, {
    action: decision === 'use' ? 'GATE_PASS_VERIFIED_RELEASE' : 'GATE_PASS_REVOKED',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `${pass.passCode} for ${pass.studentName} (${pass.guardianName}) -> ${nextStatus}`
  }, mode);
}

// ================= 4. CANTEEN WALLET & ALLERGY GUARD =================
export async function topUpCanteenWallet(schoolId, { student, amountMMK, method = 'KBZPay (KPay)', last5Digits = '', note = '', dailyLimitMMK }, actor, mode = 'demo') {
  const amt = safeInt(amountMMK, 0);
  const txnId = generateSafeCode('CTX');
  const nowIso = new Date().toISOString();
  const txn = {
    id: txnId,
    studentId: student.id,
    studentName: student.fullName,
    campusId: student.campusId,
    type: 'topup',
    amountMMK: amt,
    method,
    last5Digits: String(last5Digits || '').trim().slice(-5),
    note: note || 'Canteen Wallet Top-up',
    status: 'verified',
    createdAt: nowIso
  };
  const ledId = generateSafeCode('LED');
  const ledgerEntry = {
    id: ledId,
    entryNo: ledId,
    campusId: student.campusId,
    type: 'income',
    category: 'Canteen Wallet Top-up',
    description: `${student.fullName} — ${method}${txn.last5Digits ? ` (Ref *****${txn.last5Digits})` : ''}`,
    amountMMK: amt,
    method,
    refId: txnId,
    actorName: actor?.fullName || 'Staff',
    createdAt: nowIso
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await runTransaction(db, async (tx) => {
      const wRef = doc(db, 'schools', schoolId, 'canteen_wallets', student.id);
      const wSnap = await tx.get(wRef);
      const prevBal = wSnap.exists() ? safeInt(wSnap.data().balanceMMK) : 0;
      const prevLim = wSnap.exists() ? safeInt(wSnap.data().dailyLimitMMK, 10000) : 10000;
      const prevSpent = wSnap.exists() ? safeInt(wSnap.data().spentTodayMMK) : 0;
      const prevDate = wSnap.exists() ? (wSnap.data().lastSpendDate || '') : '';
      tx.set(doc(db, 'schools', schoolId, 'canteen_txns', txnId), { ...txn, createdAtServer: serverTimestamp() });
      tx.set(doc(db, 'schools', schoolId, 'ledger', ledId), { ...ledgerEntry, createdAtServer: serverTimestamp() });
      tx.set(wRef, {
        studentId: student.id,
        studentName: student.fullName,
        studentCode: student.studentCode,
        campusId: student.campusId,
        balanceMMK: prevBal + amt,
        dailyLimitMMK: dailyLimitMMK ? safeInt(dailyLimitMMK) : prevLim,
        spentTodayMMK: prevSpent,
        lastSpendDate: prevDate,
        updatedAtServer: serverTimestamp()
      }, { merge: true });
    });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.canteenTxns = bucket.canteenTxns || [];
    bucket.canteenTxns.unshift(txn);
    bucket.ledger = bucket.ledger || [];
    bucket.ledger.unshift(ledgerEntry);
    bucket.canteenWallets = bucket.canteenWallets || [];
    let w = bucket.canteenWallets.find((x) => x.studentId === student.id);
    if (!w) {
      w = { studentId: student.id, studentName: student.fullName, studentCode: student.studentCode, campusId: student.campusId, balanceMMK: 0, dailyLimitMMK: 10000, spentTodayMMK: 0, lastSpendDate: nowIso.slice(0, 10) };
      bucket.canteenWallets.push(w);
    }
    w.balanceMMK = safeInt(w.balanceMMK) + amt;
    if (dailyLimitMMK) w.dailyLimitMMK = safeInt(dailyLimitMMK);
    saveDemoDB(state);
  }
  await appendAuditLog(schoolId, {
    action: 'CANTEEN_WALLET_TOPUP',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `Top-up +${amt.toLocaleString()} MMK for ${student.fullName} (${method})`
  }, mode);
  return txn;
}

export async function updateCanteenDailyLimit(schoolId, student, newLimitMMK, mode = 'demo') {
  const limitVal = safeInt(newLimitMMK, 10000);
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'canteen_wallets', student.id), {
      studentId: student.id,
      studentName: student.fullName,
      studentCode: student.studentCode,
      campusId: student.campusId,
      dailyLimitMMK: limitVal
    }, { merge: true });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    let w = (bucket.canteenWallets || []).find((x) => x.studentId === student.id);
    if (w) w.dailyLimitMMK = limitVal;
    else {
      bucket.canteenWallets.push({
        studentId: student.id, studentName: student.fullName, studentCode: student.studentCode,
        campusId: student.campusId, balanceMMK: 0, dailyLimitMMK: limitVal, spentTodayMMK: 0, lastSpendDate: getLocalDateStr()
      });
    }
    saveDemoDB(state);
  }
}

export async function chargeCanteenPurchase(schoolId, { student, items, totalMMK }, actor, mode = 'demo') {
  const amt = safeInt(totalMMK, 0);
  const txnId = generateSafeCode('CTX');
  const nowIso = new Date().toISOString();
  const today = getLocalDateStr();
  const desc = items.map((i) => `${i.name} ×${i.qty}`).join(', ');
  const txn = {
    id: txnId,
    studentId: student.id,
    studentName: student.fullName,
    campusId: student.campusId,
    type: 'spend',
    amountMMK: amt,
    method: 'Canteen Wallet',
    note: desc,
    status: 'verified',
    createdAt: nowIso
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await runTransaction(db, async (tx) => {
      const wRef = doc(db, 'schools', schoolId, 'canteen_wallets', student.id);
      const wSnap = await tx.get(wRef);
      const wData = wSnap.exists() ? wSnap.data() : { balanceMMK: 0, dailyLimitMMK: 10000, spentTodayMMK: 0, lastSpendDate: '' };
      const isNewDay = wData.lastSpendDate !== today;
      const prevSpent = isNewDay ? 0 : safeInt(wData.spentTodayMMK);
      const nextBalance = safeInt(wData.balanceMMK) - amt;
      if (nextBalance < 0) throw new Error('Wallet လက်ကျန်ငွေ မလုံလောက်ပါ — Top-up အရင်ဖြည့်ပါ။');
      if (prevSpent + amt > safeInt(wData.dailyLimitMMK, 10000)) {
        throw new Error(`ယနေ့သုံးစွဲခွင့် ကန့်သတ်ချက် (${safeInt(wData.dailyLimitMMK, 10000).toLocaleString()} MMK) ကျော်နေပါသည်။`);
      }
      tx.set(doc(db, 'schools', schoolId, 'canteen_txns', txnId), { ...txn, createdAtServer: serverTimestamp() });
      tx.set(wRef, {
        studentId: student.id,
        studentName: student.fullName,
        studentCode: student.studentCode,
        campusId: student.campusId,
        balanceMMK: nextBalance,
        dailyLimitMMK: safeInt(wData.dailyLimitMMK, 10000),
        spentTodayMMK: prevSpent + amt,
        lastSpendDate: today,
        updatedAtServer: serverTimestamp()
      }, { merge: true });
    });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.canteenTxns = bucket.canteenTxns || [];
    bucket.canteenTxns.unshift(txn);
    const w = (bucket.canteenWallets || []).find((x) => x.studentId === student.id);
    if (w) {
      const resetToday = w.lastSpendDate !== today;
      w.balanceMMK = Math.max(0, safeInt(w.balanceMMK) - amt);
      w.spentTodayMMK = (resetToday ? 0 : safeInt(w.spentTodayMMK)) + amt;
      w.lastSpendDate = today;
    }
    saveDemoDB(state);
  }
  return txn;
}

// ================= 5. BARCODE LIBRARY & TEXTBOOK LENDING =================
export async function upsertLibraryBook(schoolId, bookData, actor, mode = 'demo') {
  const id = bookData.id || generateSafeCode('LIB');
  const totalCopies = safeInt(bookData.totalCopies, 1);
  const record = {
    id,
    barcode: String(bookData.barcode || id).trim().toUpperCase(),
    title: normalizeMyanmarText(bookData.title),
    author: normalizeMyanmarText(bookData.author || ''),
    category: bookData.category || 'General',
    campusId: bookData.campusId || 'campus_ygn',
    totalCopies,
    availableCopies: bookData.availableCopies !== undefined ? safeInt(bookData.availableCopies, totalCopies) : totalCopies,
    isArchived: false,
    createdAt: bookData.createdAt || new Date().toISOString()
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'library_books', id), { ...record, updatedAtServer: serverTimestamp() }, { merge: true });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.libraryBooks = bucket.libraryBooks || [];
    const idx = bucket.libraryBooks.findIndex((b) => b.id === id);
    if (idx >= 0) bucket.libraryBooks[idx] = record;
    else bucket.libraryBooks.unshift(record);
    saveDemoDB(state);
  }
  return record;
}

export async function borrowLibraryBook(schoolId, { book, student, loanDays = 7 }, actor, mode = 'demo') {
  const id = generateSafeCode('LOAN');
  const today = new Date();
  const due = new Date(today);
  due.setDate(due.getDate() + safeInt(loanDays, 7));
  const loan = {
    id,
    bookId: book.id,
    bookBarcode: book.barcode,
    bookTitle: book.title,
    studentId: student.id,
    studentCode: student.studentCode,
    studentName: student.fullName,
    campusId: student.campusId,
    borrowedAt: getLocalDateStr(today),
    dueDate: getLocalDateStr(due),
    returnedAt: '',
    fineMMK: 0,
    status: 'borrowed'
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await runTransaction(db, async (tx) => {
      const bRef = doc(db, 'schools', schoolId, 'library_books', book.id);
      const bSnap = await tx.get(bRef);
      if (!bSnap.exists()) throw new Error('စာအုပ်မှတ်တမ်း မတွေ့ရှိပါ။');
      const avail = safeInt(bSnap.data().availableCopies, 0);
      if (avail <= 0) throw new Error('ဤစာအုပ် လက်ကျန်မရှိတော့ပါ။');
      tx.set(doc(db, 'schools', schoolId, 'library_loans', id), { ...loan, createdAtServer: serverTimestamp() });
      tx.update(bRef, { availableCopies: avail - 1 });
    });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.libraryLoans = bucket.libraryLoans || [];
    bucket.libraryLoans.unshift(loan);
    const bk = (bucket.libraryBooks || []).find((b) => b.id === book.id);
    if (bk) bk.availableCopies = Math.max(0, safeInt(bk.availableCopies) - 1);
    saveDemoDB(state);
  }
  await appendAuditLog(schoolId, {
    action: 'LIBRARY_BOOK_BORROWED',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `${student.fullName} borrowed "${book.title}" (${book.barcode}) — Due ${loan.dueDate}`
  }, mode);
  return loan;
}

export async function returnLibraryBook(schoolId, { loan, fineMMK = 0, recordFineToLedger = true }, actor, mode = 'demo') {
  const today = getLocalDateStr();
  const fine = safeInt(fineMMK, 0);
  const nowIso = new Date().toISOString();
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await runTransaction(db, async (tx) => {
      const lRef = doc(db, 'schools', schoolId, 'library_loans', loan.id);
      const bRef = doc(db, 'schools', schoolId, 'library_books', loan.bookId);
      const [lSnap, bSnap] = await Promise.all([tx.get(lRef), tx.get(bRef)]);
      if (!lSnap.exists()) throw new Error('ငှားရမ်းမှတ်တမ်း မတွေ့ရှိပါ။');
      if (lSnap.data().status === 'returned') throw new Error('ဤစာအုပ်ကို ပြန်အပ်လက်ခံပြီးသား ဖြစ်နေပါသည်။');
      tx.update(lRef, { status: 'returned', returnedAt: today, fineMMK: fine });
      if (bSnap.exists()) {
        const avail = safeInt(bSnap.data().availableCopies, 0);
        const total = safeInt(bSnap.data().totalCopies, avail + 1);
        tx.update(bRef, { availableCopies: Math.min(total, avail + 1) });
      }
      if (fine > 0 && recordFineToLedger) {
        const ledId = generateSafeCode('LED');
        tx.set(doc(db, 'schools', schoolId, 'ledger', ledId), {
          id: ledId, entryNo: ledId, campusId: loan.campusId, type: 'income', category: 'Library Overdue Fine',
          description: `${loan.studentName} — "${loan.bookTitle}"`, amountMMK: fine, method: 'Cash', refId: loan.id,
          actorName: actor?.fullName || 'Librarian', createdAt: nowIso, createdAtServer: serverTimestamp()
        });
      }
    });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    const ln = (bucket.libraryLoans || []).find((x) => x.id === loan.id);
    if (ln) { ln.status = 'returned'; ln.returnedAt = today; ln.fineMMK = fine; }
    const bk = (bucket.libraryBooks || []).find((x) => x.id === loan.bookId);
    if (bk) bk.availableCopies = Math.min(safeInt(bk.totalCopies), safeInt(bk.availableCopies) + 1);
    if (fine > 0 && recordFineToLedger) {
      const ledId = generateSafeCode('LED');
      bucket.ledger.unshift({
        id: ledId, entryNo: ledId, campusId: loan.campusId, type: 'income', category: 'Library Overdue Fine',
        description: `${loan.studentName} — "${loan.bookTitle}"`, amountMMK: fine, method: 'Cash', refId: loan.id,
        actorName: actor?.fullName || 'Librarian', createdAt: nowIso
      });
    }
    saveDemoDB(state);
  }
}

// ================= 6. SMART TIMETABLE, HOMEWORK & PTC =================
export async function upsertTimetableSlot(schoolId, slotData, mode = 'demo') {
  const id = slotData.id || generateSafeCode('TT');
  const record = {
    id,
    campusId: slotData.campusId || 'campus_ygn',
    grade: slotData.grade || 'Grade 3',
    day: slotData.day || 'Mon',
    period: slotData.period || 'P1 (08:30-09:15)',
    subject: normalizeMyanmarText(slotData.subject),
    teacherId: slotData.teacherId || '',
    teacherName: normalizeMyanmarText(slotData.teacherName || ''),
    room: slotData.room || '',
    substituteTeacherName: normalizeMyanmarText(slotData.substituteTeacherName || '')
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'timetable', id), { ...record, updatedAtServer: serverTimestamp() }, { merge: true });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.timetable = bucket.timetable || [];
    const idx = bucket.timetable.findIndex((t) => t.id === id);
    if (idx >= 0) bucket.timetable[idx] = record;
    else bucket.timetable.push(record);
    saveDemoDB(state);
  }
  return record;
}

export async function createHomeworkItem(schoolId, hwData, actor, mode = 'demo') {
  const id = generateSafeCode('HW');
  const record = {
    id,
    campusId: hwData.campusId || 'campus_ygn',
    grade: hwData.grade || 'Grade 3',
    subject: normalizeMyanmarText(hwData.subject),
    title: normalizeMyanmarText(hwData.title),
    description: normalizeMyanmarText(hwData.description || ''),
    dueDate: hwData.dueDate || getLocalDateStr(),
    teacherName: actor?.fullName || 'Teacher',
    completedByStudentIds: [],
    createdAt: new Date().toISOString()
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'homeworks', id), { ...record, createdAtServer: serverTimestamp() });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.homeworks = bucket.homeworks || [];
    bucket.homeworks.unshift(record);
    saveDemoDB(state);
  }
  await pushNotification(schoolId, {
    title: `📚 အိမ်စာအသစ် (${record.grade} — ${record.subject})`,
    body: `${record.title} • တင်ရမည့်ရက်: ${record.dueDate}`,
    targetRoles: ['parent']
  }, mode);
  return record;
}

export async function toggleHomeworkCompletion(schoolId, hw, studentId, mode = 'demo') {
  const cur = new Set(hw.completedByStudentIds || []);
  if (cur.has(studentId)) cur.delete(studentId);
  else cur.add(studentId);
  const nextArr = Array.from(cur);
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await updateDoc(doc(db, 'schools', schoolId, 'homeworks', hw.id), { completedByStudentIds: nextArr });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    const target = (bucket.homeworks || []).find((x) => x.id === hw.id);
    if (target) { target.completedByStudentIds = nextArr; saveDemoDB(state); }
  }
}

export async function createPtcSlot(schoolId, slotData, mode = 'demo') {
  const id = generateSafeCode('PTC');
  const record = {
    id,
    campusId: slotData.campusId || 'campus_ygn',
    teacherName: normalizeMyanmarText(slotData.teacherName),
    grade: slotData.grade || 'Grade 3',
    date: slotData.date,
    timeSlot: slotData.timeSlot,
    status: 'available',
    bookedByParent: '',
    studentName: ''
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'ptc_slots', id), { ...record, createdAtServer: serverTimestamp() });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.ptcSlots = bucket.ptcSlots || [];
    bucket.ptcSlots.push(record);
    saveDemoDB(state);
  }
  return record;
}

export async function bookPtcSlot(schoolId, slot, { parentName, studentName }, mode = 'demo') {
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await updateDoc(doc(db, 'schools', schoolId, 'ptc_slots', slot.id), { status: 'booked', bookedByParent: parentName, studentName });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    const target = (bucket.ptcSlots || []).find((x) => x.id === slot.id);
    if (target && target.status === 'available') {
      target.status = 'booked';
      target.bookedByParent = parentName;
      target.studentName = studentName;
      saveDemoDB(state);
    }
  }
  await pushNotification(schoolId, {
    title: `🗓️ PTC Booking အတည်ပြုပြီး (${slot.date} ${slot.timeSlot})`,
    body: `${parentName} (${studentName}) မှ ${slot.teacherName} နှင့် တွေ့ဆုံရန် Booking ယူပြီးပါပြီ။`,
    targetRoles: ['teacher', 'owner', 'operator', 'parent']
  }, mode);
}

// ================= CANTEEN MENU CRUD & OPTIONAL DAILY MENU BOARD =================
export async function upsertCanteenMenuItem(schoolId, itemData, actor, mode = 'demo') {
  const id = itemData.id || generateSafeCode('CM');
  const record = {
    id,
    name: normalizeMyanmarText(itemData.name),
    category: itemData.category || 'Lunch',
    priceMMK: safeInt(itemData.priceMMK, 2000),
    allergens: Array.isArray(itemData.allergens)
      ? itemData.allergens
      : String(itemData.allergens || '').split(',').map((s) => s.trim()).filter(Boolean),
    available: itemData.available !== false,
    isDailySpecial: Boolean(itemData.isDailySpecial),
    note: normalizeMyanmarText(itemData.note || ''),
    isArchived: Boolean(itemData.isArchived),
    updatedAt: new Date().toISOString()
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'canteen_menu', id), {
      ...record,
      updatedAtServer: serverTimestamp()
    }, { merge: true });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.canteenMenu = bucket.canteenMenu || [];
    const idx = bucket.canteenMenu.findIndex((x) => x.id === id);
    if (idx >= 0) bucket.canteenMenu[idx] = record;
    else bucket.canteenMenu.unshift(record);
    saveDemoDB(state);
  }
  await appendAuditLog(schoolId, {
    action: itemData.id ? 'CANTEEN_ITEM_UPDATED' : 'CANTEEN_ITEM_ADDED',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `${record.name} (${record.priceMMK.toLocaleString()} MMK)`
  }, mode);
  return record;
}

export async function deleteCanteenMenuItem(schoolId, itemId, actor, mode = 'demo') {
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await updateDoc(doc(db, 'schools', schoolId, 'canteen_menu', itemId), {
      isArchived: true,
      updatedAtServer: serverTimestamp()
    });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    const target = (bucket.canteenMenu || []).find((x) => x.id === itemId);
    if (target) target.isArchived = true;
    saveDemoDB(state);
  }
  await appendAuditLog(schoolId, {
    action: 'CANTEEN_ITEM_ARCHIVED',
    actorName: actor?.fullName,
    actorRole: actor?.role,
    summary: `Archived canteen menu item ${itemId}`
  }, mode);
}

export async function publishDailyCanteenMenu(schoolId, payload, actor, mode = 'demo') {
  const dateStr = payload.date || getLocalDateStr();
  const record = {
    id: dateStr,
    date: dateStr,
    published: Boolean(payload.published),
    note: normalizeMyanmarText(payload.note || ''),
    itemIds: Array.isArray(payload.itemIds) ? payload.itemIds : [],
    itemsSnapshot: Array.isArray(payload.itemsSnapshot) ? payload.itemsSnapshot : [],
    updatedBy: actor?.fullName || 'Canteen Staff',
    updatedAt: new Date().toISOString()
  };
  if (mode === 'live' && isFirebaseConfigured() && db) {
    await setDoc(doc(db, 'schools', schoolId, 'daily_menus', dateStr), {
      ...record,
      updatedAtServer: serverTimestamp()
    }, { merge: true });
  } else {
    const state = loadDemoDB();
    const bucket = ensureSchoolBucket(state, schoolId);
    bucket.dailyMenus = bucket.dailyMenus || [];
    const idx = bucket.dailyMenus.findIndex((x) => x.id === dateStr || x.date === dateStr);
    if (idx >= 0) bucket.dailyMenus[idx] = record;
    else bucket.dailyMenus.unshift(record);
    saveDemoDB(state);
  }
  if (record.published && payload.notifyParents) {
    await pushNotification(schoolId, {
      title: `🍱 ယနေ့ ကန်တင်း နေ့စဉ်မီနူး (${dateStr})`,
      body: record.note || `ယနေ့ ရရှိနိုင်သော အစားအသောက် ${record.itemsSnapshot.length} မျိုး တင်ထားပါသည်`,
      targetRoles: ['parent', 'teacher']
    }, mode);
  }
  return record;
}
