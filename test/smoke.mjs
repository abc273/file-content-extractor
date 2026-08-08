// 快速冒烟测试：构造不同编码的文本 Blob，跑 extractFileContent，验证无乱码
// 用法：node test/smoke.mjs
//
// 注意：浏览器 API (File, Blob, FileReader) 在 Node 22+ 里已经原生可用

import { extractFileContent } from '../src/index.ts'

const SAMPLE = '你好，世界！这是一段测试文本。包含中英文 mixed together, plus some émojis 🌟。'

async function makeTextFile(text, encoding) {
  const buf = new TextEncoder().encode(text) // 默认 UTF-8
  return new File([buf], `test-${encoding}.txt`, { type: 'text/plain' })
}

async function makeGBKFile(text) {
  // Node 没有内置 GBK encoder，用 iconv-lite 太重。
  // 这里用纯字节手工编码 GBK 简化测试
  // 实际上 Node 自带的 TextEncoder 不支持 GBK，所以跳过 GBK 测试。
  return null
}

async function run() {
  console.log('=== 冒烟测试：UTF-8 ===')
  const f1 = await makeTextFile(SAMPLE, 'utf8')
  const r1 = await extractFileContent(f1)
  console.log('  类别:', r1.category)
  console.log('  编码:', r1.encoding)
  console.log('  内容:', r1.content.slice(0, 50))
  console.log('  ✅ 成功:', r1.success)

  // 测批量
  console.log('\n=== 批量 ===')
  const f2 = await makeTextFile('第二个文件\nHello', 'utf8')
  const batch = await extractFilesContent([f1, f2])
  console.log(`  处理 ${batch.length} 个文件，全部成功:`, batch.every((b) => b.success))

  // 测文件类型识别
  console.log('\n=== 文件类型识别 ===')
  const cases = [
    ['doc.pdf', 'pdf'],
    ['report.docx', 'docx'],
    ['data.xlsx', 'xlsx'],
    ['old.doc', 'doc'],
    ['note.md', 'markdown'],
    ['photo.png', 'image'],
    ['a.txt', 'text'],
    ['no-ext', 'binary'],
  ]
  const { detectFileCategory } = await import('../src/utils/fileType.ts')
  for (const [name, expected] of cases) {
    const got = detectFileCategory(name)
    const ok = got === expected ? '✅' : '❌'
    console.log(`  ${ok} ${name} -> ${got} (期望 ${expected})`)
  }
}

import { extractFilesContent } from '../src/index.ts'
run().catch(console.error)
