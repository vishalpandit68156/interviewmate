// Tiny, safe markdown renderer (escapes HTML first). Enough for answers, code and feedback.
(function () {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function inline(s) {
    return s
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>');
  }
  function render(md) {
    const parts = esc(md || '').split(/```/);
    let html = '';
    parts.forEach((part, i) => {
      if (i % 2 === 1) {
        const code = part.replace(/^[a-zA-Z0-9+#-]*\n/, '');
        html += `<pre><code>${code}</code></pre>`;
        return;
      }
      const lines = part.split('\n');
      let inList = false;
      let para = [];
      const flush = () => { if (para.length) { html += `<p>${inline(para.join(' '))}</p>`; para = []; } };
      for (const raw of lines) {
        const line = raw.trimEnd();
        const h = line.match(/^(#{1,3})\s+(.*)/);
        const li = line.match(/^\s*(?:[-*]|\d+[.)])\s+(.*)/);
        if (h) { flush(); if (inList) { html += '</ul>'; inList = false; } html += `<h3>${inline(h[2])}</h3>`; }
        else if (li) { flush(); if (!inList) { html += '<ul>'; inList = true; } html += `<li>${inline(li[1])}</li>`; }
        else if (!line.trim()) { flush(); if (inList) { html += '</ul>'; inList = false; } }
        else { if (inList) { html += '</ul>'; inList = false; } para.push(line); }
      }
      flush();
      if (inList) html += '</ul>';
    });
    return html;
  }
  window.renderMarkdown = render;
})();
