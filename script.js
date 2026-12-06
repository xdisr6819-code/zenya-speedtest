(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const ENDPOINT = "https://speed.cloudflare.com";
  const WORKERS = 4;
  const PING_SAMPLES = 10;
  const DOWNLOAD_MS = 10000;
  const UPLOAD_MS = 10000;
  const HISTORY_KEY = "zenyaSpeedtestHistoryV2";
  const state = { running: false, history: [], latest: null, toastTimer: null };

  const fmt = (n, d = 2) => Number.isFinite(n) ? n.toFixed(d) : "—";
  const set = (id, value) => { $(id).textContent = value; };
  const mbps = bytes => bytes * 8 / 1e6;

  function toast(message) {
    const node = $("toast");
    node.textContent = message;
    node.classList.add("show");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => node.classList.remove("show"), 2400);
  }

  function phase(name, status, percent, label) {
    set("phaseText", name);
    set("testState", status);
    $("testState").className = "state-pill busy";
    set("progressLabel", label);
    set("progressPercent", `${Math.round(percent)}%`);
    $("progressFill").style.width = `${Math.max(0, Math.min(100, percent))}%`;
    $("phaseText").previousElementSibling.classList.add("active");
  }

  function gauge(value, label) {
    set("speedLabel", label);
    set("speedValue", fmt(value, 1));
    const circumference = 2 * Math.PI * 108;
    const fraction = Math.max(0, Math.min(1, value / 1000));
    $("gaugeProgress").style.strokeDasharray = `${circumference * .75 * fraction} ${circumference}`;
  }

  function resetMetrics() {
    ["pingValue","pingMin","downloadValue","uploadValue","jitterValue","downloadData","uploadData","lossValue"].forEach(id => set(id, "—"));
    gauge(NaN, "YOUR SPEED");
    $("gaugeProgress").style.strokeDasharray = "0 679";
    $("progressFill").style.width = "0%";
    set("progressPercent", "0%");
    set("progressLabel", "INITIALIZING");
  }

  async function fetchPing() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const start = performance.now();
    try {
      const response = await fetch(`${ENDPOINT}/__down?bytes=0&cacheBust=${crypto.randomUUID?.() || Math.random()}`, {
        cache: "no-store", signal: controller.signal
      });
      if (!response.ok) throw new Error("Ping request failed");
      await response.arrayBuffer();
      return { ms: performance.now() - start, ok: true };
    } catch (_) {
      return { ms: null, ok: false };
    } finally { clearTimeout(timer); }
  }

  async function testPing() {
    const samples = [];
    for (let i = 0; i < PING_SAMPLES; i++) {
      phase(`กำลังวัด Ping รอบที่ ${i + 1}/${PING_SAMPLES}`, "LATENCY TEST", 2 + (i + 1) / PING_SAMPLES * 13, "MEASURING LATENCY");
      samples.push(await fetchPing());
    }
    const good = samples.filter(s => s.ok).map(s => s.ms);
    if (good.length < 5) throw new Error("การเชื่อมต่อไปยังเซิร์ฟเวอร์ทดสอบไม่เสถียร");
    const avg = good.reduce((a,b) => a+b, 0) / good.length;
    const min = Math.min(...good);
    const diffs = good.slice(1).map((v,i) => Math.abs(v-good[i]));
    const jitter = diffs.length ? diffs.reduce((a,b)=>a+b,0)/diffs.length : 0;
    return { avg, min, jitter, loss: (samples.length-good.length)/samples.length*100 };
  }

  async function timedDownload(duration, onProgress = () => {}) {
    const start = performance.now();
    const endAt = start + duration;
    let bytes = 0;
    let firstError = null;
    const progressTimer = setInterval(() => onProgress(Math.min(100, (performance.now() - start) / duration * 100)), 200);
    async function worker() {
      while (performance.now() < endAt) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), Math.max(100, endAt - performance.now() + 1500));
        try {
          const url = `${ENDPOINT}/__down?bytes=25000000&cacheBust=${Date.now()}-${Math.random()}`;
          const response = await fetch(url, { cache: "no-store", signal: controller.signal });
          if (!response.ok || !response.body) throw new Error("Download endpoint unavailable");
          const reader = response.body.getReader();
          while (performance.now() < endAt) {
            const { done, value } = await reader.read();
            if (done) break;
            bytes += value.byteLength;
          }
          try { await reader.cancel(); } catch (_) {}
        } catch (e) {
          if (e.name !== "AbortError" && !firstError) firstError = e;
        } finally { clearTimeout(timeout); }
      }
    }
    try { await Promise.all(Array.from({length: WORKERS}, worker)); }
    finally { clearInterval(progressTimer); onProgress(100); }
    const elapsed = (performance.now()-start)/1000;
    if (!bytes) throw firstError || new Error("ไม่สามารถรับข้อมูลจากเซิร์ฟเวอร์ทดสอบได้");
    return { speed: mbps(bytes)/elapsed, bytes, elapsed };
  }

  function randomPayload(size) {
    const data = new Uint8Array(size);
    if (crypto?.getRandomValues) {
      for (let i=0; i<size; i+=65536) crypto.getRandomValues(data.subarray(i, Math.min(i+65536,size)));
    } else {
      for (let i=0; i<size; i++) data[i] = Math.random()*256;
    }
    return data;
  }

  async function timedUpload(duration, onProgress = () => {}) {
    const start = performance.now();
    const endAt = start + duration;
    let bytes = 0;
    let firstError = null;
    const progressTimer = setInterval(() => onProgress(Math.min(100, (performance.now() - start) / duration * 100)), 200);
    async function worker() {
      while (performance.now() < endAt) {
        const payload = randomPayload(2_000_000);
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        try {
          const response = await fetch(`${ENDPOINT}/__up?cacheBust=${Date.now()}-${Math.random()}`, {
            method: "POST", body: payload, cache: "no-store", signal: controller.signal
          });
          if (!response.ok) throw new Error("Upload endpoint unavailable");
          await response.arrayBuffer();
          bytes += payload.byteLength;
        } catch (e) {
          if (!firstError) firstError = e;
          if (performance.now() < endAt) await new Promise(r => setTimeout(r, 150));
        } finally { clearTimeout(timeout); }
      }
    }
    try { await Promise.all(Array.from({length: WORKERS}, worker)); }
    finally { clearInterval(progressTimer); onProgress(100); }
    const elapsed = (performance.now()-start)/1000;
    if (!bytes) throw firstError || new Error("ไม่สามารถส่งข้อมูลไปยังเซิร์ฟเวอร์ทดสอบได้");
    return { speed: mbps(bytes)/elapsed, bytes, elapsed };
  }

  function sizeText(bytes) {
    if (!Number.isFinite(bytes)) return "—";
    return bytes >= 1e9 ? `${(bytes/1e9).toFixed(2)} GB` : `${(bytes/1e6).toFixed(1)} MB`;
  }

  function renderHistory() {
    const list = $("historyList");
    list.replaceChildren();
    if (!state.history.length) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "ยังไม่มีประวัติการทดสอบ";
      list.append(empty);
      return;
    }
    state.history.slice(0,5).forEach(item => {
      const row = document.createElement("div");
      row.className = "history-row";
      const date = document.createElement("span");
      date.className = "history-date";
      date.textContent = item.date;
      const ping = document.createElement("span");
      ping.className = "history-date";
      ping.textContent = `PING ${item.ping} ms`;
      const speeds = document.createElement("div");
      speeds.className = "history-speeds";
      const down = document.createElement("span");
      down.textContent = `↓ ${item.download} Mbps`;
      const up = document.createElement("span");
      up.textContent = `↑ ${item.upload} Mbps`;
      speeds.append(down, up);
      row.append(date, ping, speeds);
      list.append(row);
    });
  }

  function loadHistory() {
    try {
      const saved = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
      if (Array.isArray(saved)) state.history = saved.slice(0,5);
    } catch (_) { state.history = []; }
    renderHistory();
  }

  function saveResult(result) {
    const item = {
      date: new Date().toLocaleString("th-TH", {dateStyle:"short",timeStyle:"short"}),
      download: fmt(result.download.speed,1),
      upload: fmt(result.upload.speed,1),
      ping: fmt(result.ping.avg,1),
      jitter: fmt(result.ping.jitter,1)
    };
    state.history.unshift(item);
    state.history = state.history.slice(0,5);
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history)); } catch (_) {}
    state.latest = result;
    renderHistory();
    $("copyResult").disabled = false;
    $("shareResult").disabled = false;
  }

  function resultText() {
    if (!state.latest) return "";
    const r = state.latest;
    return `ZENYA SPEEDTEST\nDownload: ${fmt(r.download.speed,2)} Mbps\nUpload: ${fmt(r.upload.speed,2)} Mbps\nPing: ${fmt(r.ping.avg,1)} ms\nJitter: ${fmt(r.ping.jitter,1)} ms\nTest server: Cloudflare\n${location.href}`;
  }

  async function copyResult() {
    try {
      await navigator.clipboard.writeText(resultText());
      toast("คัดลอกผลทดสอบแล้ว");
    } catch (_) { toast("เบราว์เซอร์ไม่อนุญาตให้คัดลอก"); }
  }

  async function shareResult() {
    const text = resultText();
    if (navigator.share) {
      try { await navigator.share({title:"ZENYA SPEEDTEST", text}); } catch (_) {}
    } else {
      await copyResult();
    }
  }

  async function loadConnection() {
    const badge = $("connectionBadge");
    try {
      const response = await fetch("https://ipwho.is/", {cache:"no-store"});
      if (!response.ok) throw new Error("IP lookup failed");
      const data = await response.json();
      if (!data.success) throw new Error("IP lookup failed");
      set("ipValue", data.ip || "—");
      set("ispValue", data.connection?.isp || data.connection?.org || "ไม่พบข้อมูล");
      set("countryValue", [data.city, data.region, data.country].filter(Boolean).join(", "));
      badge.textContent = "CONNECTED";
    } catch (_) {
      set("ipValue","ไม่สามารถตรวจสอบได้");
      set("ispValue","ไม่พบข้อมูล");
      set("countryValue","—");
      badge.textContent = "UNAVAILABLE";
    }
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    set("connectionValue", c?.effectiveType ? c.effectiveType.toUpperCase() : (navigator.onLine ? "ONLINE · TYPE UNKNOWN" : "OFFLINE"));
  }

  async function runTest() {
    if (state.running) return;
    if (!navigator.onLine) { toast("กรุณาเชื่อมต่ออินเทอร์เน็ตก่อนทดสอบ"); return; }
    state.running = true;
    const button = $("startButton");
    button.disabled = true;
    set("buttonText","กำลังทดสอบ...");
    $("phaseText").previousElementSibling.classList.add("active");
    resetMetrics();
    set("testState", "RUNNING");
    $("testState").className = "state-pill busy";

    try {
      const ping = await testPing();
      set("pingValue",fmt(ping.avg,1));
      set("pingMin",fmt(ping.min,1));
      set("jitterValue",fmt(ping.jitter,1));
      set("lossValue",fmt(ping.loss,0));

      phase("กำลังทดสอบความเร็วดาวน์โหลด · 10 วินาที", "DOWNLOAD", 18, "DOWNLOAD THROUGHPUT");
      set("speedLabel","DOWNLOAD");
      const download = await timedDownload(DOWNLOAD_MS, p => {
        const overall = 18 + p * 0.42;
        set("progressLabel", "DOWNLOAD THROUGHPUT");
        set("progressPercent", `${Math.round(overall)}%`);
        $("progressFill").style.width = `${overall}%`;
      });
      set("downloadValue",fmt(download.speed,2));
      set("downloadData",sizeText(download.bytes));
      gauge(download.speed,"DOWNLOAD");

      phase("กำลังทดสอบความเร็วอัปโหลด · 10 วินาที", "UPLOAD", 61, "UPLOAD THROUGHPUT");
      set("speedLabel","UPLOAD");
      const upload = await timedUpload(UPLOAD_MS, p => {
        const overall = 61 + p * 0.38;
        set("progressLabel", "UPLOAD THROUGHPUT");
        set("progressPercent", `${Math.round(overall)}%`);
        $("progressFill").style.width = `${overall}%`;
      });
      set("uploadValue",fmt(upload.speed,2));
      set("uploadData",sizeText(upload.bytes));
      gauge(upload.speed,"UPLOAD");

      const result = {ping,download,upload,completedAt:new Date().toISOString()};
      saveResult(result);
      set("testState","COMPLETE");
      $("testState").className = "state-pill";
      set("phaseText","ทดสอบเสร็จสมบูรณ์ · ผลลัพธ์ถูกบันทึกแล้ว");
      set("progressLabel","TEST COMPLETED");
      set("progressPercent","100%");
      $("progressFill").style.width = "100%";
      $("phaseText").previousElementSibling.classList.remove("active");
      set("buttonText","ทดสอบอีกครั้ง");
    } catch (error) {
      console.error(error);
      set("testState","TEST ERROR");
      $("testState").className = "state-pill error";
      set("phaseText",error.message || "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง");
      set("progressLabel","TEST INTERRUPTED");
      $("phaseText").previousElementSibling.classList.remove("active");
      set("buttonText","ลองทดสอบอีกครั้ง");
      toast("การทดสอบไม่สำเร็จ ตรวจสอบการเชื่อมต่อแล้วลองใหม่");
    } finally {
      state.running = false;
      button.disabled = false;
    }
  }

  $("startButton").addEventListener("click",runTest);
  $("clearHistory").addEventListener("click",()=>{
    state.history=[];
    try {localStorage.removeItem(HISTORY_KEY);} catch (_) {}
    renderHistory();
    toast("ล้างประวัติแล้ว");
  });
  $("copyResult").addEventListener("click",copyResult);
  $("shareResult").addEventListener("click",shareResult);
  set("year",new Date().getFullYear());
  loadHistory();
  loadConnection();
  window.addEventListener("online",()=>toast("กลับมาเชื่อมต่ออินเทอร์เน็ตแล้ว"));
  window.addEventListener("offline",()=>toast("การเชื่อมต่ออินเทอร์เน็ตขาดหาย"));
})();