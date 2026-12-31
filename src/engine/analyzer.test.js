import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeContract,
  compareContractVersions,
  formatMarkdownReport,
  formatRevisionEmail,
} from './analyzer.js';
import { PRIMARY_SCENARIOS, EXTRA_SCENARIOS } from '../data/scenarios.js';

test('1. Temiz / Dengeli Sözleşme -> 0 Kırmızı, 0 Sarı, Düşük Risk', () => {
  const cleanScenario = EXTRA_SCENARIOS.find((s) => s.id === 'clean');
  const res = analyzeContract(cleanScenario.text);

  assert.equal(res.redCount, 0);
  assert.equal(res.yellowCount, 0);
  assert.equal(res.findings.length, 0);
  assert.equal(res.overallRisk, 'low');
  assert.equal(res.questions.length, 0);
  assert.ok(res.protectiveClauses.length >= 5);
});

test('2. Düz Paragraf Abonelik Testi -> 4 Risk Kategorisinin Tümü Yakalanır, "şifreleriniz şifreli saklanır" Kırmızı Olmaz', () => {
  const plainParagraph =
    'Aylık 450 TL 12 ay taahhütlü aboneliğinizde firma ücretleri haber vermeden güncelleme hakkını saklı tutar; erken iptalde kalan ayların yarısı kadar cayma bedeli yansıtılır. Bitişten 15 gün önce iptal talebi iletmezseniz paketiniz kendiliğinden 1 yıl daha uzar. Kişisel verileriniz pazarlama amacıyla iş ortaklarıyla paylaşılır; ancak hesap şifreleriniz şifreli saklanır.';

  const res = analyzeContract(plainParagraph);
  const categories = new Set(res.findings.map((f) => f.category));

  assert.ok(categories.has('unilateral'), 'Tek Taraflı Yetki yakalanmalı');
  assert.ok(categories.has('penalty'), 'Cezai Şart / Cayma yakalanmalı');
  assert.ok(categories.has('renewal'), 'Otomatik Yenileme yakalanmalı');
  assert.ok(categories.has('privacy'), 'Veri Paylaşımı yakalanmalı');
  assert.equal(res.redCount + res.yellowCount, res.findings.length);

  // "şifreleriniz şifreli saklanır" Kırmızı olmamalı, koruyucu madde olmalı
  const passwordRisk = res.findings.find((f) =>
    f.originalSentence.toLocaleLowerCase('tr-TR').includes('şifreli saklanır')
  );
  assert.equal(passwordRisk, undefined, '"şifreleriniz şifreli saklanır" risk olmamalı');

  const passwordProtective = res.protectiveClauses.find((p) =>
    p.originalSentence.toLocaleLowerCase('tr-TR').includes('şifreli saklanır')
  );
  assert.ok(passwordProtective, '"şifreleriniz şifreli saklanır" koruyucu madde olmalı');
});

test('3. Karışık / İstisnalı Madde -> Yalnızca "ancak" Sonrası Riskli Yan Hüküm İşaretlenir', () => {
  const mixedClause =
    'Aylık 1.000 TL abonelik iptalinde cayma bedeli uygulanmaz; ancak 12 aylık taahhüt bitmeden çıkılırsa kalan ayların tamamı tahsil edilir.';

  const res = analyzeContract(mixedClause);
  assert.equal(res.redCount, 1);
  assert.equal(res.yellowCount, 0);
  assert.ok(res.findings[0].originalSentence.toLocaleLowerCase('tr-TR').startsWith('ancak'));
});

test('4. Tüm 7 Hazır Senaryo (3 Ana + 4 Ek) Tutarlılık & Metinde Ne Eksik & Tür Algılama', () => {
  for (const sc of [...PRIMARY_SCENARIOS, ...EXTRA_SCENARIOS]) {
    const res = analyzeContract(sc.text);
    assert.equal(res.redCount + res.yellowCount, res.findings.length);
    assert.ok(res.contractType?.label, `${sc.label} sözleşme türü algılanmalı`);
    assert.equal(res.contractType.checklist.length, 3, 'Kontrol listesi 3 maddelik olmalı');

    if (sc.badge === 'Temiz') {
      assert.equal(res.overallRisk, 'low');
      assert.equal(res.redCount, 0);
      assert.equal(res.yellowCount, 0);
    } else {
      assert.equal(res.overallRisk, 'high', `${sc.label} riskli çıkmalı`);
      assert.ok(res.findings.length >= 2, `${sc.label} en az 2 risk bulmalı`);
      assert.ok(res.missingProtections.length >= 1, `${sc.label} eksik koruma bildirmeli`);
      assert.ok(formatRevisionEmail(res, 'email').includes('Revize Talebi'));
      assert.ok(formatRevisionEmail(res, 'whatsapp').includes('Merhaba'));
      assert.ok(formatMarkdownReport(res).includes('# SözlükKalkanı'));
    }
  }
});

test('5. Eski / Yeni Karşılaştır (Diff Modu) -> Yeni Eklenen Riski ve Artışı Hesaplar', () => {
  const oldVer = 'Aylık 299 TL abonelikte cayma bedeli uygulanmaz ve ücret değiştirilemez.';
  const newVer =
    'Aylık 299 TL abonelikte firma ücretleri haber vermeden güncelleme hakkını saklı tutar. Erken iptalde kalan ayların yarısı kadar cayma bedeli yansıtılır.';

  const diff = compareContractVersions(oldVer, newVer);
  assert.equal(diff.oldRed, 0);
  assert.equal(diff.newRed, 2);
  assert.equal(diff.redDelta, 2);
  assert.equal(diff.newlyAddedRisks.length, 2);
});

test('6. Mobil Gizlilik Madde 3 (Ücret Sapması Yok) + Karşı Öneri + İzin Matrisi + KVKK Satırı', () => {
  const privacyScenario = PRIMARY_SCENARIOS.find((s) => s.id === 'privacy');
  const res = analyzeContract(privacyScenario.text);

  const mad3 = res.findings.find((f) => f.category === 'unilateral');
  assert.ok(mad3, 'Madde 3 tek taraflı güncelleme olarak yakalanmalı');
  assert.ok(
    !/(ücret|fiyat|zam|kira)/i.test(mad3.plainTurkish),
    `Madde 3 Sade Türkçesi ücret/zam içermemeli: ${mad3.plainTurkish}`
  );
  assert.ok(
    !/(ücret|fiyat|zam|kira)/i.test(mad3.consequence),
    `Madde 3 etki senaryosu ücret/zam içermemeli: ${mad3.consequence}`
  );

  // Her risk kartında counterProposal ve vurguda findingId bulunmalı
  for (const f of res.findings) {
    assert.ok(f.counterProposal && f.counterProposal.length > 20, 'Karşı öneri cümlesi olmalı');
  }
  assert.ok(res.highlights.every((h) => Boolean(h.findingId)), 'Vurgular findingId taşımalı');

  // İzin Matrisi 4 rozetinin tamamı dolu olmalı
  assert.equal(res.permissionMatrix?.length, 4);
  assert.ok(res.permissionMatrix.every((p) => Boolean(p.findingId)));

  // E-posta taslağında KVKK satırı otomatik eklenmeli
  const email = formatRevisionEmail(res, 'email');
  assert.ok(email.includes('KVKK'), 'Gizlilik e-posta taslağı KVKK satırını içermeli');
  assert.ok(email.includes('silme/anonimleştirme'));
});
