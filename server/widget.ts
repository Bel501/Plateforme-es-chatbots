export function buildEmbedWidgetScript(defaultOrigin: string): string {
  const safeDefaultOrigin = JSON.stringify(defaultOrigin);
  return `(function () {
  if (typeof window === 'undefined' || window.__SynapseFlowWidgetLoaded) return;
  window.__SynapseFlowWidgetLoaded = true;

  var script = document.currentScript;
  var scriptSrc = script && script.getAttribute('src') ? script.getAttribute('src') : '';
  var inferredOrigin = ${safeDefaultOrigin};
  try {
    if (scriptSrc && /^https?:\\/\\//i.test(scriptSrc)) {
      inferredOrigin = new URL(scriptSrc).origin;
    } else if (window.location && /^https?:$/i.test(window.location.protocol)) {
      inferredOrigin = window.location.origin;
    }
  } catch (e) {}

  var apiBase = (script && script.getAttribute('data-api-base')) || inferredOrigin;
  var agentId = (script && script.getAttribute('data-agent')) || 'agt_support_fr_ar';
  var workspaceId = (script && script.getAttribute('data-workspace')) || '';
  var rawColor = (script && script.getAttribute('data-color')) || '#7c3aed';
  var color = /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor : '#7c3aed';
  var title = (script && script.getAttribute('data-title')) || 'SynapseFlow Copilot';
  var logoUrl = (script && script.getAttribute('data-logo')) || '';
  var locale = (script && script.getAttribute('data-lang')) || 'auto';
  var welcomeMsg = 'Bonjour ! Comment puis-je vous aider aujourd’hui ?';

  function isSafeHttpUrl(u) {
    return typeof u === 'string' && /^https?:\\/\\//i.test(u.trim());
  }

  var host = document.createElement('div');
  host.id = 'synapseflow-widget-host';
  document.body.appendChild(host);
  var shadow = host.attachShadow({ mode: 'open' });

  var styleEl = document.createElement('style');
  function updateStyles() {
    styleEl.textContent =
      ':host { all: initial; font-family: Inter, system-ui, -apple-system, sans-serif; }' +
      '.sf-launcher { position: fixed; right: 20px; bottom: 20px; z-index: 2147483000; width: 58px; height: 58px; border-radius: 9999px; border: none; cursor: pointer; background: ' + color + '; color: #fff; box-shadow: 0 12px 30px rgba(15, 23, 42, 0.35); display: flex; align-items: center; justify-content: center; font-size: 22px; transition: transform .18s ease; }' +
      '.sf-launcher:hover { transform: scale(1.06); }' +
      '.sf-panel { position: fixed; right: 20px; bottom: 90px; z-index: 2147483000; width: 370px; max-width: calc(100vw - 24px); height: 530px; max-height: calc(100vh - 110px); background: #0b1120; color: #f8fafc; border: 1px solid rgba(255,255,255,0.14); border-radius: 20px; box-shadow: 0 24px 60px rgba(2,6,23,0.6); display: none; flex-direction: column; overflow: hidden; }' +
      '.sf-panel.open { display: flex; }' +
      '.sf-head { padding: 14px 16px; background: ' + color + '; color: #fff; display: flex; align-items: center; justify-content: space-between; gap: 10px; }' +
      '.sf-head-left { display: flex; align-items: center; gap: 10px; min-width: 0; }' +
      '.sf-logo { width: 30px; height: 30px; border-radius: 8px; object-fit: cover; background: rgba(255,255,255,0.2); }' +
      '.sf-title { font-weight: 700; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }' +
      '.sf-sub { font-size: 11px; opacity: 0.85; }' +
      '.sf-close { background: rgba(255,255,255,0.18); border: none; color: #fff; width: 28px; height: 28px; border-radius: 8px; cursor: pointer; font-size: 14px; }' +
      '.sf-msgs { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 10px; background: #0f172a; }' +
      '.sf-msg { max-width: 85%; padding: 10px 13px; border-radius: 14px; font-size: 13px; line-height: 1.45; word-break: break-word; }' +
      '.sf-msg.user { align-self: flex-end; background: ' + color + '; color: #fff; }' +
      '.sf-msg.bot { align-self: flex-start; background: #1e293b; color: #f1f5f9; border: 1px solid rgba(255,255,255,0.08); }' +
      '.sf-meta { margin-top: 6px; font-size: 10px; opacity: 0.78; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }' +
      '.sf-cites { margin-top: 6px; display: flex; flex-wrap: wrap; gap: 4px; }' +
      '.sf-cite-btn { background: rgba(6,182,212,0.15); border: 1px solid rgba(6,182,212,0.35); color: #67e8f9; border-radius: 6px; padding: 2px 6px; font-size: 10px; cursor: pointer; }' +
      '.sf-cite-preview { margin-top: 6px; padding: 6px 8px; border-radius: 8px; background: rgba(2,6,23,0.6); font-size: 11px; color: #cbd5e1; }' +
      '.sf-tts { background: none; border: 1px solid rgba(255,255,255,0.2); color: #e2e8f0; border-radius: 6px; padding: 2px 6px; font-size: 10px; cursor: pointer; }' +
      '.sf-form { display: flex; align-items: center; gap: 6px; padding: 10px 12px; background: #0b1120; border-top: 1px solid rgba(255,255,255,0.1); }' +
      '.sf-input { flex: 1; background: #1e293b; border: 1px solid rgba(255,255,255,0.12); border-radius: 10px; padding: 9px 11px; color: #fff; font-size: 13px; outline: none; }' +
      '.sf-btn { background: ' + color + '; border: none; color: #fff; border-radius: 10px; padding: 9px 12px; font-size: 12px; font-weight: 600; cursor: pointer; }' +
      '.sf-mic { background: #1e293b; border: 1px solid rgba(255,255,255,0.16); color: #e2e8f0; border-radius: 10px; padding: 9px 10px; font-size: 12px; cursor: pointer; }' +
      '.sf-mic.rec { background: #dc2626; color: #fff; }';
  }
  updateStyles();
  shadow.appendChild(styleEl);

  var launcher = document.createElement('button');
  launcher.className = 'sf-launcher';
  launcher.type = 'button';
  launcher.setAttribute('aria-label', 'Ouvrir l’assistant SynapseFlow');
  launcher.textContent = '💬';

  var panel = document.createElement('div');
  panel.className = 'sf-panel';

  var head = document.createElement('div');
  head.className = 'sf-head';
  var headLeft = document.createElement('div');
  headLeft.className = 'sf-head-left';

  var logoImg = document.createElement('img');
  logoImg.className = 'sf-logo';
  if (isSafeHttpUrl(logoUrl)) {
    logoImg.src = logoUrl;
    logoImg.alt = title;
  } else {
    logoImg.style.display = 'none';
  }

  var titleBox = document.createElement('div');
  var titleEl = document.createElement('div');
  titleEl.className = 'sf-title';
  titleEl.textContent = title;
  var subEl = document.createElement('div');
  subEl.className = 'sf-sub';
  subEl.textContent = 'IA · FR / AR / EN';
  titleBox.appendChild(titleEl);
  titleBox.appendChild(subEl);

  headLeft.appendChild(logoImg);
  headLeft.appendChild(titleBox);

  var closeBtn = document.createElement('button');
  closeBtn.className = 'sf-close';
  closeBtn.type = 'button';
  closeBtn.textContent = '✕';
  head.appendChild(headLeft);
  head.appendChild(closeBtn);

  var msgsEl = document.createElement('div');
  msgsEl.className = 'sf-msgs';

  var form = document.createElement('form');
  form.className = 'sf-form';
  var input = document.createElement('input');
  input.className = 'sf-input';
  input.type = 'text';
  input.placeholder = 'Posez votre question…';

  var micBtn = document.createElement('button');
  micBtn.className = 'sf-mic';
  micBtn.type = 'button';
  micBtn.title = 'Message vocal';
  micBtn.textContent = '🎤';

  var sendBtn = document.createElement('button');
  sendBtn.className = 'sf-btn';
  sendBtn.type = 'submit';
  sendBtn.textContent = 'Envoyer';

  form.appendChild(input);
  form.appendChild(micBtn);
  form.appendChild(sendBtn);

  panel.appendChild(head);
  panel.appendChild(msgsEl);
  panel.appendChild(form);
  shadow.appendChild(launcher);
  shadow.appendChild(panel);

  var history = [];
  var isOpen = false;
  var busy = false;

  function appendMessage(role, text, metaInfo) {
    var msg = document.createElement('div');
    msg.className = 'sf-msg ' + (role === 'user' ? 'user' : 'bot');
    if (/[\\u0600-\\u06FF]/.test(text)) msg.dir = 'rtl';

    var textNode = document.createElement('div');
    textNode.textContent = text;
    msg.appendChild(textNode);

    var metaRow = document.createElement('div');
    metaRow.className = 'sf-meta';
    var citesWrap = document.createElement('div');
    citesWrap.className = 'sf-cites';
    var previewEl = document.createElement('div');
    previewEl.className = 'sf-cite-preview';
    previewEl.style.display = 'none';

    function renderMeta(info) {
      metaRow.textContent = '';
      citesWrap.textContent = '';
      if (!info || role === 'user') return;
      if (typeof info.confidencePct === 'number') {
        var confSpan = document.createElement('span');
        confSpan.textContent = 'Confiance : ' + info.confidencePct + '%';
        metaRow.appendChild(confSpan);
      }
      var ttsBtn = document.createElement('button');
      ttsBtn.type = 'button';
      ttsBtn.className = 'sf-tts';
      ttsBtn.textContent = '🔊 Écouter';
      ttsBtn.addEventListener('click', function () {
        ttsBtn.textContent = '⏳';
        fetch(apiBase + '/api/audio/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: textNode.textContent || '' })
        })
          .then(function (r) { return r.json(); })
          .then(function (d) {
            if (d && d.audioBase64) {
              new Audio('data:audio/wav;base64,' + d.audioBase64).play();
            }
          })
          .finally(function () { ttsBtn.textContent = '🔊 Écouter'; });
      });
      metaRow.appendChild(ttsBtn);

      if (Array.isArray(info.citations) && info.citations.length > 0) {
        info.citations.forEach(function (c, idx) {
          var cb = document.createElement('button');
          cb.type = 'button';
          cb.className = 'sf-cite-btn';
          cb.textContent = '[' + (idx + 1) + '] ' + (c.docTitle || 'Source');
          cb.addEventListener('click', function () {
            previewEl.textContent = (c.docTitle || 'Source') + ' (' + Math.round((c.score || 0.8) * 100) + '%) : ' + (c.text || '');
            previewEl.style.display = 'block';
          });
          citesWrap.appendChild(cb);
        });
      }
    }

    if (role === 'bot') {
      msg.appendChild(citesWrap);
      msg.appendChild(previewEl);
      msg.appendChild(metaRow);
      renderMeta(metaInfo);
    }

    msgsEl.appendChild(msg);
    msgsEl.scrollTop = msgsEl.scrollHeight;
    return {
      setText: function (next) {
        textNode.textContent = next;
        if (/[\\u0600-\\u06FF]/.test(next)) msg.dir = 'rtl';
        msgsEl.scrollTop = msgsEl.scrollHeight;
      },
      setMeta: renderMeta
    };
  }

  appendMessage('bot', welcomeMsg);

  // Sync saved Studio widget settings
  fetch(apiBase + '/api/widget/config/' + encodeURIComponent(agentId))
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (cfg) {
      if (!cfg) return;
      if (cfg.workspaceId && !workspaceId) workspaceId = cfg.workspaceId;
      if (cfg.title) { title = cfg.title; titleEl.textContent = title; }
      if (cfg.primaryColor && /^#[0-9a-fA-F]{6}$/.test(cfg.primaryColor)) {
        color = cfg.primaryColor;
        updateStyles();
      }
      if (isSafeHttpUrl(cfg.logoUrl)) {
        logoImg.src = cfg.logoUrl;
        logoImg.style.display = 'block';
      }
      if (cfg.locale) locale = cfg.locale;
      if (cfg.welcomeMessage && msgsEl.firstChild) {
        var firstDiv = msgsEl.firstChild.firstChild;
        if (firstDiv) firstDiv.textContent = cfg.welcomeMessage;
      }
    })
    .catch(function () {});

  launcher.addEventListener('click', function () {
    isOpen = !isOpen;
    panel.classList.toggle('open', isOpen);
  });
  closeBtn.addEventListener('click', function () {
    isOpen = false;
    panel.classList.remove('open');
  });

  function sendQuery(text) {
    if (!text || busy) return;
    busy = true;
    sendBtn.disabled = true;
    appendMessage('user', text);
    input.value = '';

    var botHandle = appendMessage('bot', '…');
    var fullText = '';
    var latestMeta = {};

    fetch(apiBase + '/api/widget/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        agentId: agentId,
        workspaceId: workspaceId,
        message: text,
        locale: locale,
        history: history.slice(-6),
        stream: true
      })
    })
      .then(function (res) {
        if (!res.ok || !res.body) {
          return res.json().then(function (errJson) {
            throw new Error((errJson && errJson.error) || 'Erreur serveur');
          });
        }
        var reader = res.body.getReader();
        var decoder = new TextDecoder();
        var buffer = '';

        function pump() {
          return reader.read().then(function (chunk) {
            if (chunk.done) return;
            buffer += decoder.decode(chunk.value, { stream: true });
            var lines = buffer.split('\\n');
            buffer = lines.pop() || '';
            var currentEvent = '';
            for (var i = 0; i < lines.length; i++) {
              var line = lines[i].trim();
              if (line.indexOf('event:') === 0) {
                currentEvent = line.slice(6).trim();
              } else if (line.indexOf('data:') === 0) {
                try {
                  var payload = JSON.parse(line.slice(5).trim());
                  if (currentEvent === 'meta') {
                    latestMeta = payload;
                  } else if (currentEvent === 'token' && payload.delta) {
                    fullText += payload.delta;
                    botHandle.setText(fullText);
                  } else if (currentEvent === 'done') {
                    botHandle.setMeta(Object.assign({}, latestMeta, payload));
                  } else if (currentEvent === 'error' && payload.error) {
                    botHandle.setText(payload.error);
                  }
                } catch (e) {}
              }
            }
            return pump();
          });
        }
        return pump();
      })
      .then(function () {
        if (fullText) {
          history.push({ role: 'user', text: text });
          history.push({ role: 'model', text: fullText });
        }
      })
      .catch(function (err) {
        botHandle.setText(err && err.message ? err.message : 'Erreur de connexion.');
      })
      .finally(function () {
        busy = false;
        sendBtn.disabled = false;
      });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    sendQuery(input.value.trim());
  });

  var mediaRec = null;
  var audioChunks = [];
  micBtn.addEventListener('click', function () {
    if (mediaRec && mediaRec.state === 'recording') {
      mediaRec.stop();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      audioChunks = [];
      mediaRec = new MediaRecorder(stream);
      micBtn.classList.add('rec');
      micBtn.textContent = '⏹';
      mediaRec.ondataavailable = function (ev) {
        if (ev.data && ev.data.size > 0) audioChunks.push(ev.data);
      };
      mediaRec.onstop = function () {
        micBtn.classList.remove('rec');
        micBtn.textContent = '🎤';
        stream.getTracks().forEach(function (t) { t.stop(); });
        var blob = new Blob(audioChunks, { type: mediaRec.mimeType || 'audio/webm' });
        var reader = new FileReader();
        reader.onload = function () {
          var dataUrl = typeof reader.result === 'string' ? reader.result : '';
          var b64 = dataUrl.indexOf(',') >= 0 ? dataUrl.split(',')[1] : dataUrl;
          fetch(apiBase + '/api/audio/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64: b64, mimeType: blob.type || 'audio/webm' })
          })
            .then(function (r) { return r.json(); })
            .then(function (d) {
              if (d && d.text) sendQuery(d.text);
            });
        };
        reader.readAsDataURL(blob);
      };
      mediaRec.start();
    }).catch(function () {});
  });
})();
`;
}
