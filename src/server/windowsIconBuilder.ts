import sharp from 'sharp';

/**
 * Generates the official ZapSaaSPro Mascot multi-resolution Windows `.ico` file
 * (16x16, 32x32, 48x48 32-bit BGRA DIB BMPs + 256x256 PNG) and extracts the raw
 * icon entries so they can be embedded both:
 *  1) Directly inside the compiled `.exe` PE32+ `.rsrc` Resource Section (RT_ICON + RT_GROUP_ICON)
 *  2) Extracted as `zapsaaspro.ico` for Desktop Shortcut & Windows System Tray (NotifyIcon)
 *
 * Uses 32-bit DIB BMP for <=48px (100% compatible with .NET System.Drawing.Icon & NotifyIcon)
 * and PNG for 256x256 (crisp high-DPI Windows 10/11 Explorer desktop/taskbar icon).
 */

export interface WindowsIconImageEntry {
  width: number;
  height: number;
  bitCount: number;
  data: Buffer;
}

export interface BuiltWindowsIconSet {
  icoBuffer: Buffer;
  entries: WindowsIconImageEntry[];
}

/**
 * Crisp vector SVG of the ZapSaaSPro Verdinho mascot badge with Laranjinha companion spark.
 */
export function buildZapSaaSProMascotIconSvg(): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#047857"/>
      <stop offset="52%" stop-color="#10b981"/>
      <stop offset="100%" stop-color="#34d399"/>
    </linearGradient>
    <linearGradient id="bodyGrad" x1="0.2" y1="0" x2="0.8" y2="1">
      <stop offset="0%" stop-color="#6ee7b7"/>
      <stop offset="55%" stop-color="#34d399"/>
      <stop offset="100%" stop-color="#059669"/>
    </linearGradient>
    <linearGradient id="orangeGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#fdba74"/>
      <stop offset="100%" stop-color="#f97316"/>
    </linearGradient>
    <filter id="softShadow" x="-15%" y="-15%" width="130%" height="130%">
      <feDropShadow dx="0" dy="6" stdDeviation="7" flood-color="#064e3b" flood-opacity="0.35"/>
    </filter>
  </defs>

  <!-- Rounded modern Windows app squircle -->
  <rect x="12" y="12" width="232" height="232" rx="56" fill="url(#bgGrad)"/>
  <rect x="16" y="16" width="224" height="224" rx="52" fill="none" stroke="#ffffff" stroke-opacity="0.24" stroke-width="4"/>

  <!-- Subtle top gloss -->
  <ellipse cx="128" cy="54" rx="84" ry="26" fill="#ffffff" fill-opacity="0.14"/>

  <!-- Little feet under Verdinho -->
  <ellipse cx="100" cy="212" rx="16" ry="9" fill="#065f46"/>
  <ellipse cx="156" cy="212" rx="16" ry="9" fill="#065f46"/>

  <!-- Headset band -->
  <path d="M58 134 C58 76, 198 76, 198 134" fill="none" stroke="#064e3b" stroke-width="14" stroke-linecap="round"/>
  <rect x="44" y="114" width="24" height="44" rx="12" fill="#065f46" stroke="#ecfdf5" stroke-width="3"/>
  <rect x="188" y="114" width="24" height="44" rx="12" fill="#065f46" stroke="#ecfdf5" stroke-width="3"/>

  <!-- Main Verdinho mascot round head -->
  <circle cx="128" cy="136" r="68" fill="url(#bodyGrad)" stroke="#ecfdf5" stroke-width="5" filter="url(#softShadow)"/>

  <!-- Expressive rosy cheeks -->
  <ellipse cx="86" cy="150" rx="10" ry="6" fill="#fb923c" fill-opacity="0.55"/>
  <ellipse cx="170" cy="150" rx="10" ry="6" fill="#fb923c" fill-opacity="0.55"/>

  <!-- Friendly big eyes -->
  <circle cx="104" cy="126" r="16" fill="#ffffff"/>
  <circle cx="152" cy="126" r="16" fill="#ffffff"/>
  <circle cx="107" cy="126" r="9" fill="#0f172a"/>
  <circle cx="155" cy="126" r="9" fill="#0f172a"/>
  <circle cx="110" cy="121" r="3.8" fill="#ffffff"/>
  <circle cx="158" cy="121" r="3.8" fill="#ffffff"/>

  <!-- Happy smile -->
  <path d="M106 154 Q128 175 150 154" fill="none" stroke="#064e3b" stroke-width="7.5" stroke-linecap="round"/>

  <!-- Headset microphone boom -->
  <path d="M196 148 Q192 176 154 176" fill="none" stroke="#064e3b" stroke-width="6" stroke-linecap="round"/>
  <circle cx="150" cy="176" r="6" fill="#fb923c" stroke="#ffffff" stroke-width="2"/>

  <!-- Laranjinha mini companion badge at top-right -->
  <circle cx="196" cy="64" r="24" fill="url(#orangeGrad)" stroke="#ffffff" stroke-width="4"/>
  <circle cx="196" cy="62" r="8" fill="#ffffff"/>
  <circle cx="197" cy="62" r="4.5" fill="#0f172a"/>
  <circle cx="199" cy="60" r="1.8" fill="#ffffff"/>
</svg>`;
}

/**
 * Encodes raw RGBA pixels into a Windows ICON 32-bit BGRA DIB (BITMAPINFOHEADER + bottom-up BGRA + AND mask).
 */
function encodeRgbaAsIconDib(rgba: Buffer, width: number, height: number): Buffer {
  const headerSize = 40;
  const xorRowBytes = width * 4;
  const xorSize = xorRowBytes * height;
  const andRowBytes = Math.ceil(width / 32) * 4;
  const andSize = andRowBytes * height;

  const dib = Buffer.alloc(headerSize + xorSize + andSize, 0);

  // BITMAPINFOHEADER
  dib.writeUInt32LE(headerSize, 0); // biSize
  dib.writeInt32LE(width, 4); // biWidth
  dib.writeInt32LE(height * 2, 8); // biHeight (doubled for XOR + AND masks per ICO spec)
  dib.writeUInt16LE(1, 12); // biPlanes
  dib.writeUInt16LE(32, 14); // biBitCount
  dib.writeUInt32LE(0, 16); // biCompression = BI_RGB
  dib.writeUInt32LE(xorSize + andSize, 20); // biSizeImage

  // Bottom-up BGRA pixel rows + 1-bit transparency AND mask
  const xorOffset = headerSize;
  const andOffset = headerSize + xorSize;

  for (let y = 0; y < height; y += 1) {
    const srcY = height - 1 - y;
    for (let x = 0; x < width; x += 1) {
      const srcIdx = (srcY * width + x) * 4;
      const r = rgba[srcIdx];
      const g = rgba[srcIdx + 1];
      const b = rgba[srcIdx + 2];
      const a = rgba[srcIdx + 3];

      const dstIdx = xorOffset + y * xorRowBytes + x * 4;
      dib[dstIdx] = b;
      dib[dstIdx + 1] = g;
      dib[dstIdx + 2] = r;
      dib[dstIdx + 3] = a;

      if (a < 128) {
        const byteIdx = andOffset + y * andRowBytes + (x >> 3);
        dib[byteIdx] |= 0x80 >>> (x & 7);
      }
    }
  }

  return dib;
}

/**
 * Packs WindowsIconImageEntry array into a standard `.ico` binary buffer.
 */
function packIcoBuffer(entries: WindowsIconImageEntry[]): Buffer {
  const dirSize = 6 + entries.length * 16;
  const header = Buffer.alloc(dirSize, 0);
  header.writeUInt16LE(0, 0); // idReserved
  header.writeUInt16LE(1, 2); // idType = 1 (ICON)
  header.writeUInt16LE(entries.length, 4); // idCount

  let offset = dirSize;
  for (let i = 0; i < entries.length; i += 1) {
    const e = entries[i];
    const base = 6 + i * 16;
    header.writeUInt8(e.width >= 256 ? 0 : e.width, base + 0);
    header.writeUInt8(e.height >= 256 ? 0 : e.height, base + 1);
    header.writeUInt8(0, base + 2); // bColorCount
    header.writeUInt8(0, base + 3); // bReserved
    header.writeUInt16LE(1, base + 4); // wPlanes
    header.writeUInt16LE(e.bitCount, base + 6); // wBitCount
    header.writeUInt32LE(e.data.length, base + 8); // dwBytesInRes
    header.writeUInt32LE(offset, base + 12); // dwImageOffset
    offset += e.data.length;
  }

  return Buffer.concat([header, ...entries.map((e) => e.data)]);
}

let cachedIconSetPromise: Promise<BuiltWindowsIconSet> | null = null;

/**
 * Renders and caches the official ZapSaaSPro mascot multi-resolution `.ico` set.
 */
export async function getZapSaaSProWindowsIconSet(): Promise<BuiltWindowsIconSet> {
  if (!cachedIconSetPromise) {
    cachedIconSetPromise = (async () => {
      const svgBuf = Buffer.from(buildZapSaaSProMascotIconSvg(), 'utf-8');
      const entries: WindowsIconImageEntry[] = [];

      // 16, 32, 48 as 32-bit BGRA DIB BMPs (guaranteed compatible with .NET NotifyIcon & Win32)
      for (const size of [16, 32, 48]) {
        const { data } = await sharp(svgBuf)
          .resize(size, size)
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        entries.push({
          width: size,
          height: size,
          bitCount: 32,
          data: encodeRgbaAsIconDib(data, size, size),
        });
      }

      // 256x256 as compressed PNG (crisp high-DPI Windows 10/11 Explorer icon)
      const png256 = await sharp(svgBuf)
        .resize(256, 256)
        .png({ compressionLevel: 9 })
        .toBuffer();
      entries.push({
        width: 256,
        height: 256,
        bitCount: 32,
        data: png256,
      });

      return {
        icoBuffer: packIcoBuffer(entries),
        entries,
      };
    })();
  }
  return cachedIconSetPromise;
}

/**
 * Builds a valid Windows PE32+ `.rsrc` Resource Section containing RT_ICON (3) and RT_GROUP_ICON (14)
 * pointing to our multi-resolution ZapSaaSPro Mascot icon entries so Windows Explorer displays
 * our custom mascot icon directly on the `.exe` file!
 */
export function buildPeIconResourceSection(
  entries: WindowsIconImageEntry[],
  rsrcRva: number,
  fileAlignment = 0x200,
): { buffer: Buffer; virtualSize: number } {
  const iconCount = entries.length;

  // Build GRPICONDIR binary payload (6 + iconCount * 14 bytes)
  const grpDir = Buffer.alloc(6 + iconCount * 14, 0);
  grpDir.writeUInt16LE(0, 0); // idReserved
  grpDir.writeUInt16LE(1, 2); // idType = 1 (ICON)
  grpDir.writeUInt16LE(iconCount, 4); // idCount
  for (let i = 0; i < iconCount; i += 1) {
    const e = entries[i];
    const off = 6 + i * 14;
    grpDir.writeUInt8(e.width >= 256 ? 0 : e.width, off + 0);
    grpDir.writeUInt8(e.height >= 256 ? 0 : e.height, off + 1);
    grpDir.writeUInt8(0, off + 2);
    grpDir.writeUInt8(0, off + 3);
    grpDir.writeUInt16LE(1, off + 4); // wPlanes
    grpDir.writeUInt16LE(e.bitCount, off + 6); // wBitCount
    grpDir.writeUInt32LE(e.data.length, off + 8); // dwBytesInRes
    grpDir.writeUInt16LE(i + 1, off + 12); // nID (matches RT_ICON ID 1..N)
  }

  // Compute exact offsets inside .rsrc:
  // Level 1 (Root): 16 + 2*8 = 32 bytes (Type 3 = RT_ICON, Type 14 = RT_GROUP_ICON)
  const rootOff = 0;
  const rootSize = 16 + 2 * 8;

  // Level 2 for RT_ICON: 16 + iconCount*8
  const rtIconDirOff = rootOff + rootSize;
  const rtIconDirSize = 16 + iconCount * 8;

  // Level 2 for RT_GROUP_ICON: 16 + 1*8 = 24
  const rtGroupDirOff = rtIconDirOff + rtIconDirSize;
  const rtGroupDirSize = 16 + 1 * 8;

  // Level 3 (Language 0x0409) directories: iconCount for RT_ICON + 1 for RT_GROUP_ICON
  const langDirSize = 16 + 1 * 8; // 24 bytes each
  const rtIconLangOffs: number[] = [];
  let cursor = rtGroupDirOff + rtGroupDirSize;
  for (let i = 0; i < iconCount; i += 1) {
    rtIconLangOffs.push(cursor);
    cursor += langDirSize;
  }
  const rtGroupLangOff = cursor;
  cursor += langDirSize;

  // IMAGE_RESOURCE_DATA_ENTRY structs (16 bytes each): iconCount + 1
  const rtIconDataEntryOffs: number[] = [];
  for (let i = 0; i < iconCount; i += 1) {
    rtIconDataEntryOffs.push(cursor);
    cursor += 16;
  }
  const rtGroupDataEntryOff = cursor;
  cursor += 16;

  // Align raw resource payloads to 8 bytes
  cursor = Math.ceil(cursor / 8) * 8;
  const rtIconPayloadOffs: number[] = [];
  for (let i = 0; i < iconCount; i += 1) {
    rtIconPayloadOffs.push(cursor);
    cursor += Math.ceil(entries[i].data.length / 4) * 4;
  }
  const rtGroupPayloadOff = cursor;
  cursor += Math.ceil(grpDir.length / 4) * 4;

  const virtualSize = cursor;
  const rawSize = Math.ceil(virtualSize / fileAlignment) * fileAlignment;
  const buf = Buffer.alloc(rawSize, 0);

  const writeDirHeader = (off: number, idEntryCount: number) => {
    buf.writeUInt32LE(0, off + 0); // Characteristics
    buf.writeUInt32LE(0, off + 4); // TimeDateStamp
    buf.writeUInt16LE(0, off + 8); // MajorVersion
    buf.writeUInt16LE(0, off + 10); // MinorVersion
    buf.writeUInt16LE(0, off + 12); // NumberOfNamedEntries
    buf.writeUInt16LE(idEntryCount, off + 14); // NumberOfIdEntries
  };

  const writeDirEntry = (off: number, id: number, targetOffset: number, isSubdir: boolean) => {
    buf.writeUInt32LE(id >>> 0, off + 0);
    buf.writeUInt32LE((targetOffset | (isSubdir ? 0x80000000 : 0)) >>> 0, off + 4);
  };

  const writeDataEntry = (off: number, dataOffsetInRsrc: number, size: number) => {
    buf.writeUInt32LE((rsrcRva + dataOffsetInRsrc) >>> 0, off + 0); // OffsetToData (RVA!)
    buf.writeUInt32LE(size >>> 0, off + 4); // Size
    buf.writeUInt32LE(0, off + 8); // CodePage
    buf.writeUInt32LE(0, off + 12); // Reserved
  };

  // Level 1: Root (sorted by ID: 3 then 14)
  writeDirHeader(rootOff, 2);
  writeDirEntry(rootOff + 16, 3, rtIconDirOff, true); // RT_ICON
  writeDirEntry(rootOff + 24, 14, rtGroupDirOff, true); // RT_GROUP_ICON

  // Level 2: RT_ICON IDs 1..N
  writeDirHeader(rtIconDirOff, iconCount);
  for (let i = 0; i < iconCount; i += 1) {
    writeDirEntry(rtIconDirOff + 16 + i * 8, i + 1, rtIconLangOffs[i], true);
  }

  // Level 2: RT_GROUP_ICON ID 1
  writeDirHeader(rtGroupDirOff, 1);
  writeDirEntry(rtGroupDirOff + 16, 1, rtGroupLangOff, true);

  // Level 3: Language 0x0409 (en-US) -> Data Entries
  for (let i = 0; i < iconCount; i += 1) {
    writeDirHeader(rtIconLangOffs[i], 1);
    writeDirEntry(rtIconLangOffs[i] + 16, 0x0409, rtIconDataEntryOffs[i], false);
    writeDataEntry(rtIconDataEntryOffs[i], rtIconPayloadOffs[i], entries[i].data.length);
    entries[i].data.copy(buf, rtIconPayloadOffs[i]);
  }

  writeDirHeader(rtGroupLangOff, 1);
  writeDirEntry(rtGroupLangOff + 16, 0x0409, rtGroupDataEntryOff, false);
  writeDataEntry(rtGroupDataEntryOff, rtGroupPayloadOff, grpDir.length);
  grpDir.copy(buf, rtGroupPayloadOff);

  return { buffer: buf, virtualSize };
}
