/**
 * TXT / 无后缀纯文本提取
 *
 * 策略：
 * 1. 先看是不是二进制文件，是的话走二进制兜底
 * 2. 拿到字节后，用 bestDecodingForBytes 对所有候选编码打分，挑最佳
 *    （不要按顺序遍历 + 乱码检测——GB18030 是 UTF-8 的超集，能"解"出
 *     看起来合理但实际错误的内容，骗过 containsGarbledText）
 */

import { isBinaryBytes, readFileAsArrayBuffer, bestDecodingForBytes, DEFAULT_TEXT_ENCODINGS, normalizeLineEndings } from '../utils/encoding'
import { extractFromBinary } from './binaryExtractor'

export async function extractFromText(file: File | Blob): Promise<{ text: string; encoding: string }> {
  const isBin = await isBinaryBytes(file)
  if (isBin) {
    const r = await extractFromBinary(file)
    return r
  }

  // 拿到字节
  const buf = await readFileAsArrayBuffer(file)
  const bytes = new Uint8Array(buf)

  // 全部候选编码打分，挑最高分
  const { text, encoding } = bestDecodingForBytes(bytes, DEFAULT_TEXT_ENCODINGS)
  return { text: normalizeLineEndings(text), encoding }
}
