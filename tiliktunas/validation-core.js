// One independent comparison per saved scan. The input is normalized by FloraHistory.
globalThis.FloraValidation = (() => {
  const positive = n => Number.isFinite(n) && n > 0;
  const axes = ['width', 'length', 'ruler'];
  const pending = {axis:null, estimate:null, actual:null, error:null, abs:null, pct:null};

  function comparison(measurement) {
    const {axis, actualCm:actual} = measurement.validation || {};
    if (!axes.includes(axis) || !positive(actual) || actual > 10000) return pending;
    const estimate = axis === 'ruler' ? measurement.ruler?.distanceCm :
      axis === 'length' ? measurement.lengthCm : measurement.widthCm;
    if (!positive(estimate)) return pending;
    const error = estimate - actual;
    const abs = Math.abs(error);
    const pct = abs / actual * 100;
    return Number.isFinite(pct) ? {axis, estimate, actual, error, abs, pct} : pending;
  }

  function samples(records) {
    const rows = [];
    for (const entry of records) {
      if (!['Lokal', 'Pl@ntNet'].includes(entry?.type)) continue;
      const m = entry.segment?.measurement;
      if (!m || !['manual', 'aruco'].includes(m.method) ||
          ![m.cm, m.widthCm, m.lengthCm, m.areaCm2].every(positive) || m.cm < 0.1 || m.cm > 1000) continue;
      rows.push({
        entry, method:m.method, field:m.field || {}, edge:entry.segment.touchesEdge === true,
        ...comparison(m)
      });
    }
    return rows;
  }

  function stats(rows) {
    const valid = rows.filter(row => axes.includes(row?.axis) && positive(row.estimate) &&
      positive(row.actual) && [row.error, row.abs, row.pct].every(Number.isFinite));
    if (!valid.length) return {count:0, mae:null, rmse:null, mape:null, bias:null, maxAbs:null};

    // Normalize before squaring to avoid overflow and keep zero-error samples.
    const maxAbs = valid.reduce((max, row) => Math.max(max, row.abs), 0);
    let count = 0, mae = 0, bias = 0, mape = 0, squares = 0;
    for (const {error, abs, pct} of valid) {
      count++;
      mae += (abs - mae) / count;
      bias += (error - bias) / count;
      mape += (pct - mape) / count;
      if (maxAbs) squares += (abs / maxAbs) ** 2;
    }
    return {count, mae, rmse:maxAbs * Math.sqrt(squares / count), mape, bias, maxAbs};
  }

  const columns = [
    'id_pemindaian', 'waktu_utc', 'id_tanaman', 'sudut', 'cahaya', 'jarak_kamera_cm',
    'metode', 'acuan_cm', 'menyentuh_tepi', 'lebar_cm', 'panjang_cm', 'luas_cm2',
    'penggaris_cm', 'sumbu', 'estimasi_cm', 'aktual_cm', 'selisih_cm',
    'selisih_absolut_cm', 'selisih_persen'
  ];

  function cell(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
    if (typeof value !== 'string') return '';
    // Keep one line per photo and prevent text (including plant IDs) becoming formulas.
    let text = value.replace(/[\u0000-\u001f\u007f\u2028\u2029]/gu, ' ');
    if (/^[\s\p{Cf}]*[=+\-@]/u.test(text.normalize('NFKC'))) text = "'" + text;
    return /[",;]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
  }

  function csv(rows) {
    const lines = [columns.join(',')];
    for (const {entry, field, method, edge, axis, estimate, actual, error, abs, pct} of rows) {
      const {id, segment:{measurement:m}} = entry;
      const time = Number.isSafeInteger(id) && id >= 0 && id <= 8640000000000000 ?
        new Date(id).toISOString() : '';
      lines.push([
        id, time, field.plantId, field.view, field.light, field.distanceCm, method, m.cm,
        edge ? 1 : 0, m.widthCm, m.lengthCm, m.areaCm2, m.ruler?.distanceCm,
        axis, estimate, actual, error, abs, pct
      ].map(cell).join(','));
    }
    return '\uFEFF' + lines.join('\r\n') + '\r\n';
  }

  return Object.freeze({samples, stats, csv});
})();
