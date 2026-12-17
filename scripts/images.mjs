import sharp from 'sharp'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// The type checker needs the generated manifest even on a fresh checkout.
if (process.argv.includes('--if-missing') && existsSync('src/pictures.json')) process.exit(0)

// The current reference shots are temporary. Keep their crop in the existing CSS.
const logo = 'public/icon-512.png'
await sharp(logo).resize(180).png().toFile('public/apple-touch-icon.png')
await sharp(logo)
  .resize(456)
  .extend({ top: 28, bottom: 28, left: 28, right: 28, background: '#fff' })
  .png()
  .toFile('public/icon-maskable.png')
if (process.argv[2] === 'site') {
  const images = Object.create(null)
  const output = 'public/optimized'
  await mkdir(output, { recursive: true })
  async function generate(key, file, widths, transparent = false) {
    const input = await readFile(join('src/assets', file))
    const { width, height } = await sharp(input).metadata()
    const name = createHash('sha256').update(input).digest('hex').slice(0, 16)
    const info = { width, height }
    for (const format of ['avif', 'webp', transparent ? 'png' : 'jpeg']) {
      const sources = []
      for (const size of new Set(widths.map((w) => Math.min(w, width)))) {
        const path = '/optimized/' + name + '-' + size + '.' + format
        const image = sharp(input).autoOrient().resize({ width: size, withoutEnlargement: true })
        await image[format]({ quality: format === 'avif' ? 52 : 80, effort: 4 }).toFile('public' + path)
        sources.push(path + ' ' + size + 'w')
        info.src = path
      }
      info[format === 'avif' || format === 'webp' ? format : 'fallback'] = sources.join(', ')
    }
    images[key] = info
  }
  await generate('hero', 'tous-fondus-reference.jpg', [720, 1000, 1280])
  await generate('home', 'home-reference.jpg', [480, 780])
  await generate('frieze', 'frise-poya.png', [800, 1440, 2240], true)
  await generate('logo', 'logo-denree.png', [180, 420], true)
  for (const key of ['beer', 'tea', 'wine']) await generate(key, key + '.jpg', [280, 560])
  const dishes = await readdir('src/assets/dishes').catch((error) => {
    if (error.code !== 'ENOENT') throw error
    return []
  })
  for (const file of dishes.filter((file) => /\.(png|jpe?g|webp|avif)$/i.test(file))) {
    await generate('dish-' + file.slice(0, file.lastIndexOf('.')), 'dishes/' + file, [180, 420, 900, 1500])
  }
  await writeFile('src/pictures.json', JSON.stringify(images))
}
