import { defineConfig } from 'wxt'
import { homedir } from 'node:os'
import { join } from 'node:path'
import manifest from './CA/manifest.json' with { type: 'json' }

const video = process.env.KOMEKURA_VIDEO || 'sm9'
const profile = join(process.env.XDG_DATA_HOME || join(homedir(), '.local/share'), 'komekura/chromium')
const { background, manifest_version, ...settings } = manifest

export default defineConfig({
  publicDir: 'CA',
  manifestVersion: manifest_version,
  manifest: settings,
  hooks: {
    'build:publicAssets'(_, files) {
      const index = files.findIndex(file => file.relativeDest === 'manifest.json')
      if (index !== -1) files.splice(index, 1)
    },
  },
  webExt: {
    binaries: { chrome: process.env.CHROMIUM_PATH || 'chromium' },
    // web-ext が開発者モードを設定する先と、Chromium の起動先を一致させる。
    chromiumProfile: profile,
    keepProfileChanges: true,
    chromiumArgs: ['--lang=ja'],
    chromiumPref: {
      'intl.accept_languages': 'ja-JP,ja',
      'intl.selected_languages': 'ja-JP,ja',
    },
    startUrls: [`https://www.nicovideo.jp/watch/${video}`],
  },
})
