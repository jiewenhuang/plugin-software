// @vitest-environment node
import { globSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'

const styles = globSync('src/**/*.{vue,scss}').flatMap((file) => {
  const source = readFileSync(file, 'utf8')
  if (file.endsWith('.scss')) return [{ file, css: source }]
  return Array.from(source.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g), (match) => ({
    file,
    css: match[1] ?? '',
  }))
})

describe('Halo Console styles', () => {
  it('keeps software styles in their plugin layer', () => {
    expect(styles.length).toBeGreaterThan(0)
    for (const { file, css } of styles) {
      expect(css.trim(), file).toMatch(/^@layer halo-plugins\.software\s*\{/)
    }
  })

  it('uses tokens defined by the supported Halo version', () => {
    const require = createRequire(import.meta.url)
    const tokens = require.resolve('@halo-dev/design-tokens/tokens.css')
    const root = dirname(tokens)
    const css = globSync('**/*.css', { cwd: root })
      .map((file) => readFileSync(join(root, file), 'utf8'))
      .join('\n')
    const declared = new Set(Array.from(css.matchAll(/(--ui-[\w-]+)\s*:/g), (match) => match[1]))
    for (const { file, css } of styles) {
      for (const [, token] of css.matchAll(/var\((--ui-[\w-]+)/g)) {
        expect(declared.has(token), file + ' uses unknown token ' + token).toBe(true)
      }
    }
  })
})
