import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { deflateSync } from "node:zlib";

const sizes = [16, 32, 48, 128];
const outputDir = resolve("public/icons");

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuffer = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  const checksum = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  checksum.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, checksum]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * (width * 4 + 1);
    rows[rowOffset] = 0;
    rgba.copy(rows, rowOffset + 1, y * width * 4, (y + 1) * width * 4);
  }

  return Buffer.concat([signature, chunk("IHDR", ihdr), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}

function blendPixel(buffer, width, x, y, color, alpha = 1) {
  if (x < 0 || y < 0 || x >= width || y >= width || alpha <= 0) return;

  const offset = (y * width + x) * 4;
  const sourceAlpha = Math.max(0, Math.min(1, alpha)) * (color[3] / 255);
  const targetAlpha = buffer[offset + 3] / 255;
  const outputAlpha = sourceAlpha + targetAlpha * (1 - sourceAlpha);

  if (outputAlpha === 0) return;

  for (let channel = 0; channel < 3; channel += 1) {
    const source = color[channel] / 255;
    const target = buffer[offset + channel] / 255;
    buffer[offset + channel] = Math.round(((source * sourceAlpha + target * targetAlpha * (1 - sourceAlpha)) / outputAlpha) * 255);
  }
  buffer[offset + 3] = Math.round(outputAlpha * 255);
}

function drawRoundedRect(buffer, width, x, y, w, h, radius, color) {
  for (let py = Math.floor(y); py < Math.ceil(y + h); py += 1) {
    for (let px = Math.floor(x); px < Math.ceil(x + w); px += 1) {
      const nearestX = Math.max(x + radius, Math.min(px + 0.5, x + w - radius));
      const nearestY = Math.max(y + radius, Math.min(py + 0.5, y + h - radius));
      const distance = Math.hypot(px + 0.5 - nearestX, py + 0.5 - nearestY);
      if (distance <= radius) {
        blendPixel(buffer, width, px, py, color, Math.min(1, radius - distance + 0.5));
      }
    }
  }
}

function distanceToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lengthSquared));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function drawCapsuleLine(buffer, width, x1, y1, x2, y2, thickness, color) {
  const radius = thickness / 2;
  const minX = Math.floor(Math.min(x1, x2) - radius - 1);
  const maxX = Math.ceil(Math.max(x1, x2) + radius + 1);
  const minY = Math.floor(Math.min(y1, y2) - radius - 1);
  const maxY = Math.ceil(Math.max(y1, y2) + radius + 1);

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const distance = distanceToSegment(x + 0.5, y + 0.5, x1, y1, x2, y2);
      if (distance <= radius) {
        blendPixel(buffer, width, x, y, color, Math.min(1, radius - distance + 0.5));
      }
    }
  }
}

function drawCircle(buffer, width, cx, cy, radius, color) {
  for (let y = Math.floor(cy - radius - 1); y <= Math.ceil(cy + radius + 1); y += 1) {
    for (let x = Math.floor(cx - radius - 1); x <= Math.ceil(cx + radius + 1); x += 1) {
      const distance = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (distance <= radius) {
        blendPixel(buffer, width, x, y, color, Math.min(1, radius - distance + 0.5));
      }
    }
  }
}

function renderIcon(size) {
  const scale = 4;
  const canvasSize = size * scale;
  const buffer = Buffer.alloc(canvasSize * canvasSize * 4);
  const unit = canvasSize / 128;

  const teal = [0, 166, 184, 255];
  const tealDark = [0, 124, 140, 255];
  const white = [255, 255, 255, 255];
  const coral = [234, 75, 63, 255];

  drawRoundedRect(buffer, canvasSize, 8 * unit, 8 * unit, 112 * unit, 112 * unit, 26 * unit, teal);
  drawRoundedRect(buffer, canvasSize, 8 * unit, 8 * unit, 112 * unit, 112 * unit, 26 * unit, tealDark.map((value, index) => (index === 3 ? 70 : value)));
  drawCapsuleLine(buffer, canvasSize, 54 * unit, 31 * unit, 34 * unit, 97 * unit, 12 * unit, white);
  drawCapsuleLine(buffer, canvasSize, 76 * unit, 31 * unit, 56 * unit, 97 * unit, 12 * unit, white);
  drawCapsuleLine(buffer, canvasSize, 76 * unit, 66 * unit, 101 * unit, 66 * unit, 11 * unit, white);
  drawCircle(buffer, canvasSize, 93 * unit, 90 * unit, 14 * unit, coral);
  drawCapsuleLine(buffer, canvasSize, 93 * unit, 80 * unit, 93 * unit, 100 * unit, 5 * unit, white);
  drawCapsuleLine(buffer, canvasSize, 83 * unit, 90 * unit, 103 * unit, 90 * unit, 5 * unit, white);

  const output = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const channels = [0, 0, 0, 0];
      for (let sy = 0; sy < scale; sy += 1) {
        for (let sx = 0; sx < scale; sx += 1) {
          const sourceOffset = ((y * scale + sy) * canvasSize + x * scale + sx) * 4;
          for (let channel = 0; channel < 4; channel += 1) {
            channels[channel] += buffer[sourceOffset + channel];
          }
        }
      }
      const targetOffset = (y * size + x) * 4;
      for (let channel = 0; channel < 4; channel += 1) {
        output[targetOffset + channel] = Math.round(channels[channel] / (scale * scale));
      }
    }
  }

  return encodePng(size, size, output);
}

mkdirSync(outputDir, { recursive: true });

for (const size of sizes) {
  const file = resolve(outputDir, `icon-${size}.png`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, renderIcon(size));
  process.stdout.write(`Wrote ${file}\n`);
}
