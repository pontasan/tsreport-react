import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const FONT_PATH = resolve('tests/fixtures/fonts/Roboto-Regular.ttf')
const FONT_URL = 'https://raw.githubusercontent.com/googlefonts/roboto-2/38062f4b4a0be4346d07a928408da21602545e9e/src/hinted/Roboto-Regular.ttf'

export async function setup(): Promise<void> {
  if (existsSync(FONT_PATH)) return

  const response = await fetch(FONT_URL)
  if (!response.ok) throw new Error(`Failed to download test font: ${response.status} ${response.statusText}`)

  mkdirSync(resolve('tests/fixtures/fonts'), { recursive: true })
  writeFileSync(FONT_PATH, new Uint8Array(await response.arrayBuffer()))
}
