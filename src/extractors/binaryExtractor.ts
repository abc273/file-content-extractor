/**
 * 二进制文件文本提取（兜底）
 *
 * 适用：.doc、未知后缀、看起来是二进制的 .txt 等
 *
 * 策略：
 * 1. 用 TextDecoder 在一组编码里挑得分最高的解码结果
 * 2. 如果还是空，扫描可打印 ASCII 拼成单词
 * 3. 还不行就扫 UTF-8 / GBK 中文 2~3 字节序列
 * 4. 最后兜底：激进扫描，把所有可能是中文或可打印 ASCII 的字节全捞出来
 */

import { bestDecodingForBytes, readFileAsArrayBuffer } from '../utils/encoding'

export async function extractFromBinary(
  file: File | Blob,
): Promise<{ text: string; encoding: string }> {
  const buffer = await readFileAsArrayBuffer(file)
  const bytes = new Uint8Array(buffer)

  // 1) 多编码评分
  const { text: bestText, encoding } = bestDecodingForBytes(bytes)
  let result = bestText

  // 2) 基本可打印 ASCII 提取
  if (!result || result.trim().length === 0) {
    result = extractBasicText(bytes)
  }

  // 3) 扩展字符（含中文）
  if (!result || result.trim().length === 0) {
    result = extractExtendedText(bytes)
  }

  // 4) 清理 + 中文特殊处理
  if (result && result.trim().length > 0) {
    result = result
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]+/g, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/\n{2,}/g, '\n\n')
      .trim()

    const chineseChars = result.match(/[\u4E00-\u9FFF]/g) || []
    const chineseRatio = chineseChars.length / result.length
    if (chineseRatio > 0.1) {
      result = result
        .replace(/[^\x20-\x7E\u4E00-\u9FFF\u3000-\u303F\uFF00-\uFFEF]+/g, ' ')
        .replace(/([\u4E00-\u9FFF])\s+([\u4E00-\u9FFF])/g, '$1$2')
        .replace(/\s*([，。！？；：、])\s*/g, '$1 ')
    }
  }

  // 5) 质量太差就激进扫描
  if (!result || result.trim().length < 15) {
    const aggressive = aggressiveScan(bytes)
    if (aggressive.length > 0 && (!result || aggressive.length > result.length * 1.2)) {
      result = aggressive
    }
  }

  return { text: result ?? '', encoding }
}

/** 从二进制里挑出连续可打印 ASCII 片段 */
function extractBasicText(bytes: Uint8Array): string {
  let out = ''
  let word = ''
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]
    if ((b >= 32 && b <= 126) || b === 9 || b === 10 || b === 13) {
      word += String.fromCharCode(b)
    } else if (word.length > 0) {
      if (word.trim().length > 1) out += word + ' '
      word = ''
    }
  }
  if (word.trim().length > 1) out += word
  return out.replace(/\s+/g, ' ').trim()
}

/** 二进制里扫 UTF-8/GBK 中文 + 可打印 ASCII */
function extractExtendedText(bytes: Uint8Array): string {
  let out = ''
  let currentBlock = ''

  // 先扫中文（UTF-8 3 字节、GBK 2 字节）
  for (let i = 0; i < bytes.length - 2; i++) {
    if (
      bytes[i] >= 0xe0 &&
      bytes[i] <= 0xef &&
      bytes[i + 1] >= 0x80 &&
      bytes[i + 1] <= 0xbf &&
      bytes[i + 2] >= 0x80 &&
      bytes[i + 2] <= 0xbf
    ) {
      try {
        const decoder = new TextDecoder('UTF-8')
        const ch = decoder.decode(bytes.slice(i, i + 3))
        if (/[\u4E00-\u9FFF]/.test(ch)) {
          out += ch
          i += 2
          continue
        }
      } catch {
        // 跳过
      }
    } else if (
      bytes[i] >= 0x81 &&
      bytes[i] <= 0xfe &&
      bytes[i + 1] >= 0x40 &&
      bytes[i + 1] <= 0xfe
    ) {
      try {
        const decoder = new TextDecoder('GB18030')
        const ch = decoder.decode(new Uint8Array([bytes[i], bytes[i + 1]]))
        if (ch && !/[\x00-\x1F]/.test(ch)) {
          out += ch
          i += 1
          continue
        }
      } catch {
        // 跳过
      }
    }
  }

  // 再扫可打印 ASCII
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] >= 32 && bytes[i] <= 255) {
      currentBlock += String.fromCharCode(bytes[i])
    } else if (currentBlock.length > 0) {
      if (currentBlock.match(/[a-zA-Z0-9]{2,}/)) {
        out += currentBlock + ' '
      }
      currentBlock = ''
    }
  }
  if (currentBlock.match(/[a-zA-Z0-9]{2,}/)) {
    out += currentBlock
  }

  return out.replace(/[^\x20-\x7E\u4E00-\u9FFF\u3000-\u303F]+/g, ' ').replace(/\s+/g, ' ').trim()
}

/** 激进扫描：把任何可能是中文字节或可打印 ASCII 都拼起来 */
function aggressiveScan(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length - 1; i++) {
    if ((bytes[i] >= 0x81 && bytes[i] <= 0xfe) || (bytes[i] >= 0xe0 && bytes[i] <= 0xef)) {
      for (let len = 2; len <= 4 && i + len <= bytes.length; len++) {
        let matched = false
        for (const enc of ['GB18030', 'UTF-8', 'Big5']) {
          try {
            const decoder = new TextDecoder(enc, { fatal: false })
            const ch = decoder.decode(bytes.slice(i, i + len))
            if (/[\u4E00-\u9FFF]/.test(ch)) {
              out += ch
              i += len - 1
              matched = true
              break
            }
          } catch {
            // 跳过
          }
        }
        if (matched) break
      }
    } else if (bytes[i] >= 32 && bytes[i] <= 126) {
      out += String.fromCharCode(bytes[i])
    }
  }

  const patterns = [
    /[a-zA-Z0-9]{2,}/g,
    /[\u4E00-\u9FFF]{1,}/g,
    /[a-zA-Z0-9\u4E00-\u9FFF]{2,}/g,
  ]
  const words: string[] = []
  for (const p of patterns) {
    const ms = out.match(p) || []
    words.push(...ms)
  }
  return words.join(' ')
}
