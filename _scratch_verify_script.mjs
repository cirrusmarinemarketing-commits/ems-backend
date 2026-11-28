import puppeteer from 'puppeteer'
import { readFileSync, writeFileSync } from 'fs'

const token = readFileSync('C:\\Users\\PC\\AppData\\Local\\Temp\\claude\\C--Users-PC-Desktop-Owen-CirrusProj\\5ee3c037-92f7-4a83-ad17-656c16bd4fe8\\scratchpad\\token.txt', 'utf8').trim()

const browser = await puppeteer.launch({ headless: true, executablePath: process.env.CHROME_PATH })
const page = await browser.newPage()

const requests = []
page.on('request', (req) => { if (req.url().includes('/sales/reports/cost-profit')) requests.push(req.url()) })

await page.evaluateOnNewDocument((tok) => {
  window.sessionStorage.setItem('qt_ems_token', tok)
}, token)

await page.goto('http://localhost:5555/cost-and-profit', { waitUntil: 'networkidle0' })

// wait for project card then expand project + both quotations
await page.waitForSelector('.cp-project-header', { timeout: 15000 })
await page.click('.cp-project-header')
await page.waitForSelector('.cp-quotation-header', { timeout: 15000 })
const qHeaders = await page.$$('.cp-quotation-header')
for (const h of qHeaders) await h.click()
await page.waitForSelector('.cp-row-discount', { timeout: 15000 })

const result = await page.evaluate(() => {
  function rgb(el) { return el ? getComputedStyle(el).color : null }
  function bg(el) { return el ? getComputedStyle(el).backgroundColor : null }

  const out = {}

  // Item 1: container / card / card header
  const container = document.querySelector('.cp-quotations')
  out.container = {
    background: bg(container),
    padding: container ? getComputedStyle(container).padding : null,
    gap: container ? getComputedStyle(container).gap : null,
    display: container ? getComputedStyle(container).display : null,
  }
  const cards = document.querySelectorAll('.cp-quotation-panel')
  out.cardCount = cards.length
  const card = cards[0]
  const cs = card ? getComputedStyle(card) : null
  out.card = cs ? {
    borderLeftWidth: cs.borderLeftWidth,
    borderLeftColor: cs.borderLeftColor,
    borderTopWidth: cs.borderTopWidth,
    borderTopColor: cs.borderTopColor,
    borderRadius: cs.borderRadius,
    boxShadow: cs.boxShadow,
    overflow: cs.overflow,
    background: cs.backgroundColor,
  } : null
  const header = document.querySelectorAll('.cp-quotation-header')[0]
  out.cardHeaderBg = bg(header)

  // Item 2: import tax row -- find the row whose name text is "Import tax"
  const rows = Array.from(document.querySelectorAll('.cp-row-importtax'))
  out.importTaxRowCount = rows.length
  const row = rows[0]
  if (row) {
    out.importTaxRow = {
      background: bg(row),
      nameColor: rgb(row.querySelector('.cp-item-name')),
      subColor: rgb(row.querySelector('.cp-ref-sub')),
      numColors: Array.from(row.querySelectorAll('.cp-num')).map(rgb),
      nameText: row.querySelector('.cp-item-name')?.textContent,
      subText: row.querySelector('.cp-ref-sub')?.textContent,
    }
  }

  // Item 3: reference header bar
  const refHead = document.querySelector('.cp-ref-head')
  if (refHead) {
    const rcs = getComputedStyle(refHead)
    out.refHead = {
      background: rcs.backgroundColor,
      borderLeftWidth: rcs.borderLeftWidth,
      borderLeftColor: rcs.borderLeftColor,
      color: rcs.color,
      text: refHead.textContent,
    }
  }

  // Unchanged checks: discount row + shipping row colours
  const discountRow = document.querySelector('.cp-row-discount')
  out.discountRow = discountRow ? {
    background: bg(discountRow),
    nameColor: rgb(discountRow.querySelector('.cp-item-name')),
  } : null

  const shippingRow = document.querySelector('.cp-row-shipping')
  out.shippingRow = shippingRow ? {
    background: bg(shippingRow),
    nameColor: rgb(shippingRow.querySelector('.cp-item-name')),
    profitCell: (() => {
      const pill = shippingRow.querySelector('.cp-profit-pill')
      return pill ? rgb(pill) : null
    })(),
  } : null

  out.bodyText = document.body.innerText
  return out
})

result.reportRequestCount = requests.length
writeFileSync('C:\\Users\\PC\\AppData\\Local\\Temp\\claude\\C--Users-PC-Desktop-Owen-CirrusProj\\5ee3c037-92f7-4a83-ad17-656c16bd4fe8\\scratchpad\\verify_result.json', JSON.stringify(result, null, 2))
console.log('DONE', JSON.stringify({ ...result, bodyText: undefined }, null, 2))

await browser.close()
