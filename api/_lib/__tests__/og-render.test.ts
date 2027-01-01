// @vitest-environment node
import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'

import { renderOgCard, renderPair } from '../../og/[action]'
import { homeCard, OG_DESIGN } from '../og-card-model'
import { toCardJpeg } from '../og-photos'

const decode = (uri: string) => Buffer.from(uri.split(',')[1], 'base64')

describe('toCardJpeg', () => {
  const striped = sharp({ create: { width: 40, height: 80, channels: 3, background: '#00f' } }).composite([
    { input: { create: { width: 40, height: 40, channels: 3, background: '#f00' } }, top: 0, left: 0 },
  ])

  it('converts WebP, which the card renderer cannot read', async () => {
    const out = sharp(decode(await toCardJpeg(await striped.clone().webp().toBuffer(), 20, 40)))
    expect(await out.metadata()).toMatchObject({ format: 'jpeg', width: 20, height: 40 })
  })

  it('turns phone photos upright', async () => {
    const sideways = await sharp(await striped.clone().png().toBuffer()).rotate(-90).toBuffer()
    const photo = await sharp(sideways).jpeg().withMetadata({ orientation: 6 }).toBuffer()
    const corner = sharp(decode(await toCardJpeg(photo, 20, 40))).extract({ left: 8, top: 4, width: 4, height: 4 })
    const top = await sharp(await corner.png().toBuffer()).stats()
    expect(top.channels[0].mean).toBeGreaterThan(200)
    expect(top.channels[2].mean).toBeLessThan(60)
  })

  it('refuses files that are not photos', async () => {
    await expect(toCardJpeg(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>'), 9, 9)).rejects.toThrow()
    await expect(toCardJpeg(Buffer.from('nope'), 9, 9)).rejects.toThrow()
  })
})

describe('renderOgCard', () => {
  it('draws a 1200x630 JPEG small enough for every chat app', async () => {
    const image = await renderOgCard(homeCard('vi'))
    expect(await sharp(image).metadata()).toMatchObject({ format: 'jpeg', width: 1200, height: 630 })
    expect(image.length).toBeLessThan(600 * 1024)
  }, 20_000)
})

describe('the home page picture', () => {
  it('gets a new address with every redesign', () => {
    const addresses = [...readFileSync('index.html', 'utf8').matchAll(/og-home\.jpg[^"]*/g)].map(([address]) => address)
    expect(addresses).toEqual([`og-home.jpg?v=${OG_DESIGN}`, `og-home.jpg?v=${OG_DESIGN}`])
  })
})

describe('renderPair', () => {
  it('draws the two people for an email and never more than two letters a side', async () => {
    const image = await renderPair('MQ', 'ĐL')
    expect(await sharp(image).metadata()).toMatchObject({ format: 'jpeg', width: 1240, height: 370 })
    expect(image.length).toBeLessThan(300 * 1024)
    expect((await renderPair('M Q ignored <b>', 'đl')).equals(image)).toBe(true)
  }, 20_000)
})
