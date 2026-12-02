// Prime Growth 360 → Google Sheets sync
// 1. Paste this into Extensions → Apps Script and Save.
// 2. Deploy → New deployment → Web app. Execute as: Me. Who has access: Anyone.
// 3. Copy the Web app URL into Prime Growth 360 → Settings → Google Sheets.
var TOKEN = 'PASTE_YOUR_TOKEN_FROM_SETTINGS'; // copy it from Settings → Google Sheets; keep this private

function doPost(e) {
  var body = JSON.parse(e.postData.contents);
  if (body.token !== TOKEN) return reply({ ok: false, error: 'Wrong token' });
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var counts = {};
  Object.keys(body.tables).forEach(function (name) {
    var rows = body.tables[name];
    var sheet = book.getSheetByName(name) || book.insertSheet(name);
    sheet.clearContents();
    if (!rows.length) return;
    var width = rows[0].length;
    rows = rows.map(function (r) { while (r.length < width) r.push(""); return r.slice(0, width); });
    sheet.getRange(1, 1, rows.length, width).setValues(rows);
    sheet.getRange(1, 1, 1, width).setFontWeight('bold').setBackground('#0b2e22').setFontColor('#ffffff');
    sheet.setFrozenRows(1);
    counts[name] = rows.length - 1;
  });
  var info = book.getSheetByName('Sync') || book.insertSheet('Sync');
  info.getRange(1, 1, 3, 2).setValues([['Business', body.business], ['Last sync', new Date()], ['Rows', JSON.stringify(counts)]]);
  return reply({ ok: true, counts: counts });
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}