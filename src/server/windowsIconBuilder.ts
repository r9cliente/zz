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

export interface PeVersionInfoInput {
  companyName: string;
  fileDescription: string;
  fileVersion?: string;
  productName: string;
  productVersion?: string;
  internalName: string;
  originalFilename: string;
  legalCopyright?: string;
}

function padBuffer4(buf: Buffer): Buffer {
  const rem = buf.length % 4;
  return rem === 0 ? buf : Buffer.concat([buf, Buffer.alloc(4 - rem, 0)]);
}

function encodeVersionStruct(
  key: string,
  valueBytes: Buffer,
  isTextValue: boolean,
  children: Buffer[] = [],
): Buffer {
  const keyBuf = Buffer.from(`${key}\0`, 'utf16le');
  const headerLen = 6 + keyBuf.length;
  const headerPadded = Math.ceil(headerLen / 4) * 4;
  const valLenUnits = isTextValue ? Math.floor(valueBytes.length / 2) : valueBytes.length;

  const valSection = valueBytes.length > 0 ? padBuffer4(valueBytes) : Buffer.alloc(0);
  const childrenBuf = children.length > 0 ? Buffer.concat(children.map((c) => padBuffer4(c))) : Buffer.alloc(0);
  const totalLen = headerPadded + valSection.length + childrenBuf.length;

  const out = Buffer.alloc(totalLen, 0);
  out.writeUInt16LE(totalLen, 0);
  out.writeUInt16LE(valLenUnits, 2);
  out.writeUInt16LE(isTextValue ? 1 : 0, 4);
  keyBuf.copy(out, 6);
  if (valSection.length > 0) valSection.copy(out, headerPadded);
  if (childrenBuf.length > 0) childrenBuf.copy(out, headerPadded + valSection.length);
  return out;
}

function parseQuadVersion(raw?: string): [number, number, number, number] {
  const nums = String(raw || '4.1.0.0')
    .split('.')
    .map((n) => Math.max(0, Math.min(65535, Number.parseInt(n, 10) || 0)));
  return [nums[0] ?? 4, nums[1] ?? 1, nums[2] ?? 0, nums[3] ?? 0];
}

export function buildVsVersionInfoPayload(info: PeVersionInfoInput): Buffer {
  const [fMaj, fMin, fPat, fBld] = parseQuadVersion(info.fileVersion);
  const [pMaj, pMin, pPat, pBld] = parseQuadVersion(info.productVersion ?? info.fileVersion);

  const fixedInfo = Buffer.alloc(52, 0);
  fixedInfo.writeUInt32LE(0xfeef04bd, 0); // dwSignature
  fixedInfo.writeUInt32LE(0x00010000, 4); // dwStrucVersion
  fixedInfo.writeUInt32LE(((fMaj & 0xffff) << 16) | (fMin & 0xffff), 8);
  fixedInfo.writeUInt32LE(((fPat & 0xffff) << 16) | (fBld & 0xffff), 12);
  fixedInfo.writeUInt32LE(((pMaj & 0xffff) << 16) | (pMin & 0xffff), 16);
  fixedInfo.writeUInt32LE(((pPat & 0xffff) << 16) | (pBld & 0xffff), 20);
  fixedInfo.writeUInt32LE(0x3f, 24); // dwFileFlagsMask
  fixedInfo.writeUInt32LE(0, 28); // dwFileFlags
  fixedInfo.writeUInt32LE(0x00040004, 32); // VOS_NT_WINDOWS32
  fixedInfo.writeUInt32LE(1, 36); // VFT_APP
  fixedInfo.writeUInt32LE(0, 40); // VFT2_UNKNOWN

  const strPairs: Array<[string, string]> = [
    ['CompanyName', info.companyName.slice(0, 120)],
    ['FileDescription', info.fileDescription.slice(0, 160)],
    ['FileVersion', info.fileVersion || '4.1.0.0'],
    ['InternalName', info.internalName.slice(0, 80)],
    ['LegalCopyright', info.legalCopyright || `© ${new Date().getFullYear()} ${info.companyName}`],
    ['OriginalFilename', info.originalFilename.slice(0, 120)],
    ['ProductName', info.productName.slice(0, 120)],
    ['ProductVersion', info.productVersion || info.fileVersion || '4.1.0.0'],
  ];

  const stringChildren = strPairs.map(([k, v]) =>
    encodeVersionStruct(k, Buffer.from(`${v}\0`, 'utf16le'), true),
  );
  const langTable = encodeVersionStruct('040904b0', Buffer.alloc(0), true, stringChildren);
  const stringFileInfo = encodeVersionStruct('StringFileInfo', Buffer.alloc(0), true, [langTable]);

  const translationVal = Buffer.from([0x09, 0x04, 0xb0, 0x04]); // 0x0409, 0x04B0 (Unicode)
  const varEntry = encodeVersionStruct('Translation', translationVal, false);
  const varFileInfo = encodeVersionStruct('VarFileInfo', Buffer.alloc(0), true, [varEntry]);

  return encodeVersionStruct('VS_VERSION_INFO', fixedInfo, false, [stringFileInfo, varFileInfo]);
}

/**
 * Builds a valid Windows PE32+ `.rsrc` Resource Section containing RT_ICON (3), RT_GROUP_ICON (14),
 * and optionally RT_VERSION (16 / VS_VERSION_INFO) so Windows Explorer displays our mascot icon
 * and rich publisher/product metadata directly on the `.exe` properties dialog.
 */
export function buildPeIconResourceSection(
  entries: WindowsIconImageEntry[],
  rsrcRva: number,
  fileAlignment = 0x200,
  versionInfo?: PeVersionInfoInput,
): { buffer: Buffer; virtualSize: number } {
  const iconCount = entries.length;
  const hasVersion = Boolean(versionInfo);
  const versionPayload = versionInfo ? buildVsVersionInfoPayload(versionInfo) : null;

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
  // Level 1 (Root): Type 3 (RT_ICON), Type 14 (RT_GROUP_ICON), optionally Type 16 (RT_VERSION)
  const rootTypeCount = hasVersion ? 3 : 2;
  const rootOff = 0;
  const rootSize = 16 + rootTypeCount * 8;

  // Level 2 for RT_ICON: 16 + iconCount*8
  const rtIconDirOff = rootOff + rootSize;
  const rtIconDirSize = 16 + iconCount * 8;

  // Level 2 for RT_GROUP_ICON: 16 + 1*8 = 24
  const rtGroupDirOff = rtIconDirOff + rtIconDirSize;
  const rtGroupDirSize = 16 + 1 * 8;

  // Level 2 for RT_VERSION (ID 1): 16 + 1*8 = 24
  const rtVersionDirOff = rtGroupDirOff + rtGroupDirSize;
  const rtVersionDirSize = hasVersion ? 16 + 1 * 8 : 0;

  // Level 3 (Language 0x0409) directories
  const langDirSize = 16 + 1 * 8; // 24 bytes each
  const rtIconLangOffs: number[] = [];
  let cursor = rtVersionDirOff + rtVersionDirSize;
  for (let i = 0; i < iconCount; i += 1) {
    rtIconLangOffs.push(cursor);
    cursor += langDirSize;
  }
  const rtGroupLangOff = cursor;
  cursor += langDirSize;
  const rtVersionLangOff = hasVersion ? cursor : -1;
  if (hasVersion) cursor += langDirSize;

  // IMAGE_RESOURCE_DATA_ENTRY structs (16 bytes each)
  const rtIconDataEntryOffs: number[] = [];
  for (let i = 0; i < iconCount; i += 1) {
    rtIconDataEntryOffs.push(cursor);
    cursor += 16;
  }
  const rtGroupDataEntryOff = cursor;
  cursor += 16;
  const rtVersionDataEntryOff = hasVersion ? cursor : -1;
  if (hasVersion) cursor += 16;

  // Align raw resource payloads to 8 bytes
  cursor = Math.ceil(cursor / 8) * 8;
  const rtIconPayloadOffs: number[] = [];
  for (let i = 0; i < iconCount; i += 1) {
    rtIconPayloadOffs.push(cursor);
    cursor += Math.ceil(entries[i].data.length / 4) * 4;
  }
  const rtGroupPayloadOff = cursor;
  cursor += Math.ceil(grpDir.length / 4) * 4;
  const rtVersionPayloadOff = versionPayload ? cursor : -1;
  if (versionPayload) {
    cursor += Math.ceil(versionPayload.length / 4) * 4;
  }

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

  // Level 1: Root (sorted ascending by ID: 3, 14, [16])
  writeDirHeader(rootOff, rootTypeCount);
  writeDirEntry(rootOff + 16, 3, rtIconDirOff, true); // RT_ICON
  writeDirEntry(rootOff + 24, 14, rtGroupDirOff, true); // RT_GROUP_ICON
  if (hasVersion) {
    writeDirEntry(rootOff + 32, 16, rtVersionDirOff, true); // RT_VERSION
  }

  // Level 2: RT_ICON IDs 1..N
  writeDirHeader(rtIconDirOff, iconCount);
  for (let i = 0; i < iconCount; i += 1) {
    writeDirEntry(rtIconDirOff + 16 + i * 8, i + 1, rtIconLangOffs[i], true);
  }

  // Level 2: RT_GROUP_ICON ID 1
  writeDirHeader(rtGroupDirOff, 1);
  writeDirEntry(rtGroupDirOff + 16, 1, rtGroupLangOff, true);

  // Level 2: RT_VERSION ID 1
  if (hasVersion) {
    writeDirHeader(rtVersionDirOff, 1);
    writeDirEntry(rtVersionDirOff + 16, 1, rtVersionLangOff, true);
  }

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

  if (versionPayload && rtVersionLangOff >= 0 && rtVersionDataEntryOff >= 0 && rtVersionPayloadOff >= 0) {
    writeDirHeader(rtVersionLangOff, 1);
    writeDirEntry(rtVersionLangOff + 16, 0x0409, rtVersionDataEntryOff, false);
    writeDataEntry(rtVersionDataEntryOff, rtVersionPayloadOff, versionPayload.length);
    versionPayload.copy(buf, rtVersionPayloadOff);
  }

  return { buffer: buf, virtualSize };
}
