import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';
import {
  buildProposalCardSvg,
  clampTtsSpeed,
  type SimulationResult,
} from '../shared/consortium.js';

const execFileAsync = promisify(execFile);

export const MEDIA_DIR = path.resolve(process.cwd(), 'data', 'media');

export async function ensureMediaDir(): Promise<void> {
  await fs.mkdir(MEDIA_DIR, { recursive: true });
}

export function extensionFromMime(mimeType: string): string {
  const clean = mimeType.split(';')[0]?.trim().toLowerCase() ?? '';
  if (clean === 'image/png') return 'png';
  if (clean === 'image/jpeg' || clean === 'image/jpg') return 'jpg';
  if (clean === 'image/webp') return 'webp';
  if (clean === 'audio/ogg') return 'ogg';
  if (clean === 'audio/mpeg' || clean === 'audio/mp3') return 'mp3';
  if (clean === 'audio/wav' || clean === 'audio/wave') return 'wav';
  if (clean === 'audio/webm') return 'webm';
  if (clean === 'audio/mp4' || clean === 'audio/m4a') return 'm4a';
  return 'bin';
}

export async function saveMediaBuffer(
  buffer: Buffer,
  mimeType: string,
  prefix = 'media',
): Promise<{ filename: string; url: string; filePath: string }> {
  await ensureMediaDir();
  const ext = extensionFromMime(mimeType);
  const id = crypto.randomBytes(6).toString('hex');
  const filename = `${prefix}-${Date.now()}-${id}.${ext}`;
  const filePath = path.join(MEDIA_DIR, filename);
  await fs.writeFile(filePath, buffer);
  return {
    filename,
    url: `/api/media/${filename}`,
    filePath,
  };
}

export async function convertAudioToOggOpus(inputBuffer: Buffer, inputExt = 'wav'): Promise<{
  buffer: Buffer;
  mimeType: string;
}> {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'consorciobot-ptt-'));
  const inPath = path.join(tmpDir, `in.${inputExt}`);
  const outPath = path.join(tmpDir, 'out.ogg');
  try {
    await fs.writeFile(inPath, inputBuffer);
    await execFileAsync('ffmpeg', [
      '-y',
      '-i',
      inPath,
      '-vn',
      '-c:a',
      'libopus',
      '-b:a',
      '32k',
      '-ar',
      '48000',
      '-ac',
      '1',
      outPath,
    ]);
    const oggBuffer = await fs.readFile(outPath);
    return { buffer: oggBuffer, mimeType: 'audio/ogg; codecs=opus' };
  } catch {
    return {
      buffer: inputBuffer,
      mimeType: inputExt === 'wav' ? 'audio/wav' : `audio/${inputExt}`,
    };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function convertAudioToWav(inputBuffer: Buffer, inputExt = 'ogg'): Promise<{
  buffer: Buffer;
  mimeType: string;
}> {
  if (inputExt === 'wav' || inputExt === 'mp3') {
    return { buffer: inputBuffer, mimeType: inputExt === 'wav' ? 'audio/wav' : 'audio/mp3' };
  }
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'consorciobot-wav-'));
  const inPath = path.join(tmpDir, `in.${inputExt}`);
  const outPath = path.join(tmpDir, 'out.wav');
  try {
    await fs.writeFile(inPath, inputBuffer);
    await execFileAsync('ffmpeg', [
      '-y',
      '-i',
      inPath,
      '-vn',
      '-ar',
      '16000',
      '-ac',
      '1',
      outPath,
    ]);
    const wavBuffer = await fs.readFile(outPath);
    return { buffer: wavBuffer, mimeType: 'audio/wav' };
  } catch {
    return { buffer: inputBuffer, mimeType: `audio/${inputExt}` };
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function adjustWavSpeed(wavBuffer: Buffer, speed: number): Promise<Buffer> {
  const safeSpeed = clampTtsSpeed(speed);
  if (Math.abs(safeSpeed - 1) < 0.01) {
    return wavBuffer;
  }

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'consorciobot-speed-'));
  const inPath = path.join(tmpDir, 'in.wav');
  const outPath = path.join(tmpDir, 'out.wav');
  try {
    await fs.writeFile(inPath, wavBuffer);
    await execFileAsync('ffmpeg', [
      '-y',
      '-i',
      inPath,
      '-vn',
      '-filter:a',
      `atempo=${safeSpeed.toFixed(2)}`,
      outPath,
    ]);
    return await fs.readFile(outPath);
  } catch {
    return wavBuffer;
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function renderProposalCardPng(params: {
  companyName: string;
  nicheName: string;
  customerName: string;
  categoryLabel: string;
  simulation: SimulationResult;
}): Promise<Buffer> {
  const svg = buildProposalCardSvg(params);
  return sharp(Buffer.from(svg, 'utf-8')).png().toBuffer();
}
