/**
 * 导入页 WebView 里注入的三段脚本（模板字符串，字符串化后 injectJavaScript / postMessage）。
 * 从 WebImportSheet 拆出来：那边已经是一屏 UI 加抓取状态机，脚本一多就压不住 20 KB 的单文件上限。
 */

/**
 * 在页面脚本之前注入：劫持 XHR / fetch。
 *
 * 两条腿走路：
 *   1. 每一次请求都记一个 kind:'meta'（只有地址，不含内容），
 *      抓不到课表时用户把这行日志拍给我，就知道学校到底调了什么接口。
 *   2. 命中课表/学期关键词（或者响应体看起来像课表 JSON）的，把原文回传。
 *
 * ⚠️ 郑大教务的课表在 **iframe** 里（/student/for-std/course-table），
 * 只钩主框架等于什么都没钩到。所以这里对同源的子框架也逐个装钩子，
 * 并且定时补装——iframe 往往比主页晚加载。
 */
export const HOOK_SCRIPT = `
(function () {
  function send(obj) {
    try { window.ReactNativeWebView.postMessage(JSON.stringify(obj)); } catch (e) {}
  }
  function meta(url, status, len) {
    send({ kind: 'meta', url: String(url || ''), status: status, len: len });
  }
  function post(url, text) {
    try {
      if (!text || String(text).length > 4000000) { return; }
      send({ kind: 'body', url: String(url || ''), body: String(text) });
    } catch (e) {}
  }
  function interesting(url, text) {
    if (/course|schedule|kebiao|timetable|semester|term|xk|kb/i.test(String(url || ''))) { return true; }
    if (!text) { return false; }
    var head = String(text).slice(0, 3000);
    return /course_name|courseName|kcmc|kcb|jsxx|teaching_class|week_num/i.test(head);
  }
  function hookWin(win) {
    try {
      if (!win || win.__soyoHooked) { return; }
      var X = win.XMLHttpRequest;
      if (!X) { return; }
      win.__soyoHooked = true;
      var XO = X.prototype.open;
      var XS = X.prototype.send;
      X.prototype.open = function (method, url) {
        this.__soyoUrl = url;
        return XO.apply(this, arguments);
      };
      X.prototype.send = function () {
        var xhr = this;
        xhr.addEventListener('load', function () {
          try {
            var text = '';
            try { text = xhr.responseText || ''; } catch (e) {}
            meta(xhr.__soyoUrl, xhr.status, text ? text.length : 0);
            if (interesting(xhr.__soyoUrl, text)) { post(xhr.__soyoUrl, text); }
          } catch (e) {}
        });
        return XS.apply(this, arguments);
      };
      if (win.fetch) {
        var F = win.fetch;
        win.fetch = function () {
          var args = arguments;
          var url = (args[0] && args[0].url) || args[0];
          return F.apply(this, args).then(function (res) {
            try {
              res.clone().text().then(function (t) {
                meta(url, res.status, t ? t.length : 0);
                if (interesting(url, t)) { post(url, t); }
              }).catch(function () {});
            } catch (e) {}
            return res;
          });
        };
      }
    } catch (e) {}
  }
  function hookAll() {
    hookWin(window);
    try {
      for (var i = 0; i < window.frames.length; i++) {
        hookWin(window.frames[i]);
      }
    } catch (e) {}
  }
  hookAll();
  if (!window.__soyoTimer) {
    window.__soyoTimer = setInterval(hookAll, 600);
  }
})();
true;
`;

/** 用户点「诊断」时执行的脚本：把页面结构摘要回传，用来判断该怎么抓。 */
export const DIAG_SCRIPT = `
(function () {
  function send(obj) {
    try { window.ReactNativeWebView.postMessage(JSON.stringify(obj)); } catch (e) {}
  }
  var lines = [];
  try {
    lines.push('url: ' + location.href);
    lines.push('title: ' + document.title);
    var text = document.body ? (document.body.innerText || '') : '';
    lines.push('innerText: ' + text.length + ' 字符');
    var tables = document.querySelectorAll('table');
    lines.push('table: ' + tables.length);
    var i;
    for (i = 0; i < tables.length && i < 3; i++) {
      var t = tables[i];
      lines.push('  table' + i + ': ' + t.rows.length + '行 × ' + (t.rows[0] ? t.rows[0].cells.length : 0) + '列');
    }
    var iframes = document.querySelectorAll('iframe,frame');
    lines.push('iframe: ' + iframes.length);
    for (i = 0; i < iframes.length && i < 5; i++) {
      lines.push('  iframe' + i + ': ' + String(iframes[i].src || '').slice(0, 120));
    }
    // 课表往往在子框架里，这儿钻进去看一眼
    try {
      for (i = 0; i < window.frames.length && i < 4; i++) {
        try {
          var fw = window.frames[i];
          var fdoc = fw.document;
          if (!fdoc) { continue; }
          lines.push('frame' + i + ': ' + String(fw.location.href || '').slice(0, 120));
          var ft = fdoc.querySelectorAll('table');
          var ftext = (fdoc.body && fdoc.body.innerText) || '';
          lines.push('  innerText: ' + ftext.length + ' / table: ' + ft.length);
          if (ft.length > 0) {
            var f0 = ft[0];
            lines.push('  table0: ' + f0.rows.length + '行 × ' + (f0.rows[0] ? f0.rows[0].cells.length : 0) + '列');
            lines.push('  表样本: ' + (f0.innerText || '').replace(/\\s+/g, ' ').slice(0, 500));
          } else {
            lines.push('  文本样本: ' + ftext.replace(/\\s+/g, ' ').slice(0, 500));
          }
        } catch (e) {
          lines.push('frame' + i + ': 读不到（' + (e && e.message ? e.message : '跨域?') + '）');
        }
      }
    } catch (e) {}
    var tableText = tables.length > 0 ? (tables[0].innerText || '') : '';
    var sample = (tableText || text).replace(/\\s+/g, ' ').slice(0, 600);
    lines.push('样本: ' + sample);
  } catch (e) {
    lines.push('诊断出错: ' + (e && e.message ? e.message : String(e)));
  }
  send({ kind: 'diag', text: lines.join('\\n') });
})();
true;
`;

/** 页面加载完后跑一遍：把课表表格的结构和正文抄回来。 */
export const SCRAPE_SCRIPT = `
(function () {
  function send(obj) {
    try { window.ReactNativeWebView.postMessage(JSON.stringify(obj)); } catch (e) {}
  }
  function dump(tbl) {
    var out = [];
    var rows = tbl.rows || [];
    for (var r = 0; r < rows.length; r++) {
      var cells = rows[r].cells || [];
      var row = [];
      for (var c = 0; c < cells.length; c++) {
        var title = '';
        try { title = String(cells[c].getAttribute('title') || '').trim().slice(0, 160); } catch (e) {}
        row.push({
          // 4000 而不是 400：实验课那一格会竖着排四五个实验项目，每段都带课名、
      // 周次、节次、实验室、老师、班级、人数，400 字只够两三段，
      // 后面的周次被截掉就会「整周整周地少课」。
      text: String(cells[c].innerText || '').trim().slice(0, 4000),
          colspan: cells[c].colSpan || 1,
          rowspan: cells[c].rowSpan || 1,
          title: title
        });
      }
      out.push(row);
    }
    return out;
  }
  // 页面上所有能摸到的 table（含同源 iframe 里的）
  function collect() {
    var found = [];
    function scan(doc) {
      if (!doc) { return; }
      var tables = doc.querySelectorAll('table');
      for (var i = 0; i < tables.length; i++) {
        found.push({ table: tables[i], doc: doc });
      }
    }
    try { scan(document); } catch (e) {}
    try {
      var frames = window.frames;
      for (var i = 0; i < frames.length; i++) {
        try { scan(frames[i].document); } catch (e) {}
      }
    } catch (e) {}
    return found;
  }
  function score(item) {
    var text = '';
    try { text = item.table.innerText || ''; } catch (e) {}
    var days = (text.match(/(?:星期|周)[一二三四五六日天]/g) || []).length;
    var tds = 0;
    try { tds = item.table.querySelectorAll('td').length; } catch (e) {}
    // 有星期表头的优先，其次看格子多少
    return days * 100000 + tds;
  }
  function bestOf(list) {
    var best = list[0];
    for (var i = 1; i < list.length; i++) {
      if (score(list[i]) > score(best)) { best = list[i]; }
    }
    return best;
  }
  // 教务页顶上那个「含实验」开关默认是没勾的，不勾实验课根本不会渲染进表格，
  // 抄出来自然就少了——每次抄之前先把它勾上（已经勾着就不动）。
  function ensureLab() {
    try {
      var boxes = document.querySelectorAll('input[type=checkbox]');
      for (var b = 0; b < boxes.length; b++) {
        var box = boxes[b];
        var label = box.closest ? box.closest('label') : null;
        var text = String((label && label.innerText) || '');
        if (!text && box.parentElement) { text = String(box.parentElement.innerText || ''); }
        if (text.length > 12 || text.indexOf('含实验') < 0) { continue; }
        if (box.checked) { return '已勾着'; }
        box.click();
        // 点完还是没勾上，说明这层只是装饰，真正的开关在别处；
        // 这时不能按住等待，否则会一直等到超时也抄不到课表。
        if (!box.checked) {
          window.__soyoLabTried = 1;
          return '点了没生效';
        }
        return '刚勾上';
      }
      // 自绘的方块没有 input，只能在第一轮点一次，否则每 2.5 秒会被来回切换
      if (window.__soyoLabTried) { return '没找到 input（已试过点方块）'; }
      var all = document.querySelectorAll('span,div,a,button,label');
      for (var i = 0; i < all.length && i < 4000; i++) {
        var t = String(all[i].innerText || '').trim();
        if (t.length <= 6 && t.indexOf('含实验') >= 0 && all[i].click) {
          window.__soyoLabTried = 1;
          all[i].click();
          return '点了自绘方块';
        }
      }
      return '没找到开关';
    } catch (e) {
      return '异常:' + String(e && e.message);
    }
  }
  var labState = ensureLab();
  // 刚勾上「含实验」的那一轮，DOM 里还是不含实验的旧表——页面正在重新拉数据。
  // 这时候抄回去就会把实验课整节漏掉，而且抄到东西后抓取会停，
  // 于是这一漏就是永久漏。先按住 6 秒，等页面把带实验的课表换上来再抄。
  if (labState === '刚勾上' || labState === '点了自绘方块') {
    window.__soyoLabHold = Date.now() + 6000;
    return;
  }
  if (window.__soyoLabHold && Date.now() < window.__soyoLabHold) { return; }
  var items = collect();
  if (!items.length) { return; }
  // 带「星期X」表头的才是课表；一门课可能被拆在几张表里，全都带回去
  var picked = [];
  for (var i = 0; i < items.length; i++) {
    var sc = score(items[i]);
    if (sc >= 3 * 100000) { picked.push(items[i]); }
  }
  if (!picked.length) { picked.push(bestOf(items)); }
  picked.sort(function (a, b) { return score(b) - score(a); });
  picked = picked.slice(0, 4);

  var tables = [];
  for (var j = 0; j < picked.length; j++) {
    tables.push({ rows: dump(picked[j].table) });
  }
  var text = '';
  try { text = (picked[0].doc.body && picked[0].doc.body.innerText) || ''; } catch (e) {}
  var payload = {
    kind: 'dom',
    tables: tables,
    text: String(text).slice(0, 4000),
    lab: labState
  };
  var json = '';
  try { json = JSON.stringify(payload); } catch (e) { return; }
  // 同一批表不重复回传（会每 2.5 秒抄一次）
  if (window.__soyoLastDom === json) { return; }
  window.__soyoLastDom = json;
  try { window.ReactNativeWebView.postMessage(json); } catch (e) {}
})();
true;
`;
