import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeContract,
  compareContractVersions,
  compareTwoOffers,
  formatMarkdownReport,
  formatMessagePack,
  formatRevisionEmail,
  simulateAcceptance,
} from './analyzer.js';
import {
  computeDocumentKey,
  loadChecklistNotes,
  loadDocumentDecisions,
  saveChecklistNote,
  saveDocumentDecisions,
  summarizeDecisions,
} from '../utils/decisionStorage.js';
import {
  applyRedLinesToFindings,
  createCustomRedLine,
  loadRedLineRules,
} from '../utils/redLineRules.js';
import {
  calculateCancellationWindow,
  generateIcsContent,
  parseTurkishDate,
} from './icsGenerator.js';
import { validateRulePackJson, exportRulePackJson, BUILTIN_RULE_PACK } from './rulePack.js';
import {
  DEFAULT_THEME,
  THEME_PRESETS,
  exportThemeJson,
  importThemeJson,
  normalizeThemeConfig,
  switchThemeMode,
} from '../utils/themeEngine.js';
import {
  createVaultEntry,
  decryptVaultBackup,
  disablePinLock,
  enablePinLock,
  encryptVaultBackup,
  summarizeVaultCommitments,
  verifyPinLock,
} from '../utils/vaultStorage.js';
import {
  FAMILY_REDLINE_PRESETS,
  applyFamilyRedLinePreset,
  exportRedLinesJson,
  importRedLinesJson,
} from '../utils/redLineRules.js';
import { redactSensitiveText } from '../utils/redaction.js';
import { buildPriorityMatrix } from './forensics.js';
import {
  compareCashVsInstallment,
  simulateEarlyExit,
  simulateInflationStress,
} from './financeSim.js';
import { DOMAIN_PROFILES } from './domainProfiles.js';
import { PRIMARY_SCENARIOS, EXTRA_SCENARIOS } from '../data/scenarios.js';

test('1. Temiz / Dengeli Sözleşme -> 0 Kırmızı, 0 Sarı, Düşük Risk ve 0/100 Tuzak Skoru', () => {
  const cleanScenario = EXTRA_SCENARIOS.find((s) => s.id === 'clean');
  const res = analyzeContract(cleanScenario.text);

  assert.equal(res.redCount, 0);
  assert.equal(res.yellowCount, 0);
  assert.equal(res.findings.length, 0);
  assert.equal(res.overallRisk, 'low');
  assert.equal(res.trapScore.score, 0);
  assert.equal(res.trapScore.label, 'Güvenli');
  assert.equal(res.questions.length, 0);
  assert.ok(res.protectiveClauses.length >= 5);
});

test('2. Düz Paragraf Abonelik Testi -> 4 Risk Kategorisi Yakalanır, Şifreli Saklama Kırmızı Olmaz', () => {
  const plainParagraph =
    'Aylık 450 TL 12 ay taahhütlü aboneliğinizde firma ücretleri haber vermeden güncelleme hakkını saklı tutar; erken iptalde kalan ayların yarısı kadar cayma bedeli yansıtılır. Bitişten 15 gün önce iptal talebi iletmezseniz paketiniz kendiliğinden 1 yıl daha uzar. Kişisel verileriniz pazarlama amacıyla iş ortaklarıyla paylaşılır; ancak hesap şifreleriniz şifreli saklanır.';

  const res = analyzeContract(plainParagraph);
  const categories = new Set(res.findings.map((f) => f.category));

  assert.ok(categories.has('unilateral'));
  assert.ok(categories.has('penalty'));
  assert.ok(categories.has('renewal'));
  assert.ok(categories.has('privacy'));
  assert.ok(res.trapScore.score >= 40);
  assert.equal(res.trapScore.label, 'Yüksek Risk');

  const passwordRisk = res.findings.find((f) =>
    f.originalSentence.toLocaleLowerCase('tr-TR').includes('şifreli saklanır')
  );
  assert.equal(passwordRisk, undefined);

  const passwordProtective = res.protectiveClauses.find((p) =>
    p.originalSentence.toLocaleLowerCase('tr-TR').includes('şifreli saklanır')
  );
  assert.ok(passwordProtective);
});

test('3. Karışık / İstisnalı Madde -> Yalnızca "ancak" Sonrası Riskli Yan Hüküm İşaretlenir', () => {
  const mixedClause =
    'Aylık 1.000 TL abonelik iptalinde cayma bedeli uygulanmaz; ancak 12 aylık taahhüt bitmeden çıkılırsa kalan ayların tamamı tahsil edilir.';

  const res = analyzeContract(mixedClause);
  assert.equal(res.redCount, 1);
  assert.equal(res.yellowCount, 0);
  assert.ok(res.findings[0].originalSentence.toLocaleLowerCase('tr-TR').startsWith('ancak'));
  assert.equal(res.findings[0].lineNumber, 1);
});

test('4. Şüpheli İfade Dedektifi ("Muallak Dil") ve Satır Numarası (Evidence Linker)', () => {
  const text = [
    'Madde 1 - Teslimat makul süre içinde yapılır.',
    'Madde 2 - İade talepleri şirket takdirinde değerlendirilir ve önceden haber verilmeksizin değiştirilebilir.',
  ].join('\n');

  const res = analyzeContract(text);
  assert.ok(res.vagueExpressions.length >= 3);
  const line1 = res.vagueExpressions.find((v) => v.phrase.toLowerCase().includes('makul süre'));
  const line2 = res.vagueExpressions.find((v) => v.phrase.toLowerCase().includes('şirket takdirinde'));
  assert.equal(line1?.lineNumber, 1);
  assert.equal(line2?.lineNumber, 2);
});

test('5. Mobil Gizlilik Madde 3 (Ücret Sapması Yok) + Çerez/İzin + KVKK + Hukuki Uyarı', () => {
  const privacyScenario = PRIMARY_SCENARIOS.find((s) => s.id === 'privacy');
  const res = analyzeContract(privacyScenario.text);

  const mad3 = res.findings.find((f) => f.category === 'unilateral');
  assert.ok(mad3);
  assert.ok(!/(ücret|fiyat|zam|kira)/i.test(mad3.plainTurkish));
  assert.ok(!/(ücret|fiyat|zam|kira)/i.test(mad3.consequence));
  assert.ok(mad3.suggestedQuestion && mad3.suggestedQuestion.length > 15);
  assert.ok(mad3.counterProposal && mad3.counterProposal.length > 20);

  assert.equal(res.permissionMatrix?.length, 4);
  assert.ok(res.cookiePrivacyBreakdown.hasDataSignals);
  assert.ok(res.cookiePrivacyBreakdown.collected.length >= 2);

  const email = formatRevisionEmail(res, 'email');
  assert.ok(email.includes('KVKK'));
  assert.match(email, /hukuki danışmanlık değildir; avukatın yerini almaz\./i);

  const wa = formatRevisionEmail(res, 'whatsapp');
  assert.match(wa, /hukuki danışmanlık değildir; avukatın yerini almaz\./i);
});

test('6. Sertleşme Farkı (Diff) & Karşılaştırmalı Teklif Kartı & Kabul Simülatörü', () => {
  const oldVer =
    'İşbu sözleşme 01.02.2026 tarihinde başlar, 6 ay sürelidir. Aylık 1.000 TL abonelikte cayma bedeli uygulanmaz.';
  const newVer =
    'İşbu sözleşme 01.02.2026 tarihinde başlar, 12 ay taahhüt sürelidir. Aylık 1.500 TL abonelikte ücretler haber vermeden güncellenir. Erken iptalde kalan ayların yarısı kadar cayma bedeli yansıtılır ve 30 gün önce yazılı bildirim yapılmazsa 1 yıl daha kendiliğinden uzar.';

  const diff = compareContractVersions(oldVer, newVer);
  assert.ok(diff.scoreDelta > 0);
  assert.ok(diff.redDelta >= 2);
  assert.ok(diff.hardeningCounts.ucretCezaArtiran >= 1);
  assert.ok(diff.hardeningCounts.sureUzatan >= 1);
  assert.ok(diff.numericShifts.length >= 2);

  const offers = compareTwoOffers(oldVer, newVer, 'Eski Teklif', 'Yeni Teklif');
  assert.equal(offers.recommended, 'A');
  assert.ok(offers.scoreDiff > 0);

  const sim = simulateAcceptance(analyzeContract(newVer));
  assert.equal(sim.length, 3);
  assert.equal(sim[0].stage, '1. Ay');
  assert.equal(sim[1].stage, '6. Ay');
  assert.equal(sim[2].stage, 'Çıkış / İptal');
});

test('7. İptal & Cayma Penceresi Hesaplayıcı ve .ics Takvim Üretimi', () => {
  const parsed = parseTurkishDate('01.02.2026');
  assert.ok(parsed instanceof Date);

  const win = calculateCancellationWindow({
    startDateStr: '01.02.2026',
    commitmentMonths: 12,
    noticeDays: 30,
    contractTypeId: 'rent',
  });
  assert.equal(win.startDateFormatted, '01.02.2026');
  assert.equal(win.endDateFormatted, '01.02.2027');
  assert.equal(win.lastCancelDateFormatted, '02.01.2027');

  const ics = generateIcsContent({
    title: 'Kira İptal Hatırlatıcısı',
    deadlineDate: win.lastCancelDate,
    description: 'Noter ile 30 gün önce bildirim yapılmalı.',
  });
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20270102'));
  assert.ok(ics.includes('TRIGGER:-P3D'));
  assert.ok(ics.includes('END:VCALENDAR'));
});

test('8. Tema Motoru: Siyah/Beyaz Geçişi, Normalizasyon ve JSON İçe/Dışa Aktarma', () => {
  const light = switchThemeMode(DEFAULT_THEME, 'light');
  assert.equal(light.mode, 'light');
  assert.equal(light.bg, THEME_PRESETS.paperReader.bg);

  const clamped = normalizeThemeConfig({
    mode: 'dark',
    fontScale: 220, // %125'e kırpılmalı
    bg: 'not-a-hex',
    radius: 'invalid',
  });
  assert.equal(clamped.fontScale, 125);
  assert.equal(clamped.bg, DEFAULT_THEME.bg);
  assert.equal(clamped.radius, 'md');

  const json = exportThemeJson(THEME_PRESETS.highContrast);
  const imported = importThemeJson(json);
  assert.equal(imported.ok, true);
  assert.equal(imported.theme.accent, THEME_PRESETS.highContrast.accent);

  const bad = importThemeJson('{invalid json');
  assert.equal(bad.ok, false);
});

test('9. Çevrimdışı Kural Paketi Doğrulama & Özel Kural Eşleştirme + Yerel PIN Kilidi', async () => {
  const exported = exportRulePackJson({
    ...BUILTIN_RULE_PACK,
    version: '2.6.0-custom',
    customRiskKeywords: [
      {
        phrase: 'yıllık bakım haracı',
        category: 'penalty',
        severity: 'high',
        explanation: 'Özel kural: Yıllık bakım haracı gizli ek maliyet oluşturur.',
      },
    ],
  });

  const validated = validateRulePackJson(exported);
  assert.equal(validated.ok, true);
  assert.equal(validated.rulePack.customRiskKeywords.length, 1);

  const res = analyzeContract(
    'Üye her yıl ek olarak yıllık bakım haracı ödemeyi şimdiden kabul eder.',
    validated.rulePack
  );
  assert.equal(res.redCount, 1);
  assert.ok(res.findings[0].plainTurkish.includes('Özel kural'));

  // Mock localStorage ile SHA-256 PIN Kilidi testi
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };

  const setRes = await enablePinLock('1234', mockStorage);
  assert.equal(setRes.ok, true);
  assert.equal(await verifyPinLock('1234', mockStorage), true);
  assert.equal(await verifyPinLock('9999', mockStorage), false);
  disablePinLock(mockStorage);
  assert.equal(await verifyPinLock('anything', mockStorage), true);
});

test('10. Tüm Hazır Senaryolar Regresyon, LexDetectors Rapor Başlığı ve Markdown Kontrolü', () => {
  for (const sc of [...PRIMARY_SCENARIOS, ...EXTRA_SCENARIOS]) {
    const res = analyzeContract(sc.text);
    assert.equal(res.redCount + res.yellowCount, res.findings.length);
    const md = formatMarkdownReport(res);
    assert.ok(md.includes('LexDetectors'));
    assert.ok(md.includes('Gizli Tuzak Skoru'));
    if (sc.id === 'clean') {
      assert.equal(res.trapScore.score, 0);
      assert.equal(res.overallRisk, 'low');
    } else {
      assert.ok(res.trapScore.score > 0);
    }
  }
});

test('11. 3 Tonlu Karşı Tarafa Mesaj Paketi + Canlı Etki Şeridi', () => {
  const rent = PRIMARY_SCENARIOS.find((s) => s.id === 'rent');
  const res = analyzeContract(rent.text);

  assert.equal(res.impactSummary.year1Total.value, '180.000 TL');
  assert.equal(res.impactSummary.worstCase.value, '45.000 TL + Depozito');
  assert.match(res.impactSummary.trapRatio.value, /^%\d+/);

  const pack = formatMessagePack(res);
  assert.equal(pack.length, 3);
  assert.deepEqual(
    pack.map((p) => p.id),
    ['polite', 'formal', 'notice']
  );
  for (const tone of pack) {
    assert.ok(
      tone.text.includes('Hukuki danışmanlık değildir; avukatın yerini almaz.'),
      `${tone.title} yasal uyarıyı içermeli`
    );
  }
});

test('12. Kişisel Kırmızı Çizgi Kuralları (Öne Çıkarma + Özel Kural) + Karar Etiketleri & Kanıt Notları', () => {
  const rent = PRIMARY_SCENARIOS.find((s) => s.id === 'rent');
  const res = analyzeContract(rent.text);

  const defaultRules = loadRedLineRules(null);
  const customNoter = createCustomRedLine('noter', 'Noter şartı istemiyorum');
  const ordered = applyRedLinesToFindings(res.findings, [...defaultRules, customNoter]);

  // Kırmızı Çizgi ile eşleşen maddeler en üstte sıralanmalı
  assert.equal(ordered[0].isRedLine, true);
  assert.ok(ordered.some((f) => f.matchedRedLines.includes('Noter şartı istemiyorum')));

  // Mock localStorage ile karar etiketleri ve tarih damgalı kanıt notları
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };

  const docKey = computeDocumentKey(rent.text);
  saveDocumentDecisions(docKey, { [ordered[0].id]: 'reject', [ordered[1].id]: 'negotiate' }, mockStorage);
  const loadedDecisions = loadDocumentDecisions(docKey, mockStorage);
  const summary = summarizeDecisions(ordered, loadedDecisions);
  assert.equal(summary.rejectCount, 1);
  assert.equal(summary.negotiateCount, 1);
  assert.equal(summary.status, 'blocked');

  const updatedNotes = saveChecklistNote(docKey, 0, 'Sayaç 14.520 kWh fotoğrafı çekildi', mockStorage);
  assert.ok(updatedNotes[0].savedAt);
  const reloadedNotes = loadChecklistNotes(docKey, mockStorage);
  assert.equal(reloadedNotes[0].text, 'Sayaç 14.520 kWh fotoğrafı çekildi');
});

test('13. Adli Analiz: Çelişkili Süre, Çelişkili Bağlaç, Tanımsız Terimler, Fiil Dengesi ve Gizli Ücretler', () => {
  const telecom = EXTRA_SCENARIOS.find((s) => s.id === 'telecom_bill');
  const res = analyzeContract(telecom.text, undefined, 'billing_cost');

  assert.ok(res.forensics.contradictions.some((c) => c.type === 'duration_conflict'));
  assert.ok(res.forensics.obligationBalance.undefinedTermCount >= 2);
  assert.ok(res.forensics.hiddenFeeSignals.some((s) => s.id === 'sig_setup_fee'));
  assert.ok(res.forensics.hiddenFeeSignals.some((s) => s.id === 'sig_discount_clawback'));

  const opposingText =
    'Üye aboneliği ücretsiz iptal edebilir; ancak ödenen yıllık ücret iade edilmez ve dosya masrafı tahsil edilir.';
  const resOpp = analyzeContract(opposingText, undefined, 'billing_cost');
  assert.ok(resOpp.forensics.contradictions.some((c) => c.type === 'clause_conflict'));
});

test('14. Çok Dilli İngilizce Şartname (TOS) Yakalama + İngilizce Olumsuzluk Koruması', () => {
  const riskyEn =
    'Your subscription will automatically renew each year unless canceled. All payments are non-refundable and subject to liquidated damages. Any dispute requires binding arbitration and you agree to indemnify the company. We may modify these terms at any time in our sole discretion without prior notice and share your personal data with third-party advertisers.';
  const resRisky = analyzeContract(riskyEn, undefined, 'digital_darkpattern');
  const cats = new Set(resRisky.findings.map((f) => f.category));

  assert.ok(cats.has('renewal'));
  assert.ok(cats.has('penalty'));
  assert.ok(cats.has('jurisdiction'));
  assert.ok(cats.has('unilateral'));
  assert.ok(cats.has('privacy'));
  assert.ok(resRisky.trapScore.score >= 60);

  const safeEn =
    'Your plan will not automatically renew and there is no early termination fee. We do not sell your personal data and all subscriptions are fully refundable with no hidden fees.';
  const resSafe = analyzeContract(safeEn, undefined, 'digital_darkpattern');
  assert.equal(resSafe.redCount, 0);
  assert.equal(resSafe.yellowCount, 0);
  assert.equal(resSafe.overallRisk, 'low');
});

test('15. 4 Alan Profili, 3 Kademeli Pazarlık Masası & Madde Önceliklendirme Matrisi', () => {
  assert.equal(DOMAIN_PROFILES.length, 4);

  const workScenario = EXTRA_SCENARIOS.find((s) => s.id === 'work_intern');
  const workRes = analyzeContract(workScenario.text, undefined, 'work_edu');
  assert.equal(workRes.contractType.id, 'work');
  assert.ok(workRes.findings.length >= 3);
  assert.ok(workRes.findings.every((f) => Array.isArray(f.negotiationTiers) && f.negotiationTiers.length === 3));
  assert.ok(
    workRes.findings[0].negotiationTiers.some((t) => t.difficulty === 'Kolay Kabul Edilir')
  );

  const darkScenario = EXTRA_SCENARIOS.find((s) => s.id === 'dark_pattern_saas');
  const darkRes = analyzeContract(darkScenario.text, undefined, 'digital_darkpattern');
  assert.ok(darkRes.findings.some((f) => f.category === 'privacy'));
  assert.ok(darkRes.findings.some((f) => f.category === 'renewal'));
  assert.ok(darkRes.forensics.hiddenFeeSignals.some((s) => s.id === 'sig_prechecked'));
  assert.ok(darkRes.forensics.hiddenFeeSignals.some((s) => s.id === 'sig_trial_charge'));

  // Madde Önceliklendirme Matrisi
  const f0 = workRes.findings[0];
  const f1 = workRes.findings[1];
  const matrix = buildPriorityMatrix(workRes.findings, {
    [f0.id]: 'accept',
    [f1.id]: 'reject',
  });
  assert.equal(matrix[0].findingId, f1.id);
  assert.equal(matrix[0].priorityLevel, 'urgent');
  assert.equal(matrix[matrix.length - 1].findingId, f0.id);
});

test('16. İnteraktif Finans Simülatörü: Enflasyon Stres Testi, Erken Çıkış & Peşin/Taksit', () => {
  const inf = simulateInflationStress(10000, 12);
  assert.equal(inf.scenarios.length, 3);
  assert.equal(inf.scenarios[0].nextMonthly, 12000);
  assert.equal(inf.scenarios[1].nextMonthly, 14000);
  assert.equal(inf.scenarios[2].nextMonthly, 16000);

  const clawback = simulateEarlyExit({
    monthlyAmount: 1000,
    totalMonths: 12,
    exitMonth: 3,
    discountedMonths: 3,
    monthlyDiscount: 300,
    penaltyMode: 'discount_clawback',
  });
  assert.equal(clawback.paidSoFar, 2100);
  assert.equal(clawback.exitPenalty, 900);
  assert.equal(clawback.grandTotalCost, 3000);

  const cmp = compareCashVsInstallment({
    cashPrice: 20000,
    installmentCount: 12,
    monthlyInstallment: 2500,
  });
  assert.equal(cmp.installmentTotal, 30000);
  assert.equal(cmp.extraBurden, 10000);
  assert.equal(cmp.extraPercent, 50);
});

test('17. Sansürlü Paylaşım Modu (TCKN, IBAN, Telefon, E-posta, Adres, İsim Maskeleme)', () => {
  const sensitive = [
    'Kiracı: Ahmet Yılmaz',
    'TCKN: 12345678901',
    'IBAN: TR33 0006 1005 1978 6457 8413 26',
    'Tel: 0532 123 45 67 · E-posta: ahmet.yilmaz@ornek.com',
    'Adres: Atatürk Mahallesi Çiçek Sokak No: 12 Kadıköy',
  ].join('\n');

  const { text: masked, stats } = redactSensitiveText(sensitive);
  assert.ok(!masked.includes('12345678901'));
  assert.ok(!masked.includes('TR33'));
  assert.ok(!masked.includes('0532'));
  assert.ok(!masked.includes('ahmet.yilmaz@ornek.com'));
  assert.ok(!masked.includes('Ahmet Yılmaz'));
  assert.ok(masked.includes('[TCKN ***]'));
  assert.ok(masked.includes('[IBAN ***]'));
  assert.ok(masked.includes('[TELEFON ***]'));
  assert.ok(masked.includes('[E-POSTA ***]'));
  assert.ok(masked.includes('[ADRES ***]'));
  assert.ok(masked.includes('[İSİM ***]'));
  assert.ok(stats.total >= 6);
});

test('18. Aile Kırmızı Çizgi Profilleri, Taahhüt Bütçe Çakışması, AES-GCM Şifreli Yedek ve Disleksi Teması', async () => {
  assert.equal(FAMILY_REDLINE_PRESETS.length, 4);
  const tenantRules = applyFamilyRedLinePreset('tenant', loadRedLineRules(null));
  assert.ok(tenantRules.some((r) => r.keyword === 'depozito' && r.enabled));

  const exportedJson = exportRedLinesJson(tenantRules);
  const imported = importRedLinesJson(exportedJson);
  assert.equal(imported.ok, true);
  assert.ok(imported.rules.some((r) => r.keyword === 'noter'));

  // Yaklaşan Taahhüt Panosu & Bütçe Çakışması
  const rentRes = analyzeContract(PRIMARY_SCENARIOS[0].text);
  const gymRes = analyzeContract(PRIMARY_SCENARIOS[1].text);
  const e1 = createVaultEntry({ title: 'Ev Kira', tag: 'Ev', text: PRIMARY_SCENARIOS[0].text, result: rentRes, status: 'active' });
  const e2 = createVaultEntry({ title: 'Spor', tag: 'Abonelik', text: PRIMARY_SCENARIOS[1].text, result: gymRes, status: 'expiring' });
  const summary = summarizeVaultCommitments([e1, e2], 10000);
  assert.equal(summary.activeCount, 1);
  assert.equal(summary.expiringCount, 1);
  assert.equal(summary.totalMonthlyBurden, 16250);
  assert.equal(summary.budgetExceeded, true);

  // Web Crypto AES-GCM 256-bit Şifreli Yedek döngüsü
  const enc = await encryptVaultBackup({ vaultItems: [e1], tag: 'ok' }, 'gizli-parola-2026');
  assert.equal(enc.ok, true);
  assert.ok(enc.encryptedJson.includes('AES-GCM-256'));

  const decOk = await decryptVaultBackup(enc.encryptedJson, 'gizli-parola-2026');
  assert.equal(decOk.ok, true);
  assert.equal(decOk.payload.vaultItems[0].title, 'Ev Kira');

  const decFail = await decryptVaultBackup(enc.encryptedJson, 'yanlis-parola');
  assert.equal(decFail.ok, false);

  // Disleksi Dostu Tema Normalizasyonu
  const dysTheme = normalizeThemeConfig({ ...DEFAULT_THEME, dyslexiaFriendly: true });
  assert.equal(dysTheme.dyslexiaFriendly, true);
});

test('19. Olumsuzluk / İstisna Sigortası ve Risk Kartı Kanıt Alanları', () => {
  const safeNegations =
    'Sözleşme dönem sonunda otomatik yenilenmez. Erken iptalde herhangi bir ceza ödenmez. Kişisel verileriniz üçüncü taraflarla paylaşılmaz.';
  const res = analyzeContract(safeNegations);
  assert.equal(res.redCount, 0);
  assert.equal(res.yellowCount, 0);
  assert.equal(res.findings.length, 0);

  const risky =
    'Kiracı erken çıkış yaparsa 3 aylık kira bedeli cezai şart ödenir.';
  const riskyRes = analyzeContract(risky);
  assert.equal(riskyRes.redCount, 1);
  const card = riskyRes.findings[0];
  assert.ok(card.lineNumber >= 1);
  assert.ok(card.triggerReason?.ruleLabel);
  assert.ok(card.triggerReason?.summary);
});
