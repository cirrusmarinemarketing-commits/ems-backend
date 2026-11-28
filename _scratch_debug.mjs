import puppeteer from 'puppeteer'
import { readFileSync } from 'fs'

const token = readFileSync('C:/Users/PC/AppData/Local/Temp/claude/C--Users-PC-Desktop-Owen-CirrusProj/5ee3c037-92f7-4a83-ad17-656c16bd4fe8/scratchpad/token.txt', 'utf8').trim()

const browser = await puppeteer.launch({ headless: true })
const page = await browser.newPage()
page.on('console', (msg) => console.log('CONSOLE:', msg.type(), msg.text()))
page.on('pageerror', (err) => console.log('PAGEERROR:', err.message))

await page.evaluateOnNewDocument((tok) => {
  window.sessionStorage.setItem('qt_ems_token', tok)
}, token)

await page.goto('http://localhost:5555/cost-and-profit', { waitUntil: 'networkidle0' })
await page.waitForSelector('.cp-project-header', { timeout: 15000 })
const beforeHtml = await page.evaluate(() => document.querySelector('.cp-project-card').outerHTML.slice(0, 2000))
console.log('BEFORE CLICK:', beforeHtml)
await page.click('.cp-project-header')
await new Promise(r => setTimeout(r, 1000))
const afterHtml = await page.evaluate(() => document.querySelector('.cp-project-card').outerHTML.slice(0, 3000))
console.log('AFTER CLICK:', afterHtml)
await browser.close()
