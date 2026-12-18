// Minimal QR Code generator (ISO/IEC 18004): byte mode, error correction level M,
// versions 1 to 10 (up to 213 bytes, plenty for a URL). Runs fully offline.
// Structure follows Project Nayuki's reference implementation (MIT).
const QR = (() => {
  // Level M tables, index = version.
  const ECC_PER_BLOCK = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26]
  const BLOCKS = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5]
  const FORMAT_M = 0

  const rawModules = ver => {
    let r = (16 * ver + 128) * ver + 64
    if (ver >= 2) {
      const align = Math.floor(ver / 7) + 2
      r -= (25 * align - 10) * align - 55
      if (ver >= 7) r -= 36
    }
    return r
  }
  const dataCodewords = ver => Math.floor(rawModules(ver) / 8) - ECC_PER_BLOCK[ver] * BLOCKS[ver]

  function gfMul(x, y) {
    let z = 0
    for (let i = 7; i >= 0; i--) {
      z = (z << 1) ^ ((z >>> 7) * 0x11d)
      z ^= ((y >>> i) & 1) * x
    }
    return z
  }
  function rsDivisor(degree) {
    const r = new Array(degree - 1).fill(0).concat([1])
    let root = 1
    for (let i = 0; i < degree; i++) {
      for (let j = 0; j < r.length; j++) {
        r[j] = gfMul(r[j], root)
        if (j + 1 < r.length) r[j] ^= r[j + 1]
      }
      root = gfMul(root, 0x02)
    }
    return r
  }
  function rsRemainder(data, divisor) {
    const r = divisor.map(() => 0)
    for (const b of data) {
      const factor = b ^ r.shift()
      r.push(0)
      divisor.forEach((coef, i) => { r[i] ^= gfMul(coef, factor) })
    }
    return r
  }

  function withEcc(data, ver) {
    const nBlocks = BLOCKS[ver], eccLen = ECC_PER_BLOCK[ver], raw = Math.floor(rawModules(ver) / 8)
    const nShort = nBlocks - raw % nBlocks, shortLen = Math.floor(raw / nBlocks), div = rsDivisor(eccLen)
    const blocks = []
    for (let i = 0, k = 0; i < nBlocks; i++) {
      const dat = data.slice(k, k + shortLen - eccLen + (i < nShort ? 0 : 1))
      k += dat.length
      const ecc = rsRemainder(dat, div)
      if (i < nShort) dat.push(0)
      blocks.push(dat.concat(ecc))
    }
    const out = []
    for (let i = 0; i < blocks[0].length; i++) blocks.forEach((b, j) => { if (i !== shortLen - eccLen || j >= nShort) out.push(b[i]) })
    return out
  }

  function encode(text) {
    const bytes = Array.from(new TextEncoder().encode(String(text)))
    let ver = 1
    for (; ver <= 10; ver++) {
      const ccBits = ver <= 9 ? 8 : 16
      if (4 + ccBits + bytes.length * 8 <= dataCodewords(ver) * 8) break
    }
    if (ver > 10) throw new Error('Text too long for the QR generator')
    const bits = []
    const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1) }
    put(4, 4); put(bytes.length, ver <= 9 ? 8 : 16); bytes.forEach(b => put(b, 8))
    const cap = dataCodewords(ver) * 8
    put(0, Math.min(4, cap - bits.length)); put(0, (8 - bits.length % 8) % 8)
    for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) put(pad, 8)
    const data = []
    for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => a << 1 | b, 0))
    return draw(withEcc(data, ver), ver)
  }

  function draw(codewords, ver) {
    const size = ver * 4 + 17
    const m = Array.from({ length: size }, () => new Array(size).fill(false))
    const fn = Array.from({ length: size }, () => new Array(size).fill(false))
    const set = (x, y, dark) => { m[y][x] = dark; fn[y][x] = true }
    for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0) }
    const finder = (cx, cy) => {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4)
      }
    }
    finder(3, 3); finder(size - 4, 3); finder(3, size - 4)
    const pos = []
    if (ver > 1) {
      const n = Math.floor(ver / 7) + 2, step = Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2
      pos.push(6)
      for (let p = size - 7; pos.length < n; p -= step) pos.splice(1, 0, p)
    }
    pos.forEach((a, i) => pos.forEach((b, j) => {
      if (i === 0 && j === 0 || i === 0 && j === pos.length - 1 || i === pos.length - 1 && j === 0) return
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(a + dx, b + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
    }))
    const format = mask => {
      const data = FORMAT_M << 3 | mask
      let rem = data
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
      const bits = (data << 10 | rem) ^ 0x5412, bit = i => ((bits >>> i) & 1) === 1
      for (let i = 0; i <= 5; i++) set(8, i, bit(i))
      set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8))
      for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i))
      for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i))
      for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i))
      set(8, size - 8, true)
    }
    format(0)
    if (ver >= 7) {
      let rem = ver
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
      const bits = ver << 12 | rem
      for (let i = 0; i < 18; i++) {
        const dark = ((bits >>> i) & 1) === 1, a = size - 11 + i % 3, b = Math.floor(i / 3)
        set(a, b, dark); set(b, a, dark)
      }
    }
    // Zigzag placement of the codewords.
    let i = 0
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5
      for (let vert = 0; vert < size; vert++) for (let j = 0; j < 2; j++) {
        const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert
        if (!fn[y][x] && i < codewords.length * 8) { m[y][x] = ((codewords[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++ }
      }
    }
    const masks = [
      (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0,
      (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0,
    ]
    const applyMask = k => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && masks[k](x, y)) m[y][x] = !m[y][x] }
    let best = 0, bestScore = Infinity
    for (let k = 0; k < 8; k++) {
      applyMask(k); format(k)
      const s = penalty(m, size)
      if (s < bestScore) { best = k; bestScore = s }
      applyMask(k)
    }
    applyMask(best); format(best)
    return { size, modules: m, version: ver, mask: best }
  }

  // Readability penalty used only to pick the mask (any mask is valid).
  function penalty(m, size) {
    let score = 0
    const runs = line => {
      let s = 0, color = line[0], len = 1
      for (let i = 1; i <= size; i++) {
        if (i < size && line[i] === color) { len++; continue }
        if (len >= 5) s += 3 + (len - 5)
        if (i < size) { color = line[i]; len = 1 }
      }
      const str = line.map(v => v ? 1 : 0).join('')
      for (const pat of ['10111010000', '00001011101']) for (let p = str.indexOf(pat); p >= 0; p = str.indexOf(pat, p + 1)) s += 40
      return s
    }
    for (let y = 0; y < size; y++) score += runs(m[y])
    for (let x = 0; x < size; x++) score += runs(m.map(r => r[x]))
    for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) {
      const c = m[y][x]
      if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) score += 3
    }
    const dark = m.reduce((a, r) => a + r.filter(Boolean).length, 0), total = size * size
    score += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10
    return score
  }

  // SVG with a 4-module quiet zone, one path for all dark modules.
  function svg(text, { color = '#000', label = '' } = {}) {
    const { size, modules } = encode(text), q = 4, n = size + q * 2
    let d = ''
    modules.forEach((row, y) => row.forEach((dark, x) => { if (dark) d += `M${x + q} ${y + q}h1v1h-1z` }))
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img"${label ? ` aria-label="${label.replaceAll('"', '&quot;')}"` : ''}><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="${color}"/></svg>`
  }

  return { encode, svg }
})()
