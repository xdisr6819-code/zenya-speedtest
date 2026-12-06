(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const endpoint = "https://speed.cloudflare.com";
  const state = { running: false, history: [] };
  const WORKERS = 4;
  const DOWNLOAD_SECONDS = 5;
  const UPLOAD_SECONDS = 5;

  const setText = (id, value) => { $(id).textContent = value; };
  const format = (number, digits = 2) => Number.isFinite(number) ? number.toFixed(digits) : "--";

  function setStatus(message, status = "READY TO TEST") {
    setText("testMessage", message);
    setText("testState", status);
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
    for (let i = 0; i < 5; i++) samples.push(await timedPing());
    const average = samples.reduce((a, b) => a + b, 0) / samples.length;
    const differences = samples.slice(1).map((v, i) => Math.abs(v - samples[i]));
    const jitter = differences.reduce((a, b) => a + b, 0) / Math.max(1, differences.length);
    return { ping: average, jitter };
  }

  async function measureDownload(seconds = DOWNLOAD_SECONDS) {
    const start = performance.now();
    const deadline = start + seconds * 1000;
    let totalBytes = 0;

    async function worker() {
      while (performance.now() < deadline) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), Math.max(1, deadline - performance.now()));
        try {
          const response = await fetch(
            `${endpoint}/__down?bytes=25000000&cacheBust=${Date.now()}-${Math.random()}`,
            { cache: "no-store", signal: controller.signal }
          );
          if (!response.ok || !response.body) throw new Error("Download test failed");
          const reader = response.body.getReader();
          while (performance.now() < deadline) {
            const { done, value } = await reader.read();
            if (done) break;
            totalBytes += value.byteLength;
          }
          try { await reader.cancel(); } catch (_) {}
        } catch (error) {
          if (error.name !== "AbortError") throw error;
        } finally {
          clearTimeout(timeout);
        }
      }
    }

    await Promise.all(Array.from({ length: WORKERS }, () => worker()));
    const elapsed = (performance.now() - start) / 1000;
    return (totalBytes * 8) / elapsed / 1_000_000;
  }

  async function measureUpload(seconds = UPLOAD_SECONDS) {
    const start = performance.now();
    const deadline = start + seconds * 1000;
    let totalBytes = 0;
    const chunkSize = 4_000_000;

    function makePayload() {
      const payload = new Uint8Array(chunkSize);
      if (window.crypto && crypto.getRandomValues) {
        for (let i = 0; i < payload.length; i += 65536) {
          crypto.getRandomValues(payload.subarray(i, Math.min(i + 65536, payload.length)));
        }
      }
      return payload;
    }

    async function worker() {
      while (performance.now() < deadline) {
        const payload = makePayload();
        try {
          const response = await fetch(`${endpoint}/__up?cacheBust=${Date.now()}-${Math.random()}`, {
            method: "POST",
            body: payload,
            cache: "no-store"
          });
          if (!response.ok) throw new Error("Upload test failed");
          await response.arrayBuffer();
          totalBytes += payload.byteLength;
        } catch (error) {
          if (performance.now() < deadline) throw error;
          break;
        }
      }
    }

    await Promise.all(Array.from({ length: WORKERS }, () => worker()));
    const elapsed = (performance.now() - start) / 1000;
    return (totalBytes * 8) / elapsed / 1_000_000;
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
    setText("speedLabel", "PING");
    setText("speedValue", "--");
    setMetric("pingValue", "--");
    setMetric("jitterValue", "--");
    setMetric("downloadValue", "--");
    setMetric("uploadValue", "--");

    try {
      setStatus("กำลังวัดค่า Ping และ Jitter...", "PING TEST");
      const latency = await measurePing();
      setText("pingValue", format(latency.ping, 1));
      setText("jitterValue", format(latency.jitter, 1));

      setStatus(`กำลังทดสอบดาวน์โหลดประมาณ ${DOWNLOAD_SECONDS} วินาที (${WORKERS} การเชื่อมต่อ)...`, "DOWNLOAD TEST");
      setText("speedLabel", "DOWNLOAD");
      const download = await measureDownload();
      setText("downloadValue", format(download, 2));
      setText("speedValue", format(download, 1));

      setStatus(`กำลังทดสอบอัปโหลดประมาณ ${UPLOAD_SECONDS} วินาที (${WORKERS} การเชื่อมต่อ)...`, "UPLOAD TEST");
      setText("speedLabel", "UPLOAD");
      const upload = await measureUpload();
      setText("uploadValue", format(upload, 2));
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

  function setMetric(id, value) { setText(id, value); }

  $("startButton").addEventListener("click", runTest);
  $("clearHistory").addEventListener("click", () => {
    state.history = [];
    try { localStorage.removeItem("zenyaSpeedtestHistory"); } catch (_) {}
    renderHistory();
  });
  setText("year", new Date().getFullYear());
  try {
    const saved = JSON.parse(localStorage.getItem("zenyaSpeedtestHistory") || "[]");
    if (Array.isArray(saved)) state.history = saved.slice(0, 5);
  } catch (_) {}
  renderHistory();
  loadConnectionInfo();
})();
