/**
 * 编码探测 & 乱码检测 & 多编码回退
 *
 * 设计要点：
 * 1. 浏览器 FileReader 原生只认 UTF-8/UTF-16/ISO-8859-1 这几个标签，其它中文编码（GBK、GB18030、Big5）需要用 TextDecoder 二次解码。
 * 2. 拿到字节之后，先用一组编码尝试解码，按"有效字符比例 + 中文加权 + 有意义模式数"打分，挑得分最高的。
 * 3. 单纯靠"有没有乱码字符"判断太脆，所以加了一层 containsGarbledText() 综合打分，
 *    把控制字符、U+FFFD、BOM、连续控制序列、非 ASCII 比例都纳入考量。
 */

/**
 * 文本编码尝试顺序。
 *
 * 重要：UTF-8 必须放在中文编码（GB18030/GBK/Big5）之前。
 * 因为这些中文编码是 UTF-8 的"超集"——它们能"解码"任何 UTF-8 字节序列，
 * 输出看起来合理的中文字符（虽然内容是错的），会骗过乱码检测。
 * 优先用 UTF-8 试，合法的 UTF-8 序列不会被 U+FFFD 替换，能正确判断。
 */
export const DEFAULT_TEXT_ENCODINGS = [
  // Unicode 必须先于中文编码（见上）
  'UTF-8',
  'UTF-16LE',
  'UTF-16BE',
  // 中文编码
  'GB18030',
  'GBK',
  'GB2312',
  'Big5',
  // 日韩
  'Shift-JIS',
  'EUC-JP',
  'EUC-KR',
  // 西欧
  'ISO-8859-1',
  'windows-1252',
  // 俄语
  'KOI8-R',
  'ISO-8859-5',
  'windows-1251',
] as const

/** 规范化行尾：CRLF/CR -> LF */
export function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
}

/**
 * 综合判断一段文本是否包含乱码
 * 返回 true 表示这段文本八成是错的编码解出来的，应该再试下一个编码
 */
export function containsGarbledText(text: string): boolean {
  if (!text || text.length === 0) return false

  // 控制字符
  const hasControlChars = /[\u0000-\u0008\u000B-\u000C\u000E-\u001F]/.test(text)
  // 替换字符 / BOM
  const hasReplacementChars = /[\uFFFD\uFEFF]/.test(text)
  // 怀疑是错误解码出来的中文+数字奇怪组合
  const suspiciousPatterns = /\u3000{2,}|\u9fa5\d|\d\u9fa5/.test(text)
  // 连续替换符 / 连续 NUL
  const suspiciousSequences = /\uFFFD{2,}|\u0000{2,}/.test(text)

  const totalChars = text.length
  const garbledChars = text.match(/[\uFFFD\uFEFF\u0000-\u0008\u000B-\u000C\u000E-\u001F]/g) || []
  const garbledRatio = totalChars > 0 ? garbledChars.length / totalChars : 0

  const nonAsciiCount = (text.match(/[^\x00-\x7F]/g) || []).length
  const nonAsciiRatio = totalChars > 0 ? nonAsciiCount / totalChars : 0

  return (
    (hasControlChars && garbledRatio > 0.01) ||
    (hasReplacementChars && garbledRatio > 0.03) ||
    suspiciousSequences ||
    (Boolean(suspiciousPatterns) && nonAsciiRatio > 0.3) ||
    garbledRatio > 0.05 ||
    (nonAsciiRatio > 0.7 && hasControlChars)
  )
}

/**
 * 给一段已解码的文本打分。分越高说明越像正常文本
 * - 有效字符（可见 ASCII + 中日韩）占比
 * - 包含中文时加权
 * - 连续有意义模式（单词 / 3+数字 / 2+中文）加分
 */
export function scoreText(text: string): number {
  if (!text || text.length === 0) return 0
  const validChars = text.match(/[\x20-\x7E\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF]/g) || []
  let score = validChars.length / text.length

  const chineseChars = text.match(/[\u4E00-\u9FFF]/g) || []
  if (chineseChars.length > 0) score *= 1.5

  const meaningfulPatterns =
    (text.match(/[a-zA-Z]{3,}|[0-9]{3,}|[\u4E00-\u9FFF]{2,}/g) || []).length
  score += meaningfulPatterns * 0.01

  // 含替换字符 / 控制字符的解码结果要扣分（说明这个编码解错了）
  if (text.includes('\uFFFD')) score *= 0.3
  const controlCount = (text.match(/[\u0000-\u0008\u000B-\u000C\u000E-\u001F]/g) || []).length
  if (controlCount > 0) score *= Math.max(0.1, 1 - controlCount / text.length)

  return score
}

/**
 * 检测字节序列是否是合法 UTF-8 格式
 *
 * 关键作用：UTF-8 字节序列有严格的格式（每个字符 1/2/3/4 字节，开头字节指示长度，
 * 后续字节以 10xxxxxx 开头）。GB18030 / GBK / Big5 都能"解码"任何 UTF-8 字节为
 * 看起来合理的中文字符，但 UTF-8 字节能被严格验证。
 *
 * 这个函数在字节序列"碰巧"是合法 UTF-8 格式时返回 true，让 bestDecodingForBytes
 * 能直接采用 UTF-8，而不会被 GB18030 的假中文骗过去。
 */
export function isValidUtf8Bytes(bytes: Uint8Array): boolean {
  let i = 0
  let trailingIncomplete = 0  // 末尾不完整字符的字节数（用于容忍截断）
  while (i < bytes.length) {
    const b = bytes[i]
    if (b < 0x80) {
      // ASCII 单字节
      i++
      trailingIncomplete = 0
    } else if ((b & 0xe0) === 0xc0) {
      // 2 字节字符：110xxxxx 10xxxxxx
      if (i + 1 >= bytes.length) { trailingIncomplete = 1; break }
      if ((bytes[i + 1] & 0xc0) !== 0x80) return false
      const code = ((b & 0x1f) << 6) | (bytes[i + 1] & 0x3f)
      if (code < 0x80) return false // 过短编码
      i += 2
      trailingIncomplete = 0
    } else if ((b & 0xf0) === 0xe0) {
      // 3 字节字符：1110xxxx 10xxxxxx 10xxxxxx
      if (i + 2 >= bytes.length) { trailingIncomplete = bytes.length - i; break }
      if ((bytes[i + 1] & 0xc0) !== 0x80) return false
      if ((bytes[i + 2] & 0xc0) !== 0x80) return false
      const code = ((b & 0x0f) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f)
      if (code < 0x800) return false // 过短编码
      // UTF-16 surrogate 范围 (D800-DFFF) 不应该出现在 UTF-8 里
      if (code >= 0xd800 && code <= 0xdfff) return false
      i += 3
      trailingIncomplete = 0
    } else if ((b & 0xf8) === 0xf0) {
      // 4 字节字符：11110xxx 10xxxxxx 10xxxxxx 10xxxxxx
      if (i + 3 >= bytes.length) { trailingIncomplete = bytes.length - i; break }
      if ((bytes[i + 1] & 0xc0) !== 0x80) return false
      if ((bytes[i + 2] & 0xc0) !== 0x80) return false
      if ((bytes[i + 3] & 0xc0) !== 0x80) return false
      const code = ((b & 0x07) << 18) | ((bytes[i + 1] & 0x3f) << 12) | ((bytes[i + 2] & 0x3f) << 6) | (bytes[i + 3] & 0x3f)
      if (code < 0x10000) return false // 过短编码
      if (code > 0x10ffff) return false // 超过 Unicode 最大码点
      i += 4
      trailingIncomplete = 0
    } else {
      // 不合法的 UTF-8 起始字节（不是连续字节 0x80-0xBF，也不是合法起始字节）
      return false
    }
  }
  // 允许末尾最多 3 字节不完整（4 字节字符理论上可能少 1-3 字节）
  // 但中间不能有不完整（前面那个 trailingIncomplete 会被重置为 0）
  return trailingIncomplete <= 3
}

/**
 * 用一组编码尝试解码同一段字节，返回最佳结果
 * 用于二进制文件没有明确后缀的场景
 */
export function bestDecodingForBytes(
  bytes: Uint8Array,
  encodings: readonly string[] = DEFAULT_TEXT_ENCODINGS,
): { text: string; encoding: string; score: number } {
  // 🚨 关键：先检测字节序列是否是合法 UTF-8。如果是，直接采用 UTF-8
  // 不走打分——因为 GB18030/GBK/Big5 是 UTF-8 的超集，它们能"解"出看起来合理但
  // 实际错误的"假中文"（例如把 "张三" 解成 "蔡玖空"），骗过所有基于字符范围的评分。
  // 字节格式本身是最可靠的判据。
  if (isValidUtf8Bytes(bytes)) {
    try {
      const decoder = new TextDecoder('UTF-8')
      const text = decoder.decode(bytes).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
      if (text.trim().length > 0) {
        return { text, encoding: 'UTF-8', score: scoreText(text) }
      }
    } catch {
      // fall through
    }
  }

  // 检查 UTF-16 BOM（FF FE / FE FF），如果是就强制采用 UTF-16
  if (bytes.length >= 2) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) {
      try {
        const decoder = new TextDecoder('UTF-16LE')
        const text = decoder.decode(bytes).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
        if (text.trim().length > 0) return { text, encoding: 'UTF-16LE', score: scoreText(text) }
      } catch { /* fall through */ }
    }
    if (bytes[0] === 0xfe && bytes[1] === 0xff) {
      try {
        const decoder = new TextDecoder('UTF-16BE')
        const text = decoder.decode(bytes).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
        if (text.trim().length > 0) return { text, encoding: 'UTF-16BE', score: scoreText(text) }
      } catch { /* fall through */ }
    }
  }

  // 否则走打分，挑出非 UTF-8 编码里的最佳
  let bestResult = ''
  let bestScore = 0
  let bestEncoding = ''

  for (const encoding of encodings) {
    // 已经处理过 UTF-8/UTF-16 跳过
    if (encoding === 'UTF-8' || encoding === 'UTF-16LE' || encoding === 'UTF-16BE') continue
    try {
      const decoder = new TextDecoder(encoding, { fatal: false })
      let text = decoder.decode(bytes)
      // 清掉控制字符
      text = text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')

      const score = scoreText(text)
      if (score > bestScore && text.trim().length > 0) {
        bestScore = score
        bestResult = text
        bestEncoding = encoding
      }
    } catch {
      // 忽略单个编码的失败
    }
  }

  return { text: bestResult, encoding: bestEncoding, score: bestScore }
}

/**
 * 用 FileReader 以指定编码读取文本
 * @param file 浏览器 File 对象
 * @param encoding 编码标签
 */
export function readFileAsText(file: File | Blob, encoding: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => resolve((e.target?.result as string) ?? '')
    reader.onerror = () => reject(new Error('FileReader error'))
    reader.readAsText(file, encoding)
  })
}

/**
 * 读取文件为 ArrayBuffer
 */
export function readFileAsArrayBuffer(file: File | Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => resolve((e.target?.result as ArrayBuffer) ?? new ArrayBuffer(0))
    reader.onerror = () => reject(new Error('FileReader error'))
    reader.readAsArrayBuffer(file)
  })
}

/**
 * 判断一段字节是否像二进制文件
 * 逻辑：看前 4KB 里控制字符 / NUL 比例
 */
export async function isBinaryBytes(file: File | Blob): Promise<boolean> {
  const slice = file.slice(0, 4096)
  const buffer = await readFileAsArrayBuffer(slice)
  const bytes = new Uint8Array(buffer)
  let controlCount = 0
  for (let i = 0; i < bytes.length; i++) {
    if (
      (bytes[i] >= 0 && bytes[i] <= 8) ||
      (bytes[i] >= 14 && bytes[i] <= 31) ||
      bytes[i] === 0
    ) {
      controlCount++
    }
  }
  return bytes.length > 0 && controlCount / bytes.length > 0.1
}
