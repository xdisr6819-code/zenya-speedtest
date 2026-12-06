(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const endpoint = "https://speed.cloudflare.com";
  const state = {
    running: false,
    history: []
  };

  const setText = (id, value) => { $(id).textContent = value; };
  const format = (number, digits = 2) => Number.isFinite(number) ? number.toFixed(digits) : "--";

  function setStatus(message, status = "READY TO TEST") {
    setText("testMessage", message);
    setText("testState", status);
  }

  function setMetric(id, value) {
    setText(id, value);
  }

  async function timedPing() {
    const start = performance.now();
    const response = await fetch(`${endpoint}/__down?bytes=0&cacheBust=${Date.now()}-${Math.random()}`, {
      cache: "no-store"
    });
    if (!response.ok) throw new Error("Ping request failed");
    await response.arrayBuffer();
    return performance.now() - start;
  }

  async function measurePing() {
    const samples = [];
    for (let i = 0; i < 5; i++) {
      samples.push(await timedPing());
    }
    const average = samples.reduce((a, b) => a + b, 0) / samples.length;
    const differences = samples.slice(1).map((v, i) => Math.abs(v - samples[i]));
    const jitter = differences.reduce((a, b) => a + b, 0) / Math.max(1, differences.length);
    return { ping: average, jitter };
  }

  async function measureDownload(bytes = 12_000_000) {
    const start = performance.now();
    const response = await fetch(`${endpoint}/__down?bytes=${bytes}&cacheBust=${Date.now()}-${Math.random()}`, {
      cache: "no-store"
    });
    if (!response.ok) throw new Error("Download test failed");
    const data = await response.arrayBuffer();
    const seconds = (performance.now() - start) / 1000;
    return (data.byteLength * 8) / seconds / 1_000_000;
  }

  async function measureUpload(bytes = 6_000_000) {
    const payload = new Uint8Array(bytes);
    if (window.crypto && crypto.getRandomValues) {
      // Randomized payload avoids misleading compression effects.
      for (let i = 0; i < payload.length; i += 65536) {
        crypto.getRandomValues(payload.subarray(i, Math.min(i + 65536, payload.length)));
      }
    }
    const start = performance.now();
    const response = await fetch(`${endpoint}/__up?cacheBust=${Date.now()}-${Math.random()}`, {
      method: "POST",
      body: payload,
      cache: "no-store"
    });
    if (!response.ok) throw new Error("Upload test failed");
    await response.arrayBuffer();
    const seconds = (performance.now() - start) / 1000;
    return (bytes * 8) / seconds / 1_000_000;
  }

  function renderHistory() {
    const container = $("historyList");
    container.replaceChildren();
    if (!state.history.length) {
      const empty = document.createElement("p");
      empty.className = "empty-history";
      empty.textContent = "ยังไม่มีประวัติการทดสอบ";
      container.appendChild(empty);
      return;
    }
    state.history.slice(0, 5).forEach((item) => {
      const row = document.createElement("div");
      row.className = "history-item";
      const date = document.createElement("span");
      date.textContent = item.date;
      const values = document.createElement("strong");
      values.textContent = `↓ ${item.down} / ↑ ${item.up} Mbps`;
      row.append(date, values);
      container.appendChild(row);
    });
  }

  function saveHistory(result) {
    const item = {
      date: new Date().toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" }),
      down: format(result.download, 1),
      up: format(result.upload, 1)
    };
    state.history.unshift(item);
    state.history = state.history.slice(0, 5);
    try { localStorage.setItem("zenyaSpeedtestHistory", JSON.stringify(state.history)); } catch (_) {}
    renderHistory();
  }

  function loadHistory() {
    try {
      const saved = JSON.parse(localStorage.getItem("zenyaSpeedtestHistory") || "[]");
      if (Array.isArray(saved)) state.history = saved.slice(0, 5);
    } catch (_) { state.history = []; }
    renderHistory();
  }

  async function loadConnectionInfo() {
    try {
      const response = await fetch("https://ipwho.is/", { cache: "no-store" });
      const data = await response.json();
      if (data.success) {
        setText("ipValue", data.ip || "--");
        setText("ispValue", data.connection?.isp || data.connection?.org || "--");
        setText("countryValue", data.country || "--");
      } else {
        setText("ipValue", "ไม่สามารถตรวจสอบได้");
      }
    } catch (_) {
      setText("ipValue", "ไม่สามารถตรวจสอบได้");
      setText("ispValue", "ข้อมูลไม่พร้อมใช้งาน");
    }
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    setText("connectionValue", connection?.effectiveType ? connection.effectiveType.toUpperCase() : "ไม่สามารถระบุได้");
  }

  async function runTest() {
    if (state.running) return;
    state.running = true;
    const button = $("startButton");
    button.disabled = true;
    $("speedRing").classList.add("running");
    setText("buttonText", "กำลังทดสอบ...");
    setText("speedLabel", "TESTING");
    setStatus("กำลังวัดค่า Ping และ Jitter...", "TESTING");

    try {
      const latency = await measurePing();
      setMetric("pingValue", format(latency.ping, 1));
      setMetric("jitterValue", format(latency.jitter, 1));

      setStatus("กำลังทดสอบความเร็วดาวน์โหลด...", "DOWNLOAD TEST");
      setText("speedLabel", "DOWNLOAD");
      const download = await measureDownload();
      setMetric("downloadValue", format(download, 2));
      setText("speedValue", format(download, 1));

      setStatus("กำลังทดสอบความเร็วอัปโหลด...", "UPLOAD TEST");
      setText("speedLabel", "UPLOAD");
      const upload = await measureUpload();
      setMetric("uploadValue", format(upload, 2));
      setText("speedValue", format(upload, 1));

      saveHistory({ download, upload });
      setText("speedLabel", "DOWNLOAD");
      setText("speedValue", format(download, 1));
      setStatus("ทดสอบเสร็จสมบูรณ์", "TEST COMPLETE");
    } catch (error) {
      console.error(error);
      setStatus("ทดสอบไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง", "TEST FAILED");
      setText("speedLabel", "ERROR");
      setText("speedValue", "--");
    } finally {
      state.running = false;
      button.disabled = false;
      $("speedRing").classList.remove("running");
      setText("buttonText", "ทดสอบอีกครั้ง");
    }
  }

  $("startButton").addEventListener("click", runTest);
  $("clearHistory").addEventListener("click", () => {
    state.history = [];
    try { localStorage.removeItem("zenyaSpeedtestHistory"); } catch (_) {}
    renderHistory();
  });
  setText("year", new Date().getFullYear());
  loadHistory();
  loadConnectionInfo();
})();
