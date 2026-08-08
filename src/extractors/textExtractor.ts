/**
 * TXT / 无后缀纯文本提取
 *
 * 策略：
 * 1. 先看是不是二进制文件，是的话走二进制兜底
 * 2. 文本文件按编码列表逐个 FileReader 读取，用 containsGarbledText 检测乱码
 * 3. 第一个不乱码的编码直接采用
 */

import {
  DEFAULT_TEXT_ENCODINGS,
  containsGarbledText,
  isBinaryBytes,
  normalizeLineEndings,
  readFileAsText,
} from '../utils/encoding'
import { extractFromBinary } from './binaryExtractor'

export async function extractFromText(file: File | Blob): Promise<{ text: string; encoding: string }> {
  const isBin = await isBinaryBytes(file)
  if (isBin) {
    const r = await extractFromBinary(file)
    return { text: r.text, encoding: r.encoding }
  }

  // 逐个编码试
  for (let i = 0; i < DEFAULT_TEXT_ENCODINGS.length; i++) {
    const encoding = DEFAULT_TEXT_ENCODINGS[i]
    try {
      let text = await readFileAsText(file, encoding)
      text = normalizeLineEndings(text)

      if (!containsGarbledText(text) || i === DEFAULT_TEXT_ENCODINGS.length - 1) {
        return { text, encoding }
      }
    } catch {
      // 这个编码读失败，继续下一个
    }
  }

  return { text: '', encoding: '' }
}
