import crypto from 'node:crypto';
import zlib from 'node:zlib';
import type {
  TenantInstallerBundleOptions,
  TenantInstallerExeMetadata,
} from '../shared/tenantInstaller.js';
import { resolveTenantInstallSerial, type TenantRecord } from '../shared/tenants.js';
import {
  buildPeIconResourceSection,
  getZapSaaSProWindowsIconSet,
  type BuiltWindowsIconSet,
} from './windowsIconBuilder.js';
import {
  buildWindowsExeEmbeddedBundle,
  type WindowsExeEmbeddedBundle,
} from './windowsLocalAgentBundle.js';
import { getBundledNodeModulesArchive } from './nodeModulesPacker.js';
import { getBundledWindowsNodeRuntime } from './windowsNodeRuntimePacker.js';
import {
  inspectPeAuthenticodeSignature,
  resolveConfiguredCodeSignCredentials,
  signPeBinaryWithAuthenticode,
} from './windowsAuthenticode.js';

/**
 * Pure-TypeScript Windows x64 Portable Executable (PE32+ GUI) compiler for ZapSaaSPro tenant installers.
 *
 * Produces a genuine, spec-compliant Windows 64-bit GUI executable (.exe):
 *  - DOS header ("MZ", e_lfanew = 0x80) + 16-bit DOS stub
 *  - PE32+ signature ("PE\0\0"), COFF AMD64 header (0x8664), Optional Header (0x020B),
 *    Subsystem = 2 (IMAGE_SUBSYSTEM_WINDOWS_GUI — zero black console window!), valid PE CheckSum
 *  - .text  (RX, RVA 0x1000): native x86-64 machine code stub that calls GetModuleFileNameA ->
 *    SetEnvironmentVariableA("ZSP_BIN", path) -> in-place rolling XOR decode of .data launcher ->
 *    CreateProcessA(..., CREATE_NO_WINDOW, ...) -> WaitForSingleObject -> ExitProcess
 *  - .idata (RW, RVA 0x2000): Import Directory Table, ILT, IAT & Hint/Name table for KERNEL32.dll (7 APIs)
 *  - .data  (RW, RVA 0x3000):
 *      [Layer 1] Rolling-XOR encrypted silent PowerShell STA bootstrap command
 *      [Layer 2] ZSPB encrypted + Deflate-compressed bundle (animated Mascot GUI installer +
 *                real local WhatsApp Baileys agent + Windows System Tray app + custom `.ico` + `.env`)
 *      [ZSPX]    Tamper-evident binary integrity footer (SHA-256)
 *  - .rsrc  (R,  RVA aligned): Embedded multi-resolution ZapSaaSPro Mascot Icon (RT_ICON + RT_GROUP_ICON:
 *                16x16, 32x32, 48x48 32-bit BGRA DIB + 256x256 PNG) so Windows Explorer displays our
 *                crisp mascot icon directly on the `.exe`!
 */

const FILE_ALIGNMENT = 0x200;
const SECTION_ALIGNMENT = 0x1000;
const IMAGE_BASE_LOW = 0x40000000;
const IMAGE_BASE_HIGH = 0x00000001;

const TEXT_RVA = 0x1000;
const IDATA_RVA = 0x2000;
const DATA_RVA = 0x3000;

const HEADER_RAW_SIZE = 0x400;
const TEXT_RAW_PTR = 0x400;
const TEXT_RAW_SIZE = 0x200;
const IDATA_RAW_PTR = 0x600;
const IDATA_RAW_SIZE = 0x200;
const DATA_RAW_PTR = 0x800;

const IAT_OFFSET_IN_IDATA = 0x68;
const IAT_CREATE_PROCESS_A = IDATA_RVA + IAT_OFFSET_IN_IDATA + 0 * 8;
const IAT_WAIT_FOR_SINGLE_OBJECT = IDATA_RVA + IAT_OFFSET_IN_IDATA + 1 * 8;
const IAT_GET_EXIT_CODE_PROCESS = IDATA_RVA + IAT_OFFSET_IN_IDATA + 2 * 8;
const IAT_CLOSE_HANDLE = IDATA_RVA + IAT_OFFSET_IN_IDATA + 3 * 8;
const IAT_EXIT_PROCESS = IDATA_RVA + IAT_OFFSET_IN_IDATA + 4 * 8;
const IAT_GET_MODULE_FILE_NAME_A = IDATA_RVA + IAT_OFFSET_IN_IDATA + 5 * 8;
const IAT_SET_ENVIRONMENT_VARIABLE_A = IDATA_RVA + IAT_OFFSET_IN_IDATA + 6 * 8;

const ZSPB_BUNDLE_MAGIC = 'ZSPB';
const ZSPN_NODE_MODULES_MAGIC = 'ZSPN';
const ZSPR_NODE_RUNTIME_MAGIC = 'ZSPR';
const ZSPX_FOOTER_MAGIC = 'ZSPX';

const DOS_STUB_BYTES = Buffer.from([
  0x0e, 0x1f, 0xba, 0x0e, 0x00, 0xb4, 0x09, 0xcd, 0x21, 0xb8, 0x01, 0x4c, 0xcd, 0x21,
  ...Buffer.from('This program cannot be run in DOS mode.\r\n$', 'ascii'),
]);

function alignUp(value: number, alignment: number): number {
  return Math.ceil(value / alignment) * alignment;
}

function safeSlug(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') || 'tenant';
}

function randomIdentifier(rng: () => Buffer, prefix: string): string {
  const hex = rng().subarray(0, 4).toString('hex');
  return `${prefix}${hex}`;
}

export interface ObfuscatedPowerShellResult {
  loaderScript: string;
  encodedCommandBase64: string;
  keyBase64: string;
  payloadBase64: string;
  rawScriptSha256: string;
}

/**
 * Layer-2 obfuscation helper for arbitrary PowerShell scripts (Deflate + 24-byte rolling XOR +
 * randomized PowerShell variable names). Kept exported for direct unit testing & verification.
 */
export function buildObfuscatedPowerShellLoader(
  plainScript: string,
  deterministicSeed?: Buffer,
): ObfuscatedPowerShellResult {
  let seedCounter = 0;
  const nextBytes = (len: number): Buffer => {
    if (deterministicSeed) {
      const h = crypto
        .createHash('sha256')
        .update(deterministicSeed)
        .update(Buffer.from([seedCounter++]))
        .digest();
      return h.subarray(0, len);
    }
    return crypto.randomBytes(len);
  };

  const plainBytes = Buffer.from(plainScript, 'utf-8');
  const rawScriptSha256 = crypto.createHash('sha256').update(plainBytes).digest('hex');
  const deflated = zlib.deflateRawSync(plainBytes, { level: 9 });

  const xorKey = nextBytes(24);
  const encrypted = Buffer.alloc(deflated.length);
  for (let i = 0; i < deflated.length; i += 1) {
    encrypted[i] = deflated[i] ^ xorKey[i % xorKey.length] ^ (i & 0xff);
  }

  const keyBase64 = xorKey.toString('base64');
  const payloadBase64 = encrypted.toString('base64');

  const vKey = randomIdentifier(() => nextBytes(4), 'k');
  const vBuf = randomIdentifier(() => nextBytes(4), 'b');
  const vIdx = randomIdentifier(() => nextBytes(4), 'i');
  const vMem = randomIdentifier(() => nextBytes(4), 'm');
  const vDef = randomIdentifier(() => nextBytes(4), 'd');
  const vRdr = randomIdentifier(() => nextBytes(4), 'r');
  const vSrc = randomIdentifier(() => nextBytes(4), 's');

  const loaderScript = [
    `$${vKey}=[Convert]::FromBase64String('${keyBase64}');`,
    `$${vBuf}=[Convert]::FromBase64String('${payloadBase64}');`,
    `for($${vIdx}=0;$${vIdx} -lt $${vBuf}.Length;$${vIdx}++){$${vBuf}[$${vIdx}]=$${vBuf}[$${vIdx}] -bxor $${vKey}[$${vIdx}%$${vKey}.Length] -bxor ($${vIdx} -band 255)};`,
    `$${vMem}=New-Object IO.MemoryStream(,$${vBuf});`,
    `$${vDef}=New-Object IO.Compression.DeflateStream($${vMem},[IO.Compression.CompressionMode]::Decompress);`,
    `$${vRdr}=New-Object IO.StreamReader($${vDef},[Text.Encoding]::UTF8);`,
    `$${vSrc}=$${vRdr}.ReadToEnd();$${vRdr}.Close();`,
    `&([ScriptBlock]::Create($${vSrc}))`,
  ].join('');

  const encodedCommandBase64 = Buffer.from(loaderScript, 'utf16le').toString('base64');

  return {
    loaderScript,
    encodedCommandBase64,
    keyBase64,
    payloadBase64,
    rawScriptSha256,
  };
}

export function deobfuscatePowerShellLoader(loaderScript: string): string {
  const matches = [...loaderScript.matchAll(/FromBase64String\('([A-Za-z0-9+/=]+)'\)/g)];
  if (matches.length < 2) {
    throw new Error('Loader PowerShell ofuscado inválido: blocos Base64 ausentes.');
  }
  const key = Buffer.from(matches[0][1], 'base64');
  const encrypted = Buffer.from(matches[1][1], 'base64');
  const deflated = Buffer.alloc(encrypted.length);
  for (let i = 0; i < encrypted.length; i += 1) {
    deflated[i] = encrypted[i] ^ key[i % key.length] ^ (i & 0xff);
  }
  return zlib.inflateRawSync(deflated).toString('utf-8');
}

/**
 * Builds the compact Layer-2 bootstrapper that reads `$env:ZSP_BIN` (set by native `.text` via
 * GetModuleFileNameA + SetEnvironmentVariableA), locates the `ZSPB` encrypted bundle inside `.data`,
 * reverses its 24-byte rolling XOR keystream + Deflate compression in RAM, and launches the
 * animated Windows GUI installer with zero cleartext `.ps1` ever dropped to disk.
 */
function buildZspbBootstrapScript(bundleKey24: Buffer, deterministicSeed?: Buffer): string {
  let ctr = 10;
  const nextBytes = (len: number): Buffer => {
    if (deterministicSeed) {
      return crypto
        .createHash('sha256')
        .update(deterministicSeed)
        .update(Buffer.from([ctr++]))
        .digest()
        .subarray(0, len);
    }
    return crypto.randomBytes(len);
  };

  const vKey = randomIdentifier(() => nextBytes(4), 'k');
  const vRaw = randomIdentifier(() => nextBytes(4), 'f');
  const vPos = randomIdentifier(() => nextBytes(4), 'p');
  const vLen = randomIdentifier(() => nextBytes(4), 'n');
  const vBuf = randomIdentifier(() => nextBytes(4), 'b');
  const vIdx = randomIdentifier(() => nextBytes(4), 'i');
  const vMem = randomIdentifier(() => nextBytes(4), 'm');
  const vDef = randomIdentifier(() => nextBytes(4), 'd');
  const vRdr = randomIdentifier(() => nextBytes(4), 'r');
  const vJson = randomIdentifier(() => nextBytes(4), 'j');
  const keyB64 = bundleKey24.toString('base64');

  // Stream ZSPB directly with FileStream from 0x800 (avoids loading full 30MB+ .exe into RAM at startup)
  return [
    `$${vKey}=[Convert]::FromBase64String('${keyB64}');`,
    `$${vRaw}=[IO.File]::OpenRead($env:ZSP_BIN);`,
    `$${vRaw}.Seek(2048,0)|Out-Null;`,
    `$${vMem}=New-Object byte[] 65536;`,
    `$${vPos}=-1;$${vLen}=0;`,
    `while(($c=$${vRaw}.Read($${vMem},0,65536)) -gt 0){`,
    `$base=$${vRaw}.Position-$c;`,
    `for($${vIdx}=0;$${vIdx} -le $c-8;$${vIdx}++){if($${vMem}[$${vIdx}] -eq 90 -and $${vMem}[$${vIdx}+1] -eq 83 -and $${vMem}[$${vIdx}+2] -eq 80 -and $${vMem}[$${vIdx}+3] -eq 66){$${vPos}=$base+$${vIdx};break}};`,
    `if($${vPos} -ge 0){break};if($c -ge 8 -and $${vRaw}.Position -lt $${vRaw}.Length){$${vRaw}.Seek(-8,1)|Out-Null}};`,
    `if($${vPos} -lt 0){$${vRaw}.Close();exit 2};`,
    `$${vRaw}.Seek($${vPos}+4,0)|Out-Null;$lb=New-Object byte[] 4;[void]$${vRaw}.Read($lb,0,4);$${vLen}=[BitConverter]::ToInt32($lb,0);`,
    `$${vBuf}=New-Object byte[] $${vLen};$o=0;while($o -lt $${vLen}){$r=$${vRaw}.Read($${vBuf},$o,$${vLen}-$o);if($r -le 0){break};$o+=$r};$${vRaw}.Close();`,
    `for($${vIdx}=0;$${vIdx} -lt $${vBuf}.Length;$${vIdx}++){$${vBuf}[$${vIdx}]=$${vBuf}[$${vIdx}] -bxor $${vKey}[$${vIdx}%$${vKey}.Length] -bxor ($${vIdx} -band 255)};`,
    `$${vMem}=New-Object IO.MemoryStream(,$${vBuf});`,
    `$${vDef}=New-Object IO.Compression.DeflateStream($${vMem},[IO.Compression.CompressionMode]::Decompress);`,
    `$${vRdr}=New-Object IO.StreamReader($${vDef},[Text.Encoding]::UTF8);`,
    `$${vJson}=$${vRdr}.ReadToEnd();$${vRdr}.Close();`,
    `$ZspBundleKeyB64='${keyB64}';`,
    `$Bundle=$${vJson}|ConvertFrom-Json;`,
    `&([ScriptBlock]::Create($Bundle.guiInstallerPs1))`,
  ].join('');
}

/**
 * Builds the .idata section containing PE32+ Import Directory Table, ILT, IAT,
 * and Hint/Name entries for KERNEL32.dll (7 Win32 APIs).
 */
function buildIdataSection(): { buffer: Buffer; virtualSize: number } {
  const buf = Buffer.alloc(IDATA_RAW_SIZE, 0);
  const importNames = [
    'CreateProcessA',
    'WaitForSingleObject',
    'GetExitCodeProcess',
    'CloseHandle',
    'ExitProcess',
    'GetModuleFileNameA',
    'SetEnvironmentVariableA',
  ];

  const iltOffset = 0x28; // 8 * 8 = 64 bytes -> 0x28..0x67
  const iatOffset = IAT_OFFSET_IN_IDATA; // 0x68..0xA7
  const dllNameOffset = 0xa8; // "KERNEL32.dll\0"
  let hintCursor = 0xb8;

  // Import Directory Entry 0 (KERNEL32.dll)
  buf.writeUInt32LE(IDATA_RVA + iltOffset, 0); // OriginalFirstThunk (ILT)
  buf.writeUInt32LE(0, 4); // TimeDateStamp
  buf.writeUInt32LE(0, 8); // ForwarderChain
  buf.writeUInt32LE(IDATA_RVA + dllNameOffset, 12); // Name RVA
  buf.writeUInt32LE(IDATA_RVA + iatOffset, 16); // FirstThunk (IAT)

  buf.write('KERNEL32.dll\0', dllNameOffset, 'ascii');

  for (let i = 0; i < importNames.length; i += 1) {
    const fnName = importNames[i];
    const hintRva = IDATA_RVA + hintCursor;

    buf.writeUInt32LE(hintRva, iltOffset + i * 8);
    buf.writeUInt32LE(0, iltOffset + i * 8 + 4);
    buf.writeUInt32LE(hintRva, iatOffset + i * 8);
    buf.writeUInt32LE(0, iatOffset + i * 8 + 4);

    buf.writeUInt16LE(0, hintCursor);
    buf.write(`${fnName}\0`, hintCursor + 2, 'ascii');
    hintCursor += 2 + fnName.length + 1;
    if (hintCursor % 2 !== 0) hintCursor += 1;
  }

  return { buffer: buf, virtualSize: hintCursor };
}

/**
 * Emits the native x86-64 machine code stub for `.text` (RVA 0x1000).
 *  1. Calls KERNEL32!GetModuleFileNameA(NULL, &pathBuf, 1024)
 *  2. Calls KERNEL32!SetEnvironmentVariableA("ZSP_BIN", &pathBuf)
 *  3. Rolling-XOR decodes `.data` command line in-place
 *  4. Calls KERNEL32!CreateProcessA(..., CREATE_NO_WINDOW, ...) so ZERO black console flashes
 *  5. Waits for the animated GUI installer process to finish and propagates exit code
 */
function buildTextSection(
  cmdByteLength: number,
  xorKey16: Buffer,
): { buffer: Buffer; virtualSize: number; keyFileOffset: number; cmdLengthFileOffset: number } {
  if (xorKey16.length !== 16) {
    throw new Error('A chave XOR nativa x64 deve ter exatamente 16 bytes.');
  }

  const code: number[] = [];
  const emit = (...bytes: number[]) => {
    for (const b of bytes) code.push(b & 0xff);
  };
  const emitUInt32LE = (val: number) => {
    const v = val >>> 0;
    emit(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
  };
  const emitInt32LE = (val: number) => emitUInt32LE(val | 0);
  const patchInt32LE = (offset: number, val: number) => {
    const v = val >>> 0;
    code[offset] = v & 0xff;
    code[offset + 1] = (v >>> 8) & 0xff;
    code[offset + 2] = (v >>> 16) & 0xff;
    code[offset + 3] = (v >>> 24) & 0xff;
  };
  const emitRipCallIat = (iatRva: number) => {
    emit(0xff, 0x15);
    const nextRva = TEXT_RVA + code.length + 4;
    emitInt32LE(iatRva - nextRva);
  };

  // 1. Align stack to 16 bytes (RSP%16==8 -> sub rsp, 0x528 -> RSP%16==0)
  emit(0x48, 0x81, 0xec);
  emitUInt32LE(0x528);

  // 2. Zero-fill [rsp + 0x20 .. rsp + 0xD7] (0xB8 bytes)
  emit(0x48, 0x8d, 0x7c, 0x24, 0x20); // lea rdi, [rsp + 0x20]
  emit(0x31, 0xc0); // xor eax, eax
  emit(0xb9);
  emitUInt32LE(0xb8); // mov ecx, 0xB8
  emit(0xfc); // cld
  emit(0xf3, 0xaa); // rep stosb

  // 3. GetModuleFileNameA(NULL, &pathBuf [rsp+0xE0], 1024)
  emit(0x31, 0xc9); // xor ecx, ecx
  emit(0x48, 0x8d, 0x94, 0x24);
  emitUInt32LE(0xe0); // lea rdx, [rsp + 0xE0]
  emit(0x41, 0xb8);
  emitUInt32LE(0x400); // mov r8d, 1024
  emitRipCallIat(IAT_GET_MODULE_FILE_NAME_A);

  // 4. SetEnvironmentVariableA("ZSP_BIN", &pathBuf [rsp+0xE0])
  emit(0x48, 0x8d, 0x0d); // lea rcx, [rip + disp_env_name]
  const envNameDispPatchOffset = code.length;
  emitInt32LE(0);
  emit(0x48, 0x8d, 0x94, 0x24);
  emitUInt32LE(0xe0); // lea rdx, [rsp + 0xE0]
  emitRipCallIat(IAT_SET_ENVIRONMENT_VARIABLE_A);

  // 5. Rolling XOR decode of .data command line (cmdByteLength bytes at DATA_RVA)
  emit(0x48, 0x8d, 0x1d); // lea rbx, [rip + disp_data]
  emitInt32LE(DATA_RVA - (TEXT_RVA + code.length + 4));

  emit(0x48, 0x8d, 0x35); // lea rsi, [rip + disp_key]
  const keyDispPatchOffset = code.length;
  emitInt32LE(0);

  emit(0x31, 0xc9); // xor ecx, ecx
  emit(0x41, 0xba); // mov r10d, cmdByteLength
  const cmdLengthCodeOffset = code.length;
  emitUInt32LE(cmdByteLength);

  const loopStart = code.length;
  emit(0x89, 0xc8); // mov eax, ecx
  emit(0x83, 0xe0, 0x0f); // and eax, 0x0F
  emit(0x8a, 0x14, 0x06); // mov dl, byte ptr [rsi + rax]
  emit(0x30, 0xca); // xor dl, cl
  emit(0x30, 0x14, 0x0b); // xor byte ptr [rbx + rcx], dl
  emit(0x48, 0xff, 0xc1); // inc rcx
  emit(0x4c, 0x39, 0xd1); // cmp rcx, r10
  const loopRel8 = loopStart - (code.length + 2);
  emit(0x72, loopRel8 & 0xff); // jb decode_loop

  // 6. CreateProcessA(NULL, rbx, NULL, NULL, 0, CREATE_NO_WINDOW (0x08000000), NULL, NULL, &si, &pi)
  emit(0xc7, 0x44, 0x24, 0x28);
  emitUInt32LE(0x08000000); // arg6 dwCreationFlags = CREATE_NO_WINDOW
  emit(0xc7, 0x44, 0x24, 0x50);
  emitUInt32LE(0x68); // si.cb = 104
  emit(0x48, 0x8d, 0x44, 0x24, 0x50); // lea rax, [rsp + 0x50]
  emit(0x48, 0x89, 0x44, 0x24, 0x40); // arg9 = &si
  emit(0x48, 0x8d, 0x84, 0x24);
  emitUInt32LE(0xb8); // lea rax, [rsp + 0xB8]
  emit(0x48, 0x89, 0x44, 0x24, 0x48); // arg10 = &pi
  emit(0x31, 0xc9); // arg1 = NULL
  emit(0x48, 0x89, 0xda); // arg2 = decoded command line
  emit(0x45, 0x31, 0xc0); // arg3 = NULL
  emit(0x45, 0x31, 0xc9); // arg4 = NULL
  emitRipCallIat(IAT_CREATE_PROCESS_A);
  emit(0x85, 0xc0); // test eax, eax
  emit(0x74); // jz fail_exit
  const jzPatchOffset = code.length;
  emit(0x00);

  // 7. WaitForSingleObject(pi.hProcess, INFINITE) -> GetExitCodeProcess -> CloseHandle -> ExitProcess
  emit(0x48, 0x8b, 0x8c, 0x24);
  emitUInt32LE(0xb8);
  emit(0xba, 0xff, 0xff, 0xff, 0xff);
  emitRipCallIat(IAT_WAIT_FOR_SINGLE_OBJECT);

  emit(0x48, 0x8b, 0x8c, 0x24);
  emitUInt32LE(0xb8);
  emit(0x48, 0x8d, 0x94, 0x24);
  emitUInt32LE(0xd0);
  emitRipCallIat(IAT_GET_EXIT_CODE_PROCESS);

  emit(0x48, 0x8b, 0x8c, 0x24);
  emitUInt32LE(0xc0);
  emitRipCallIat(IAT_CLOSE_HANDLE);

  emit(0x48, 0x8b, 0x8c, 0x24);
  emitUInt32LE(0xb8);
  emitRipCallIat(IAT_CLOSE_HANDLE);

  emit(0x8b, 0x8c, 0x24);
  emitUInt32LE(0xd0);
  emitRipCallIat(IAT_EXIT_PROCESS);

  // 8. fail_exit: ExitProcess(1)
  const failExitOffset = code.length;
  code[jzPatchOffset] = (failExitOffset - (jzPatchOffset + 1)) & 0xff;
  emit(0xb9);
  emitUInt32LE(1);
  emitRipCallIat(IAT_EXIT_PROCESS);

  // 9. Embedded constants inside .text: "ZSP_BIN\0" + 16-byte XOR key
  while (code.length % 16 !== 0) {
    emit(0x90);
  }
  const envNameOffsetInText = code.length;
  patchInt32LE(
    envNameDispPatchOffset,
    TEXT_RVA + envNameOffsetInText - (TEXT_RVA + envNameDispPatchOffset + 4),
  );
  for (const ch of Buffer.from('ZSP_BIN\0', 'ascii')) {
    emit(ch);
  }
  while (code.length % 16 !== 0) {
    emit(0x00);
  }
  const keyOffsetInText = code.length;
  patchInt32LE(
    keyDispPatchOffset,
    TEXT_RVA + keyOffsetInText - (TEXT_RVA + keyDispPatchOffset + 4),
  );
  for (let i = 0; i < xorKey16.length; i += 1) {
    emit(xorKey16[i]);
  }

  if (code.length > TEXT_RAW_SIZE) {
    throw new Error(`Stub .text excedeu ${TEXT_RAW_SIZE} bytes (${code.length}).`);
  }

  const buf = Buffer.alloc(TEXT_RAW_SIZE, 0);
  Buffer.from(code).copy(buf, 0);

  return {
    buffer: buf,
    virtualSize: code.length,
    keyFileOffset: TEXT_RAW_PTR + keyOffsetInText,
    cmdLengthFileOffset: TEXT_RAW_PTR + cmdLengthCodeOffset,
  };
}

/**
 * Standard Microsoft PE CheckSum algorithm (ImageHlp CheckSumMappedFile equivalent).
 */
export function computePeChecksum(peBuffer: Buffer, checksumFieldOffset: number): number {
  let sum = 0;
  const len = peBuffer.length;
  for (let i = 0; i < len; i += 2) {
    if (i === checksumFieldOffset || i === checksumFieldOffset + 2) continue;
    const word = i + 1 < len ? peBuffer.readUInt16LE(i) : peBuffer[i];
    sum += word;
    sum = (sum & 0xffff) + (sum >>> 16);
  }
  sum = (sum & 0xffff) + (sum >>> 16);
  return (sum + len) >>> 0;
}

export interface CompiledTenantInstallerExeResult {
  buffer: Buffer;
  metadata: TenantInstallerExeMetadata;
  debugOffsets: {
    keyFileOffset: number;
    cmdLengthFileOffset: number;
    dataFileOffset: number;
    cmdByteLength: number;
    zspbFileOffset: number;
    zspnFileOffset: number | null;
    zsprFileOffset: number | null;
    rsrcFileOffset: number;
    rsrcRva: number;
  };
}

export interface CompileTenantExeOptions extends TenantInstallerBundleOptions {
  /** Optional deterministic seed for reproducible builds and unit tests */
  deterministicSeed?: string;
  /** Optional pre-rendered Windows mascot icon set */
  iconSet?: BuiltWindowsIconSet;
  /** Embed official cached Windows x64 node.exe runtime into ZSPR (default true when cached) */
  includeNodeRuntime?: boolean;
}

/**
 * Compiles a complete, obfuscated Windows x64 PE32+ GUI `.exe` installer for a specific tenant
 * with:
 *  - Custom ZapSaaSPro Mascot Icon embedded in `.rsrc` (RT_ICON + RT_GROUP_ICON)
 *  - Animated Windows GUI installer featuring Verdinho & Laranjinha working live
 *  - Real local WhatsApp Multi-Device background agent (`agent.mjs` + `package.json`)
 *  - Native Windows System Tray (`NotifyIcon`) background host (`tray.ps1` + silent `.vbs`)
 *  - Dual-layer obfuscation with tenant Serial & License pre-configured inside RAM-only payload
 */
export async function buildCompiledTenantInstallerExe(
  tenant: TenantRecord,
  options: CompileTenantExeOptions,
): Promise<CompiledTenantInstallerExeResult> {
  const slug = safeSlug(tenant.slug);
  const installSerial = resolveTenantInstallSerial(tenant);
  const exeFilename = `ZapSaaSPro-Setup-${slug}.exe`;

  const iconSet = options.iconSet ?? (await getZapSaaSProWindowsIconSet());
  const deterministicSeedBuf = options.deterministicSeed
    ? crypto.createHash('sha256').update(options.deterministicSeed).digest()
    : undefined;

  // Resolve offline embedded dependencies & Node.js Windows x64 runtime upfront
  const nodeModulesArchive = getBundledNodeModulesArchive();
  const nodeRuntime =
    options.includeNodeRuntime === false ? null : getBundledWindowsNodeRuntime();

  // Build full embedded application bundle (GUI installer + WhatsApp Baileys agent + Tray app + .ico + .env)
  const bundleObj: WindowsExeEmbeddedBundle = buildWindowsExeEmbeddedBundle(
    tenant,
    options,
    iconSet.icoBuffer,
    {
      bundledNodeVersion: nodeRuntime?.version,
      bundledNodeSha256: nodeRuntime?.rawSha256,
      bundledPackageCount: nodeModulesArchive?.packageCount,
    },
  );
  const bundleJsonBytes = Buffer.from(JSON.stringify(bundleObj), 'utf-8');
  const bundleSha256 = crypto.createHash('sha256').update(bundleJsonBytes).digest('hex');
  const bundleDeflated = zlib.deflateRawSync(bundleJsonBytes, { level: 9 });

  const bundleKey24 = deterministicSeedBuf
    ? crypto.createHash('sha256').update(deterministicSeedBuf).update('pe-zspb-key24').digest().subarray(0, 24)
    : crypto.randomBytes(24);

  const bundleEncrypted = Buffer.alloc(bundleDeflated.length);
  for (let i = 0; i < bundleDeflated.length; i += 1) {
    bundleEncrypted[i] = bundleDeflated[i] ^ bundleKey24[i % bundleKey24.length] ^ (i & 0xff);
  }

  // Layer 2: Compact self-unpacking PowerShell STA bootstrapper
  const bootstrapPs = buildZspbBootstrapScript(bundleKey24, deterministicSeedBuf);
  const encodedCommandBase64 = Buffer.from(bootstrapPs, 'utf16le').toString('base64');
  const rawCommandLine = `powershell.exe -STA -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -EncodedCommand ${encodedCommandBase64}`;
  if (rawCommandLine.length >= 30000) {
    throw new Error('Bootstrap do instalador excedeu o limite seguro do Windows CreateProcessA.');
  }

  // Layer 1: Rolling-XOR encrypt the ASCII command line + NUL terminator into .data
  const plainCmdWithNull = Buffer.concat([Buffer.from(rawCommandLine, 'ascii'), Buffer.from([0x00])]);
  const nativeXorKey16 = deterministicSeedBuf
    ? crypto.createHash('sha256').update(deterministicSeedBuf).update('pe-layer1-key').digest().subarray(0, 16)
    : crypto.randomBytes(16);

  const encryptedCmd = Buffer.alloc(plainCmdWithNull.length);
  for (let i = 0; i < plainCmdWithNull.length; i += 1) {
    encryptedCmd[i] = plainCmdWithNull[i] ^ nativeXorKey16[i & 0x0f] ^ (i & 0xff);
  }

  // Build .text and .idata
  const textSec = buildTextSection(encryptedCmd.length, nativeXorKey16);
  const idataSec = buildIdataSection();

  // Assemble ZSPB encrypted bundle block
  const zspbBlock = Buffer.alloc(8 + bundleEncrypted.length);
  zspbBlock.write(ZSPB_BUNDLE_MAGIC, 0, 'ascii');
  zspbBlock.writeUInt32LE(bundleEncrypted.length, 4);
  bundleEncrypted.copy(zspbBlock, 8);

  // Assemble ZSPN encrypted offline node_modules ZIP block (all 94+ npm deps embedded in the .exe)
  let zspnBlock: Buffer | null = null;
  if (nodeModulesArchive) {
    const rawZip = nodeModulesArchive.zipBuffer;
    const encZip = Buffer.alloc(rawZip.length);
    for (let i = 0; i < rawZip.length; i += 1) {
      encZip[i] = rawZip[i] ^ bundleKey24[i % bundleKey24.length] ^ (i & 0xff);
    }
    zspnBlock = Buffer.alloc(8 + encZip.length);
    zspnBlock.write(ZSPN_NODE_MODULES_MAGIC, 0, 'ascii');
    zspnBlock.writeUInt32LE(encZip.length, 4);
    encZip.copy(zspnBlock, 8);
  }

  // Assemble ZSPR encrypted official Node.js Windows x64 runtime block (Deflate-compressed)
  let zsprBlock: Buffer | null = null;
  if (nodeRuntime) {
    const defRt = nodeRuntime.deflatedBuffer;
    const encRt = Buffer.alloc(defRt.length);
    for (let i = 0; i < defRt.length; i += 1) {
      encRt[i] = defRt[i] ^ bundleKey24[i % bundleKey24.length] ^ (i & 0xff);
    }
    zsprBlock = Buffer.alloc(8 + encRt.length);
    zsprBlock.write(ZSPR_NODE_RUNTIME_MAGIC, 0, 'ascii');
    zsprBlock.writeUInt32LE(encRt.length, 4);
    encRt.copy(zsprBlock, 8);
  }

  // Build tamper-evident obfuscated ZSPX integrity trailer
  const builtAt = options.deterministicSeed
    ? '2026-12-13T12:00:00.000Z'
    : new Date().toISOString();
  const serialDigest = crypto
    .createHash('sha256')
    .update(`${tenant.id}:${installSerial}:${tenant.licenseKey}`)
    .digest('hex');
  const trailerJson = JSON.stringify({
    v: 4,
    t: tenant.id,
    s: slug,
    d: serialDigest,
    b: builtAt,
    ps: bundleSha256,
    nm: nodeModulesArchive?.sha256 ?? '',
    nr: nodeRuntime?.rawSha256 ?? '',
  });
  const trailerBytes = Buffer.from(trailerJson, 'utf-8');
  const trailerObf = Buffer.alloc(trailerBytes.length);
  for (let i = 0; i < trailerBytes.length; i += 1) {
    trailerObf[i] = trailerBytes[i] ^ nativeXorKey16[(i + 7) & 0x0f] ^ 0x5a;
  }

  // Layout inside .data: [encryptedCmd] + [ZSPB] + [ZSPN?] + [ZSPR?] + [ZSPX]
  const cmdPaddedLen = alignUp(encryptedCmd.length, 16);
  const zspbOffsetInData = cmdPaddedLen;
  const zspbPaddedEnd = alignUp(zspbOffsetInData + zspbBlock.length, 16);
  const zspnOffsetInData = zspnBlock ? zspbPaddedEnd : -1;
  const zspnPaddedEnd = zspnBlock ? alignUp(zspbPaddedEnd + zspnBlock.length, 16) : zspbPaddedEnd;
  const zsprOffsetInData = zsprBlock ? zspnPaddedEnd : -1;
  const zsprPaddedEnd = zsprBlock ? alignUp(zspnPaddedEnd + zsprBlock.length, 16) : zspnPaddedEnd;

  const hashBuilder = crypto
    .createHash('sha256')
    .update(textSec.buffer)
    .update(idataSec.buffer)
    .update(encryptedCmd)
    .update(zspbBlock);
  if (zspnBlock) {
    hashBuilder.update(zspnBlock);
  }
  if (zsprBlock) {
    hashBuilder.update(zsprBlock);
  }
  const bodyIntegrityHash = hashBuilder.update(trailerObf).digest();

  const trailerBlock = Buffer.alloc(8 + trailerObf.length + 32);
  trailerBlock.write(ZSPX_FOOTER_MAGIC, 0, 'ascii');
  trailerBlock.writeUInt32LE(trailerObf.length, 4);
  trailerObf.copy(trailerBlock, 8);
  bodyIntegrityHash.copy(trailerBlock, 8 + trailerObf.length);

  const dataVirtualSize = zsprPaddedEnd + trailerBlock.length;
  const dataRawSize = alignUp(dataVirtualSize, FILE_ALIGNMENT);
  const dataSecBuf = Buffer.alloc(dataRawSize, 0);
  encryptedCmd.copy(dataSecBuf, 0);
  zspbBlock.copy(dataSecBuf, zspbOffsetInData);
  if (zspnBlock) {
    zspnBlock.copy(dataSecBuf, zspnOffsetInData);
  }
  if (zsprBlock) {
    zsprBlock.copy(dataSecBuf, zsprOffsetInData);
  }
  trailerBlock.copy(dataSecBuf, zsprPaddedEnd);

  // 4th Section: .rsrc (ZapSaaSPro Mascot Icon + RT_VERSION publisher metadata for Windows Explorer)
  const rsrcRva = alignUp(DATA_RVA + dataVirtualSize, SECTION_ALIGNMENT);
  const rsrcRawPtr = DATA_RAW_PTR + dataRawSize;
  const rsrcSec = buildPeIconResourceSection(iconSet.entries, rsrcRva, FILE_ALIGNMENT, {
    companyName: tenant.companyName,
    fileDescription: `ZapSaaSPro Desktop — ${tenant.companyName} (${exeFilename})`,
    fileVersion: '4.1.0.0',
    productName: `ZapSaaSPro Desktop (${tenant.companyName})`,
    productVersion: '4.1.0.0',
    internalName: `zapsaaspro-${slug}`,
    originalFilename: exeFilename,
    legalCopyright: `© ${new Date().getFullYear()} ${tenant.companyName}`,
  });

  // Assemble PE32+ Headers (0x400 bytes: 4 section headers end at 0x228)
  const headerBuf = Buffer.alloc(HEADER_RAW_SIZE, 0);

  // DOS Header
  headerBuf.writeUInt16LE(0x5a4d, 0x00); // 'MZ'
  headerBuf.writeUInt16LE(0x0090, 0x02);
  headerBuf.writeUInt16LE(0x0003, 0x04);
  headerBuf.writeUInt16LE(0x0004, 0x08);
  headerBuf.writeUInt16LE(0xffff, 0x0c);
  headerBuf.writeUInt16LE(0x00b8, 0x10);
  headerBuf.writeUInt16LE(0x0040, 0x18);
  headerBuf.writeUInt32LE(0x00000080, 0x3c); // e_lfanew = 0x80

  DOS_STUB_BYTES.copy(headerBuf, 0x40);

  // PE Signature ("PE\0\0") at 0x80
  headerBuf.writeUInt32LE(0x00004550, 0x80);

  // COFF File Header at 0x84 (20 bytes)
  const timestampSec = Math.floor(Date.parse(builtAt) / 1000) >>> 0;
  headerBuf.writeUInt16LE(0x8664, 0x84); // Machine = AMD64
  headerBuf.writeUInt16LE(4, 0x86); // NumberOfSections = 4 (.text, .idata, .data, .rsrc)
  headerBuf.writeUInt32LE(timestampSec, 0x88);
  headerBuf.writeUInt32LE(0, 0x8c);
  headerBuf.writeUInt32LE(0, 0x90);
  headerBuf.writeUInt16LE(0x00f0, 0x94); // SizeOfOptionalHeader = 240
  headerBuf.writeUInt16LE(0x0022, 0x96); // EXECUTABLE_IMAGE | LARGE_ADDRESS_AWARE

  // PE32+ Optional Header at 0x98
  const sizeOfImage = alignUp(rsrcRva + rsrcSec.virtualSize, SECTION_ALIGNMENT);
  const checksumFieldOffset = 0x98 + 0x40; // 0xD8

  headerBuf.writeUInt16LE(0x020b, 0x98); // Magic = PE32+
  headerBuf.writeUInt8(14, 0x9a);
  headerBuf.writeUInt8(0, 0x9b);
  headerBuf.writeUInt32LE(TEXT_RAW_SIZE, 0x9c); // SizeOfCode
  headerBuf.writeUInt32LE(IDATA_RAW_SIZE + dataRawSize + rsrcSec.buffer.length, 0xa0); // SizeOfInitializedData
  headerBuf.writeUInt32LE(0, 0xa4);
  headerBuf.writeUInt32LE(TEXT_RVA, 0xa8); // AddressOfEntryPoint
  headerBuf.writeUInt32LE(TEXT_RVA, 0xac); // BaseOfCode
  headerBuf.writeUInt32LE(IMAGE_BASE_LOW, 0xb0);
  headerBuf.writeUInt32LE(IMAGE_BASE_HIGH, 0xb4);
  headerBuf.writeUInt32LE(SECTION_ALIGNMENT, 0xb8);
  headerBuf.writeUInt32LE(FILE_ALIGNMENT, 0xbc);
  headerBuf.writeUInt16LE(6, 0xc0);
  headerBuf.writeUInt16LE(0, 0xc2);
  headerBuf.writeUInt16LE(3, 0xc4); // MajorImageVersion = 3.0
  headerBuf.writeUInt16LE(0, 0xc6);
  headerBuf.writeUInt16LE(6, 0xc8);
  headerBuf.writeUInt16LE(0, 0xca);
  headerBuf.writeUInt32LE(0, 0xcc);
  headerBuf.writeUInt32LE(sizeOfImage, 0xd0);
  headerBuf.writeUInt32LE(HEADER_RAW_SIZE, 0xd4); // SizeOfHeaders = 0x400
  headerBuf.writeUInt32LE(0, checksumFieldOffset); // Patched after concat
  headerBuf.writeUInt16LE(2, 0xdc); // Subsystem = 2 (IMAGE_SUBSYSTEM_WINDOWS_GUI — zero console window!)
  headerBuf.writeUInt16LE(0x8100, 0xde); // NX_COMPAT | TERMINAL_SERVER_AWARE
  headerBuf.writeUInt32LE(0x00100000, 0xe0);
  headerBuf.writeUInt32LE(0, 0xe4);
  headerBuf.writeUInt32LE(0x00001000, 0xe8);
  headerBuf.writeUInt32LE(0, 0xec);
  headerBuf.writeUInt32LE(0x00100000, 0xf0);
  headerBuf.writeUInt32LE(0, 0xf4);
  headerBuf.writeUInt32LE(0x00001000, 0xf8);
  headerBuf.writeUInt32LE(0, 0xfc);
  headerBuf.writeUInt32LE(0, 0x100);
  headerBuf.writeUInt32LE(16, 0x104); // NumberOfRvaAndSizes

  // Data Directories at 0x108
  // Directory[1] = Import Table
  headerBuf.writeUInt32LE(IDATA_RVA, 0x108 + 1 * 8);
  headerBuf.writeUInt32LE(40, 0x108 + 1 * 8 + 4);
  // Directory[2] = Resource Table (.rsrc — custom Mascot Icon!)
  headerBuf.writeUInt32LE(rsrcRva, 0x108 + 2 * 8);
  headerBuf.writeUInt32LE(rsrcSec.virtualSize, 0x108 + 2 * 8 + 4);
  // Directory[12] = IAT
  headerBuf.writeUInt32LE(IDATA_RVA + IAT_OFFSET_IN_IDATA, 0x108 + 12 * 8);
  headerBuf.writeUInt32LE(64, 0x108 + 12 * 8 + 4);

  // 4 Section Headers at 0x188..0x227 (fits comfortably inside 0x400!)
  const writeSectionHeader = (
    index: number,
    name: string,
    virtualSize: number,
    virtualAddress: number,
    rawSize: number,
    rawPtr: number,
    characteristics: number,
  ) => {
    const off = 0x188 + index * 40;
    headerBuf.write(name.slice(0, 8), off, 'ascii');
    headerBuf.writeUInt32LE(virtualSize, off + 8);
    headerBuf.writeUInt32LE(virtualAddress, off + 12);
    headerBuf.writeUInt32LE(rawSize, off + 16);
    headerBuf.writeUInt32LE(rawPtr, off + 20);
    headerBuf.writeUInt32LE(0, off + 24);
    headerBuf.writeUInt32LE(0, off + 28);
    headerBuf.writeUInt16LE(0, off + 32);
    headerBuf.writeUInt16LE(0, off + 34);
    headerBuf.writeUInt32LE(characteristics >>> 0, off + 36);
  };

  writeSectionHeader(0, '.text', textSec.virtualSize, TEXT_RVA, TEXT_RAW_SIZE, TEXT_RAW_PTR, 0x60000020);
  writeSectionHeader(1, '.idata', idataSec.virtualSize, IDATA_RVA, IDATA_RAW_SIZE, IDATA_RAW_PTR, 0xc0000040);
  writeSectionHeader(2, '.data', dataVirtualSize, DATA_RVA, dataRawSize, DATA_RAW_PTR, 0xc0000040);
  writeSectionHeader(3, '.rsrc', rsrcSec.virtualSize, rsrcRva, rsrcSec.buffer.length, rsrcRawPtr, 0x40000040);

  let finalBuffer: Buffer = Buffer.concat([
    headerBuf,
    textSec.buffer,
    idataSec.buffer,
    dataSecBuf,
    rsrcSec.buffer,
  ]);
  const checksum = computePeChecksum(finalBuffer, checksumFieldOffset);
  finalBuffer.writeUInt32LE(checksum, checksumFieldOffset);

  let authenticodeSigned = false;
  let publisherSubject: string | undefined;
  const signCreds = options.codeSignCredentials ?? resolveConfiguredCodeSignCredentials();
  if (signCreds) {
    const signed = signPeBinaryWithAuthenticode(finalBuffer, signCreds, computePeChecksum);
    finalBuffer = signed.signedBuffer;
    authenticodeSigned = signed.info.signed;
    publisherSubject = signed.info.publisherSubject;
  }

  const sha256 = crypto.createHash('sha256').update(finalBuffer).digest('hex');

  return {
    buffer: finalBuffer,
    metadata: {
      tenantId: tenant.id,
      slug,
      companyName: tenant.companyName,
      installSerial,
      licenseKey: tenant.licenseKey,
      licenseStatus: tenant.licenseStatus,
      nicheId: tenant.nicheId,
      planId: tenant.planId,
      standaloneMode: bundleObj.standaloneMode,
      bundledNodeRuntime: Boolean(nodeRuntime),
      ...(nodeRuntime ? { bundledNodeVersion: nodeRuntime.version } : {}),
      ...(nodeModulesArchive ? { bundledPackageCount: nodeModulesArchive.packageCount } : {}),
      offlineComplete: Boolean(nodeRuntime && nodeModulesArchive),
      authenticodeSigned,
      ...(publisherSubject ? { publisherSubject } : {}),
      exeFilename,
      exeSizeBytes: finalBuffer.length,
      sha256,
      architecture: 'Windows x64 (PE32+)',
      obfuscationLayers: [
        'Instalador GUI Windows x64 (.exe) com ícone, metadados VersionInfo e desinstalador oficial',
        bundleObj.standaloneMode
          ? 'Modo 100% Autônomo (Banco JSON Local, Chat Multi-Sessão, Áudio/Visão IA, Cards PNG & PIX)'
          : 'Agente WhatsApp local sincronizado em segundo plano + bandeja do Windows',
        nodeRuntime && nodeModulesArchive
          ? `100% Offline: Node.js ${nodeRuntime.version} + ${nodeModulesArchive.packageCount} dependências embutidos (zero internet)`
          : nodeModulesArchive
            ? `Todas as ${nodeModulesArchive.packageCount} dependências WhatsApp/QR/Pino embarcadas no .exe (zero npm install)`
            : 'Instalação automática de runtime Node.js e pacotes WhatsApp locais',
        authenticodeSigned
          ? `Assinado digitalmente via Authenticode PKCS#7 (${publisherSubject || 'Certificado Publicador'})`
          : 'Extrator rápido em memória (C# + XOR/Deflate ZSPB/ZSPN/ZSPR) com Serial & Selo Offline',
      ],
      builtAt,
    },
    debugOffsets: {
      keyFileOffset: textSec.keyFileOffset,
      cmdLengthFileOffset: textSec.cmdLengthFileOffset,
      dataFileOffset: DATA_RAW_PTR,
      cmdByteLength: encryptedCmd.length,
      zspbFileOffset: DATA_RAW_PTR + zspbOffsetInData,
      zspnFileOffset: zspnOffsetInData >= 0 ? DATA_RAW_PTR + zspnOffsetInData : null,
      zsprFileOffset: zsprOffsetInData >= 0 ? DATA_RAW_PTR + zsprOffsetInData : null,
      rsrcFileOffset: rsrcRawPtr,
      rsrcRva,
    },
  };
}

/**
 * Verifies the structural PE32+ GUI headers, embedded `.rsrc` icon section, PE CheckSum,
 * and ZSPX binary integrity hash of a compiled tenant installer `.exe`.
 */
export function verifyCompiledExeIntegrity(peBuffer: Buffer): {
  valid: boolean;
  reason: string;
  sha256: string;
} {
  const sha256 = crypto.createHash('sha256').update(peBuffer).digest('hex');
  if (peBuffer.length < 0x800 + 64) {
    return { valid: false, reason: 'Arquivo binário truncado.', sha256 };
  }
  if (peBuffer.readUInt16LE(0) !== 0x5a4d) {
    return { valid: false, reason: 'Assinatura DOS MZ inválida.', sha256 };
  }
  const peOffset = peBuffer.readUInt32LE(0x3c);
  if (peOffset !== 0x80 || peBuffer.readUInt32LE(peOffset) !== 0x00004550) {
    return { valid: false, reason: 'Cabeçalho PE\\0\\0 inválido.', sha256 };
  }
  if (peBuffer.readUInt16LE(peOffset + 4) !== 0x8664) {
    return { valid: false, reason: 'Arquitetura COFF não é AMD64.', sha256 };
  }
  if (peBuffer.readUInt16LE(peOffset + 6) !== 4) {
    return { valid: false, reason: 'Número de seções PE32+ inválido.', sha256 };
  }
  if (peBuffer.readUInt16LE(peOffset + 24) !== 0x020b) {
    return { valid: false, reason: 'Optional Header não é PE32+ (64-bit).', sha256 };
  }
  if (peBuffer.readUInt16LE(0xdc) !== 2) {
    return { valid: false, reason: 'Subsistema Windows GUI inválido.', sha256 };
  }

  const checksumFieldOffset = peOffset + 24 + 0x40;
  const storedChecksum = peBuffer.readUInt32LE(checksumFieldOffset);
  const expectedChecksum = computePeChecksum(peBuffer, checksumFieldOffset);
  if (storedChecksum !== expectedChecksum) {
    return { valid: false, reason: 'PE CheckSum divergente (binário adulterado).', sha256 };
  }

  // Locate sections from section table (0x188)
  const textRawPtr = peBuffer.readUInt32LE(0x188 + 0 * 40 + 20);
  const textRawSize = peBuffer.readUInt32LE(0x188 + 0 * 40 + 16);
  const idataRawPtr = peBuffer.readUInt32LE(0x188 + 1 * 40 + 20);
  const idataRawSize = peBuffer.readUInt32LE(0x188 + 1 * 40 + 16);
  const dataRawPtr = peBuffer.readUInt32LE(0x188 + 2 * 40 + 20);
  const dataRawSize = peBuffer.readUInt32LE(0x188 + 2 * 40 + 16);

  const textSlice = peBuffer.subarray(textRawPtr, textRawPtr + textRawSize);
  const idataSlice = peBuffer.subarray(idataRawPtr, idataRawPtr + idataRawSize);
  const dataSlice = peBuffer.subarray(dataRawPtr, dataRawPtr + dataRawSize);

  const movR10Idx = textSlice.indexOf(Buffer.from([0x31, 0xc9, 0x41, 0xba]));
  if (movR10Idx < 0) {
    return { valid: false, reason: 'Stub .text nativo não reconhecido.', sha256 };
  }
  const cmdLen = textSlice.readUInt32LE(movR10Idx + 4);
  const zspbIdx = dataSlice.indexOf(Buffer.from(ZSPB_BUNDLE_MAGIC, 'ascii'), cmdLen);
  if (zspbIdx < cmdLen || zspbIdx + 8 > dataSlice.length) {
    return { valid: false, reason: 'Bloco ZSPB ofuscado ausente.', sha256 };
  }
  const zspbLen = dataSlice.readUInt32LE(zspbIdx + 4);
  if (zspbLen <= 0 || zspbIdx + 8 + zspbLen > dataSlice.length) {
    return { valid: false, reason: 'Comprimento do bloco ZSPB inválido.', sha256 };
  }
  const zspbBlock = dataSlice.subarray(zspbIdx, zspbIdx + 8 + zspbLen);

  const zspxIdx = dataSlice.lastIndexOf(Buffer.from(ZSPX_FOOTER_MAGIC, 'ascii'));
  if (zspxIdx < zspbIdx + 8 + zspbLen || zspxIdx + 8 + 32 > dataSlice.length) {
    return { valid: false, reason: 'Assinatura de integridade ZSPX ausente.', sha256 };
  }

  let zspnBlock: Buffer | null = null;
  let zsprSearchStart = zspbIdx + 8 + zspbLen;
  const zspnIdx = dataSlice.indexOf(Buffer.from(ZSPN_NODE_MODULES_MAGIC, 'ascii'), zsprSearchStart);
  if (zspnIdx >= zsprSearchStart && zspnIdx + 8 <= zspxIdx) {
    const zspnLen = dataSlice.readUInt32LE(zspnIdx + 4);
    if (zspnLen <= 0 || zspnIdx + 8 + zspnLen > zspxIdx) {
      return { valid: false, reason: 'Comprimento do bloco ZSPN inválido.', sha256 };
    }
    zspnBlock = dataSlice.subarray(zspnIdx, zspnIdx + 8 + zspnLen);
    zsprSearchStart = zspnIdx + 8 + zspnLen;
  }

  let zsprBlock: Buffer | null = null;
  const zsprIdx = dataSlice.indexOf(Buffer.from(ZSPR_NODE_RUNTIME_MAGIC, 'ascii'), zsprSearchStart);
  if (zsprIdx >= zsprSearchStart && zsprIdx + 8 <= zspxIdx) {
    const zsprLen = dataSlice.readUInt32LE(zsprIdx + 4);
    if (zsprLen <= 0 || zsprIdx + 8 + zsprLen > zspxIdx) {
      return { valid: false, reason: 'Comprimento do bloco ZSPR inválido.', sha256 };
    }
    zsprBlock = dataSlice.subarray(zsprIdx, zsprIdx + 8 + zsprLen);
  }

  const trailerLen = dataSlice.readUInt32LE(zspxIdx + 4);
  if (trailerLen <= 0 || zspxIdx + 8 + trailerLen + 32 > dataSlice.length) {
    return { valid: false, reason: 'Comprimento do bloco ZSPX inválido.', sha256 };
  }
  const trailerObf = dataSlice.subarray(zspxIdx + 8, zspxIdx + 8 + trailerLen);
  const storedHash = dataSlice.subarray(zspxIdx + 8 + trailerLen, zspxIdx + 8 + trailerLen + 32);

  const encryptedCmd = dataSlice.subarray(0, cmdLen);
  const expectedHasher = crypto
    .createHash('sha256')
    .update(textSlice)
    .update(idataSlice)
    .update(encryptedCmd)
    .update(zspbBlock);
  if (zspnBlock) {
    expectedHasher.update(zspnBlock);
  }
  if (zsprBlock) {
    expectedHasher.update(zsprBlock);
  }
  const expectedHash = expectedHasher.update(trailerObf).digest();

  if (!crypto.timingSafeEqual(storedHash, expectedHash)) {
    return { valid: false, reason: 'Hash SHA-256 interno ZSPX divergente.', sha256 };
  }

  // Optional DataDirectory[4] Authenticode WIN_CERTIFICATE bounds validation
  const certOff = peBuffer.readUInt32LE(peOffset + 24 + 0x70 + 4 * 8);
  const certSz = peBuffer.readUInt32LE(peOffset + 24 + 0x70 + 4 * 8 + 4);
  if (certOff > 0 || certSz > 0) {
    const authInfo = inspectPeAuthenticodeSignature(peBuffer);
    if (!authInfo.signed) {
      return { valid: false, reason: 'Tabela Authenticode WIN_CERTIFICATE inválida ou truncada.', sha256 };
    }
  }

  return { valid: true, reason: 'Executável PE32+ GUI com ícone, VersionInfo, dependências e integridade verificados.', sha256 };
}
