(() => {
  "use strict";

  const input = document.getElementById("qr-value");
  const clear = document.getElementById("qr-clear");
  const colors = document.querySelector(".qr-colors");
  const image = document.getElementById("qr-image");
  const status = document.getElementById("qr-status");
  const png = document.getElementById("qr-png");
  const svg = document.getElementById("qr-svg");
  const canvas = document.createElement("canvas");
  const size = 1024;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  let vector = "";

  // Share the same geometry between both formats. Leave at least four white
  // modules on each side and keep every edge on a whole PNG pixel.
  function draw(qr, color) {
    const unit = Math.floor(size / (qr.size + 8));
    const offset = Math.floor((size - qr.size * unit) / 2);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = color;
    let path = "";
    for (let y = 0; y < qr.size; y++) {
      for (let x = 0; x < qr.size;) {
        if (!qr.getModule(x, y)) {
          x++;
          continue;
        }
        const start = x;
        while (x < qr.size && qr.getModule(x, y)) x++;
        const left = offset + start * unit;
        const top = offset + y * unit;
        const width = (x - start) * unit;
        ctx.fillRect(left, top, width, unit);
        path += `M${left} ${top}h${width}v${unit}h-${width}z`;
      }
    }
    vector = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">
  <rect width="100%" height="100%" fill="white"/>
  <path fill="${color}" d="${path}"/>
</svg>`;
    image.src = canvas.toDataURL("image/png");
  }

  function showMessage(message, invalid = false) {
    image.hidden = true;
    image.removeAttribute("src");
    vector = "";
    png.disabled = svg.disabled = true;
    status.textContent = message;
    status.classList.toggle("error", invalid);
    input.setAttribute("aria-invalid", String(invalid));
  }

  function generate() {
    const value = input.value;
    clear.disabled = !value;
    const tooLong = "内容过长，请缩短后再试";
    // Version 40 at level M can hold at most 5596 digits. The encoder checks
    // the lower limits for other modes, including multibyte UTF-8.
    if (value.length > 5596) return showMessage(tooLong, true);
    if (!value.trim()) return showMessage("输入网址或文字即可生成");
    try {
      const { QrCode, QrSegment } = window.qrcodegen;
      const segments = QrSegment.makeSegments(value);
      // ECI 26 explicitly identifies UTF-8 for Chinese text and emoji.
      if (/[^\x00-\x7f]/.test(value)) segments.unshift(QrSegment.makeEci(26));
      const qr = QrCode.encodeSegments(segments, QrCode.Ecc.MEDIUM);
      const color = colors.querySelector(":checked").style.getPropertyValue("--ink").trim();
      draw(qr, color);
      status.textContent = "";
      status.classList.remove("error");
      input.setAttribute("aria-invalid", "false");
      image.hidden = false;
      png.disabled = svg.disabled = false;
    } catch (error) {
      if (error.message === "Data too long") return showMessage(tooLong, true);
      showMessage("生成失败，请刷新页面后重试", true);
    }
  }

  function download(url, filename) {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
  }

  png.addEventListener("click", () => download(image.src, "qrcode.png"));
  svg.addEventListener("click", () => {
    const url = URL.createObjectURL(new Blob([vector], { type: "image/svg+xml" }));
    download(url, "qrcode.svg");
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  });
  clear.addEventListener("click", () => {
    input.value = "";
    generate();
    input.focus();
  });
  input.addEventListener("focus", () => {
    if (input.value === input.defaultValue) input.select();
  }, { once: true });
  input.addEventListener("input", generate);
  colors.addEventListener("change", generate);
  generate();
})();
