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
 * 用一组编码尝试解码同一段字节，返回最佳结果
 * 用于二进制文件没有明确后缀的场景
 */
export function bestDecodingForBytes(
  bytes: Uint8Array,
  encodings: readonly string[] = DEFAULT_TEXT_ENCODINGS,
): { text: string; encoding: string; score: number } {
  let bestResult = ''
  let bestScore = 0
  let bestEncoding = ''

  for (const encoding of encodings) {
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
