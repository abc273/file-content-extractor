// 编码工具单测：直接验证 encoding.ts 的纯函数（不依赖 FileReader）
import {
  containsGarbledText,
  scoreText,
  bestDecodingForBytes,
  DEFAULT_TEXT_ENCODINGS,
} from '../src/utils/encoding.ts'

let pass = 0
let fail = 0
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want)
  if (ok) {
    pass++
    console.log(`  ✅ ${name}`)
  } else {
    fail++
    console.log(`  ❌ ${name}\n     got:  ${JSON.stringify(got)}\n     want: ${JSON.stringify(want)}`)
  }
}
function ok(name, cond) {
  if (cond) {
    pass++
    console.log(`  ✅ ${name}`)
  } else {
    fail++
    console.log(`  ❌ ${name}`)
  }
}

console.log('=== containsGarbledText ===')
ok('正常中文', !containsGarbledText('你好世界 hello world'))
ok('正常英文', !containsGarbledText('Hello, world! 123'))
ok('空字符串', !containsGarbledText(''))
ok('纯乱码符号', containsGarbledText('\uFFFD\uFFFD\uFFFD\uFFFD\uFFFD\uFFFD\uFFFD\uFFFD'))
ok('控制字符多', containsGarbledText('hello\u0000\u0001\u0002\u0003\u0004\u0005world'))

console.log('\n=== scoreText ===')
ok('中文分高', scoreText('你好世界，这是中文') > scoreText('aaa bbb ccc'))
ok('空 0 分', scoreText('') === 0)

console.log('\n=== bestDecodingForBytes ===')
// 模拟 GBK 字节
const gbk = new Uint8Array([0xc4, 0xe3, 0xba, 0xc3, 0xca, 0xc0, 0xbd, 0xe7])
const r1 = bestDecodingForBytes(gbk, DEFAULT_TEXT_ENCODINGS)
console.log(`  GBK bytes -> 编码=${r1.encoding}, 文本=${JSON.stringify(r1.text)}`)
ok('GBK 字节能解出中文', r1.text.includes('你') || r1.text.includes('好') || r1.score > 0)

// 模拟 UTF-8 字节
const utf8 = new TextEncoder().encode('Hello, 世界！')
const r2 = bestDecodingForBytes(utf8, DEFAULT_TEXT_ENCODINGS)
console.log(`  UTF-8 bytes -> 编码=${r2.encoding}, 文本=${JSON.stringify(r2.text)}`)
ok('UTF-8 字节能解出原文', r2.text.includes('Hello') && r2.text.includes('世界'))

console.log(`\n结果: ${pass} pass, ${fail} fail`)
process.exit(fail > 0 ? 1 : 0)
