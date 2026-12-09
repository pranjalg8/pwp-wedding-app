/**
 * RSVP sheet: mirrors the invite replies from the PwP wedding planner into a private Google Sheet.
 *
 * Pull design: this script runs every 30 minutes (and on demand from the "RSVP sync" menu), calls the read-only
 * Supabase edge function `rsvp-snapshot` with a shared token, and rewrites two tabs that it owns:
 *   Replies   one row per invited household: answer and head count per day, room, travel, note, last updated
 *   Totals    per day: households coming, maybe, not coming, and people coming; per room night: households and people
 * Everything else in the spreadsheet is left alone, so keep your own notes on another tab.
 *
 * Configuration lives in Script Properties (Project Settings > Script properties), never in this file:
 *   SNAPSHOT_URL    https://qutawbofxpcqxkxrzebv.supabase.co/functions/v1/rsvp-snapshot
 *   SNAPSHOT_TOKEN  the shared secret (same value as the RSVP_SHEET_TOKEN edge function secret)
 */

var REPLIES = 'Replies';
var TOTALS = 'Totals';
var MAX_AGE_MINUTES = 15;
var DAY_LABEL = { '2027-02-13': '13 Feb', '2027-02-14': '14 Feb', '2027-02-15': '15 Feb' };
var WORD = { yes: 'Coming', maybe: 'Not sure', no: "Can't make it" };

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('RSVP sync')
    .addItem('Refresh now', 'refreshNow')
    .addSeparator()
    .addItem('Install 30-minute timer', 'installTrigger')
    .addItem('Remove timer', 'removeTrigger')
    .addToUi();
}

function refreshNow() {
  var res = runSync_();
  SpreadsheetApp.getUi().alert('RSVP sync', res.message, SpreadsheetApp.getUi().ButtonSet.OK);
}

function scheduledSync() {
  runSync_();
}

function installTrigger() {
  removeTrigger_();
  ScriptApp.newTrigger('scheduledSync').timeBased().everyMinutes(30).create();
  SpreadsheetApp.getActiveSpreadsheet().toast('Timer installed: refreshes every 30 minutes.', 'RSVP sync', 6);
}

function removeTrigger() {
  removeTrigger_();
  SpreadsheetApp.getActiveSpreadsheet().toast('Timer removed.', 'RSVP sync', 6);
}

function removeTrigger_() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'scheduledSync') ScriptApp.deleteTrigger(t);
  });
}

function runSync_() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, message: 'Another sync is running.' };
  try {
    var snap = fetchSnapshot_();
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    writeReplies_(ss, snap);
    writeTotals_(ss, snap);
    PropertiesService.getScriptProperties().setProperty('LAST_SYNC', new Date().toISOString());
    var msg = snap.totals.replied + ' of ' + snap.totals.households + ' households have replied.';
    Logger.log(msg);
    return { ok: true, message: msg };
  } catch (e) {
    Logger.log('RSVP sync failed: ' + e);
    return { ok: false, message: 'RSVP sync failed: ' + e.message };
  } finally {
    lock.releaseLock();
  }
}

function fetchSnapshot_() {
  var url = prop_('SNAPSHOT_URL');
  var token = prop_('SNAPSHOT_TOKEN');
  if (!url || !token) throw new Error('Set SNAPSHOT_URL and SNAPSHOT_TOKEN in Script Properties (see README).');
  var resp = UrlFetchApp.fetch(url, { method: 'get', headers: { 'x-sheet-token': token }, muteHttpExceptions: true });
  var code = resp.getResponseCode();
  if (code === 401) throw new Error('The website refused the token (401). Check SNAPSHOT_TOKEN matches RSVP_SHEET_TOKEN.');
  if (code !== 200) throw new Error('The website answered ' + code + '.');
  var snap;
  try { snap = JSON.parse(resp.getContentText()); } catch (e) { throw new Error('The website answer was not JSON.'); }
  if (!snap || snap.scope !== 'rsvp' || !Array.isArray(snap.rows) || !Array.isArray(snap.days)) {
    throw new Error('Unexpected snapshot shape; nothing written.');
  }
  var age = (Date.now() - new Date(snap.generated_at).getTime()) / 60000;
  if (!(age >= -2 && age <= MAX_AGE_MINUTES)) throw new Error('Snapshot is stale or has a bad timestamp; nothing written.');
  return snap;
}

function tab_(ss, name) {
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

function dateOrBlank_(s) {
  return s ? new Date(s) : '';
}

function writeReplies_(ss, snap) {
  var header = ['Household', 'Side', 'Looked after by', 'Household size', 'Replied by'];
  snap.days.forEach(function (d) {
    header.push(DAY_LABEL[d] || d, (DAY_LABEL[d] || d) + ' people');
  });
  header.push('Most people coming', 'Room nights', 'People in the room', 'Share a room', 'Arriving (travel plans)', 'Leaving (travel plans)', 'Travel', 'Note', 'Times sent', 'Last updated');

  var rows = snap.rows.map(function (r) {
    var row = [r.household, r.side, r.handled_by || '', r.household_size, r.replied_by || 'No reply yet'];
    snap.days.forEach(function (d) {
      var c = r.days[d] || {};
      row.push(c.answer ? WORD[c.answer] : (c.invited ? (r.replied ? 'No answer' : '') : 'Not invited'), c.people == null ? '' : c.people);
    });
    row.push(
      r.people_coming || '',
      (r.room_nights || []).map(function (n) { return DAY_LABEL[n] || n; }).join(' and '),
      r.room_people || '',
      r.room_share == null ? '' : (r.room_share ? 'Happy to share' : 'Own room'),
      r.arrive_on || '',
      r.leave_on || '',
      r.travel || '',
      r.note || '',
      r.replies || '',
      dateOrBlank_(r.last_updated)
    );
    return row;
  });

  var sh = tab_(ss, REPLIES);
  sh.clearContents();
  sh.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold');
  if (rows.length) {
    sh.getRange(2, 1, rows.length, header.length).setValues(rows);
    sh.getRange(2, header.length, rows.length, 1).setNumberFormat('d mmm yyyy, h:mm am/pm');
  }
  sh.setFrozenRows(1);
  sh.setFrozenColumns(1);
  sh.getRange(rows.length + 3, 1).setValue('Updated ' + Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'd MMM yyyy, h:mm a'));
}

function writeTotals_(ss, snap) {
  var rows = [['Day', 'Coming (households)', 'Not sure', "Can't make it", 'People coming']];
  snap.days.forEach(function (d) {
    var t = snap.totals.by_day[d];
    rows.push([DAY_LABEL[d] || d, t.yes, t.maybe, t.no, t.people]);
  });
  rows.push(['', '', '', '', '']);
  rows.push(['Room night', 'Households', 'People', '', '']);
  Object.keys(snap.totals.by_night || {}).forEach(function (n) {
    var t = snap.totals.by_night[n];
    rows.push(['Night of ' + (DAY_LABEL[n] || n), t.households, t.people, '', '']);
  });
  rows.push(['', '', '', '', '']);
  rows.push(['Households replied', snap.totals.replied + ' of ' + snap.totals.households, '', '', '']);
  rows.push(['Room nights follow the days a household said yes to (both days: 14 and 15 Feb; 15 Feb whole day: 15 Feb; wedding only: none). "Not sure" counts once it becomes a yes. Rooms per household are not known here, so this gives households and people per night.', '', '', '', '']);
  var sh = tab_(ss, TOTALS);
  sh.clearContents();
  sh.getRange(1, 1, rows.length, 5).setValues(rows);
  sh.getRange(1, 1, 1, 5).setFontWeight('bold');
  sh.getRange(snap.days.length + 3, 1, 1, 3).setFontWeight('bold');
  sh.setFrozenRows(1);
}

function prop_(name) { return PropertiesService.getScriptProperties().getProperty(name); }
