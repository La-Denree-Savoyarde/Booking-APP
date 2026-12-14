import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
const site = 'http://127.0.0.1:5393'
const panel = 'http://127.0.0.1:5394'
const built = 'http://127.0.0.1:5395'
const date = '2026-12-19'
const fixture = async (page, options = {}) => {
  const state = {
    reads: [], writes: [], role:'admin', status:'confirmed', closures: [],
    hours: Array.from({ length:7 }, (_,day_of_week) => ({ day_of_week, open_time:'12:00', close_time:'14:00' })),
    ...options,
  }
  if (!state.liveClock) await page.clock.setFixedTime(new Date('2026-12-19T09:00:00Z'))
  await page.addInitScript(() => {
    window.turnstile = { render(_, opts) { opts.callback('fixture'); return 'id' }, remove() {} }
    Object.defineProperty(navigator,'share',{ value:async ({ text }) => { window.shared = text } })
  })
  await page.context().route('**/api/v1/**', async route => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname.split('/api/v1')[1]
    const send = json => route.fulfill({ json, headers: { 'access-control-allow-origin': new URL(req.headers().origin || site).origin, 'access-control-allow-credentials':'true' } })
    if (req.method() !== 'GET') state.writes.push(path)
    if (state.expired) return route.fulfill({ status:401, json:{} })
    if (path === '/auth/me') return send({ role:state.role, user_id:'mock' })
    if (path === '/schedule/status') {
      if (state.breakHours) return route.abort()
      return send({ weekly_hours:state.hours, upcoming_closures:state.closures })
    }
    if (path === '/admin/menu' && req.method() === 'POST') {
      state.created = { ...req.postDataJSON(), id:'new' }
      return send(state.created)
    }
    if (path === '/admin/menu/0/photo' || path === '/admin/menu/new/photo') {
      if (state.failPhoto) return route.fulfill({status:500,json:{}})
      state.upload = req
      state.uploadId = path.split('/')[3]
      return send({ photo_url:'/uploads/plat.jpg' })
    }
    if (path === '/menu' || path === '/admin/menu') {
      if (state.breakMenu) return route.abort()
      if (state.delay) await new Promise(resolve => setTimeout(resolve, state.delay))
      return send({ items:Array.from({length:52},(_,i)=>({
        id:String(i),title:'Fondue '+i, description:'Au fromage', price_cents:1700,
        is_visible:i!==51, display_order:(i < 26 ? 104000000 : 101000000) + i,
        photo_url:state.uploadId === String(i) ? '/uploads/plat.jpg' : state.photos && i!==50 ? '/icon-192.png?item='+i : undefined,
      })) })
    }
    if (path === '/bookings') return send({ id:'test', status:state.status })
    if (path === '/bookings/mock') return route.fulfill({status:204})
    if (path === '/admin/schedule/hours') return send({ slots:req.postDataJSON().slots })
    if (path === '/staff/bookings/demo') {
      state.status = 'confirmed'
      return send({ id:'demo',booking_date:date,status:state.status })
    }
    if (path === '/staff/bookings') {
      const day = url.searchParams.get('date')
      state.reads.push(day)
      if (state.failDay === day) return route.abort()
      return send({ bookings:day === date ? [{
        id:'demo', customer_name:'Test Martin', booking_date:day, service_time:'12:00',
        party_size:4, status:state.status, source:'website', table_label:'S03',
      }] : [] })
    }
    return route.abort()
  })
  return state
}
async function checkAxe(page) {
  if (await page.locator('.site-header').count()) {
    const audit = await new AxeBuilder({ page }).withRules([
      'landmark-banner-is-top-level', 'landmark-contentinfo-is-top-level',
      'landmark-main-is-top-level', 'landmark-no-duplicate-main', 'landmark-unique',
      'role-img-alt', 'label-content-name-mismatch', 'color-contrast',
    ]).analyze()
    expect.soft(audit.violations.map(rule => [rule.id, rule.nodes.map(node => node.target)])).toEqual([])
  }
  const results = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()
  const violations = results.violations.filter(v => ['serious','critical'].includes(v.impact))
  expect.soft(violations.map(v => [v.id, v.nodes.slice(0,3).map(n => n.target)])).toEqual([])
}
test('home links to booking and the bilingual FAQ', async ({ page }) => {
  await fixture(page)
  await page.goto(built)
  const booking = page.locator('.hero .cta')
  await expect(booking).toBeInViewport()
  await booking.click()
  await expect(page).toHaveURL(built + '/reserver/')
  await page.goBack()
  await page.locator('.faq-more').click()
  await expect(page).toHaveURL(built + '/faq/')
  const first = page.locator('.faq-page details').first()
  await first.locator('summary').press('Enter')
  await expect(first.locator('p')).toBeVisible()
  await page.locator('.header-actions [hreflang]').click()
  await expect(page).toHaveURL(built + '/en/faq/')
  await expect(page.locator('h1')).toHaveText('Frequently asked questions')
  await page.locator('.faq-page .cta').click()
  await expect(page).toHaveURL(built + '/en/book/')
})

test('season, technical failure, language and advance booking', async ({ page }) => {
  const state = await fixture(page)
  const hours = state.hours
  state.hours = []
  await page.goto(site)
  await expect(page.locator('.daily-hours')).toContainText('fêtes')
  await expect(page.locator('.dock .cta')).toHaveText('Réserver')
  await expect(page.locator('.hero .cta')).toHaveAttribute('href','/reserver/')
  await expect(page.locator('.dock .cta')).toHaveAttribute('href','/reserver/')
  await page.locator('.header-actions [hreflang]').click()
  await expect(page.locator('.daily-hours')).toContainText('holidays')
  await expect(page.locator('.dock .cta')).toHaveAttribute('href','/en/book/')
  await expect(page.locator('.hero .cta')).toHaveAttribute('href','/en/book/')
  await page.clock.setFixedTime(new Date('2027-01-20T09:00:00Z'))
  await page.reload()
  await expect(page.locator('.daily-hours')).toContainText('February')
  state.hours = hours
  state.closures = [{start_date:'2027-01-01', end_date:'2027-02-03', reason:'Congés'}]
  await page.reload()
  await expect(page.locator('.daily-hours')).toContainText(/Feb 4|4 Feb/)
  await page.locator('.dock .cta').click()
  await page.locator('form button:not([type])').click()
  await expect(page.locator('.calendar-header strong')).toContainText('February')
  await expect(page.locator('.calendar-grid button:enabled').first()).toHaveText('4')
  state.breakHours = true
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('unavailable')
  state.breakHours = false
  await page.getByRole('button',{name:'Retry'}).click()
  await expect(page.locator('.guest-count')).toBeVisible()
})
test('50 photos, hidden and text-only dishes, lightbox and stale refresh', async ({ page }) => {
  const state = await fixture(page, { photos:true, delay:350 })
  await page.goto(site+'/plats/')
  await expect(page.locator('.dish-photo')).toHaveCount(50)
  await expect(page.locator('.menu-section article')).toHaveCount(51)
  await expect(page.getByText('Fondue 51',{exact:true})).toHaveCount(0)
  const photo = page.locator('.dish-photo').first()
  await photo.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(photo).toBeFocused()
  await page.locator('.menu-links a').last().click()
  await expect(page.locator('.menu-section h2').last()).toBeFocused()
  state.breakMenu = true
  await page.locator('.dock a').nth(1).click()
  await page.locator('.dock a').first().click()
  await expect(page.getByRole('alert')).toContainText('Dernière mise à jour')
  await expect(page.locator('.dish-photo')).toHaveCount(50)
})
for (const status of ['confirmed','pending']) test('four steps, correction, receipt and cancel · '+status, async ({ page }) => {
  await fixture(page,{status})
  await page.goto(site+'/en/book/')
  const submit = page.locator('form button:not([type])').last()
  async function choose() {
    await submit.click()
    const buttons = page.locator('.calendar-grid button:enabled')
    await buttons.first().press('ArrowRight')
    await expect(buttons.nth(1)).toBeFocused()
    await buttons.first().click()
    await submit.click()
  }
  await choose()
  await page.locator('[autocomplete=name]').fill('Test Martin')
  await page.locator('[type=email]').fill('demo@example.test')
  await page.locator('.booking-summary button').first().click()
  await choose()
  await expect(page.locator('[autocomplete=name]')).toHaveValue('Test Martin')
  await submit.click()
  await expect(page.locator('.receipt h1')).toHaveText(status==='confirmed'?'Table confirmed':'Request received')
  if (status==='confirmed') {
    await page.getByRole('button',{name:'Share details'}).click()
    expect(await page.evaluate(()=>window.shared)).not.toMatch(/Martin|example.test/)
    expect(decodeURIComponent(await page.locator('[download]').getAttribute('href'))).toContain('DTSTART:20261219T110000Z')
  } else await expect(page.locator('[download]')).toHaveCount(0)
  await page.goto(site+'/cancel/mock')
  await page.getByRole('button',{name:'Confirmer l’annulation'}).click()
  await expect(page.getByRole('status')).toContainText('annulée')
})
test('calendar caching, service focus, partial network failure and session expiry', async ({page}) => {
  const state = await fixture(page,{failDay:'2026-12-18'})
  await page.goto(panel)
  await expect(page.locator('.booking-list')).toContainText('Martin')
  await expect(page.getByRole('alert')).toContainText('incomplet')
  expect(state.reads[0]).toBe(date)
  await page.locator('.view-choice').click()
  await expect.poll(()=>new Set(state.reads).size).toBe(31)
  await page.locator('.service-entry').click()
  await expect(page.locator('.daily-service h1')).toBeFocused()
  expect(state.reads.filter(d=>d===date)).toHaveLength(1)
  await page.getByRole('searchbox').fill('s03')
  await expect(page.locator('.service-list')).toContainText('Martin')
  await page.context().setOffline(true)
  await expect(page.locator('.connection')).toContainText('Hors connexion')
  await expect(page.locator('.service-list')).toContainText('Martin')
  await page.context().setOffline(false)
  await expect.poll(()=>state.reads.filter(d=>d===date).length).toBeGreaterThan(1)
  await page.getByRole('button',{name:'Calendrier'}).click()
  await expect(page.locator('.service-entry')).toBeFocused()
  await expect(page.getByRole('button',{name:'Actualiser',exact:true})).toBeEnabled()
  state.expired = true
  await page.getByRole('button',{name:'Actualiser',exact:true}).click({timeout:8000})
  await expect(page.locator('h1')).toHaveText('Connexion')
  await expect(page.getByText(/Martin/)).toHaveCount(0)
})
test('employee cannot edit menu or hours', async ({page}) => {
  await fixture(page,{role:'employee'})
  await page.goto(panel+'/#/carte')
  await expect(page.locator('.service-entry')).toBeVisible()
  await expect(page.locator('.service-nav')).not.toContainText('Carte')
  await page.getByRole('link',{name:'Horaires'}).click()
  await expect(page.locator('h1')).toHaveText('Mes horaires')
  await expect(page.getByRole('button',{name:/Modifier/})).toHaveCount(0)
})
test('admin retries a failed photo upload without duplicating the dish', async ({page}) => {
  const state = await fixture(page,{failPhoto:true})
  await page.goto(panel+'/#/carte')
  await page.getByRole('button',{name:/Ajouter$/}).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Nom').fill('Test')
  await dialog.locator('select').selectOption({index:1})
  await dialog.getByLabel('Prix').fill('10')
  await dialog.locator('input[capture]').setInputFiles('apps/site/public/icon-512.png')
  const save = dialog.getByRole('button',{name:'Enregistrer'})
  await save.click()
  await expect(dialog.getByRole('alert')).toContainText('Envoi de la photo non confirmé')
  state.failPhoto = false
  await save.click()
  await expect(dialog).toBeHidden()
  expect(state.writes).toEqual(['/admin/menu','/admin/menu/new/photo','/admin/menu/new/photo'])
})
test('admin crops and uploads a dish photo and reviews published hours', async ({page}) => {
  const state = await fixture(page)
  await page.route('**/uploads/plat.jpg', async route => {
    if (!state.image) {
      const data = await page.evaluate(() => window.uploadedPhoto)
      state.image = Buffer.from(data.split(',')[1], 'base64')
    }
    await route.fulfill({contentType:'image/jpeg', body:state.image})
  })
  // WebKit omits file bytes from intercepted multipart requests. Read the
  // browser's serialized request before Playwright intercepts it.
  await page.addInitScript(() => {
    const send = window.fetch
    window.fetch = async (url, options) => {
      if (options?.body instanceof FormData && String(url).endsWith('/photo')) {
        const request = new Request(url, options)
        const photo = (await request.clone().formData()).get('photo')
        window.uploadedPhoto = await new Promise(resolve => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result)
          reader.readAsDataURL(photo)
        })
        return send(request)
      }
      return send(url, options)
    }
  })
  await page.goto(panel+'/#/carte')
  await page.getByRole('button',{name:'Modifier Fondue 0',exact:true}).click()
  await page.locator('input[type=file]:not([capture])').setInputFiles('apps/site/public/icon-512.png')
  await page.getByLabel('Zoom').fill('1.5')
  await expect(page.locator('dialog .preview')).toHaveAttribute('src',/^data:image\/jpeg/)
  await page.getByRole('button',{name:'Enregistrer',exact:true}).click()
  await page.getByRole('button',{name:'Aperçu public'}).click()
  await expect(page.locator('section.note img')).toHaveCount(1)
  expect(state.writes).toEqual(['/admin/menu/0/photo'])
  expect(state.upload.method()).toBe('POST')
  expect(state.upload.headers()['content-type']).toMatch(/^multipart\/form-data; boundary=/)
  const data = await page.evaluate(() => window.uploadedPhoto)
  expect(data).toMatch(/^data:image\/jpeg;base64,.+/)
  await expect.poll(() => !!state.image).toBe(true)
  await page.reload()
  const image = page.locator('.admin img[src$="/uploads/plat.jpg"]').first()
  await expect(image).toBeVisible()
  await expect.poll(() => image.evaluate(img => img.naturalWidth)).toBeGreaterThan(0)
  await page.getByRole('link',{name:'Horaires'}).click()
  await page.getByRole('button',{name:/Vendredi.*Modifier/}).click()
  await page.locator('input[type=time]').last().fill('15:00')
  await expect(page.locator('dialog .note')).toContainText('15:00')
  await page.getByRole('button',{name:'Publier ces horaires'}).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(state.writes).toEqual(['/admin/menu/0/photo','/admin/schedule/hours'])
})
test('responsive layouts and axe', async ({page}) => {
  test.setTimeout(100000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', msg => { if (/hydration/i.test(msg.text())) errors.push(msg.text()) })
  await fixture(page)
  for (const [url, target] of [[built,'[data-v-app] .daily-hours'],[built+'/faq/','.faq-page details'],[built+'/en/faq/','.faq-page details'],[built+'/plats/','[data-v-app] .menu-section'],[built+'/reserver/','.guest-count'],[panel,'.service-entry']]) {
    await page.goto(url)
    await page.locator(target).first().waitFor()
    for (const [width,height] of [[320,568],[360,800],[390,844],[393,852],[412,915],[440,956],[844,390],[768,1024],[1024,768],[1366,768],[1440,900],[1920,1080]]) {
      await page.setViewportSize({width,height})
      expect.soft(await page.evaluate(()=>document.documentElement.scrollWidth), url+' at '+width).toBeLessThanOrEqual(width+1)
    }
    await page.setViewportSize({width:390,height:844})
    if (test.info().project.name === 'chromium') await checkAxe(page)
    const style = await page.addStyleTag({content:'html { font-size:200% !important }'})
    expect.soft(await page.evaluate(()=>document.documentElement.scrollWidth),url+' zoom').toBeLessThanOrEqual(391)
    await style.evaluate(el=>el.remove())
  }
  expect(errors).toEqual([])
})
test('navigation and account menus can be closed with Escape',async ({page})=>{
  await fixture(page)
  for (const [url, selector] of [[site,'.site-menu'],[panel,'.account']]) {
    await page.goto(url)
    const trigger = page.locator(selector+' summary')
    await trigger.press('Enter')
    await expect(page.locator(selector+' div').first()).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator(selector+' div').first()).not.toBeVisible()
    await expect(trigger).toBeFocused()
  }
})
test.describe('installed app',()=>{
  test.use({ serviceWorkers:'allow' })
  test('static shell starts offline, with no private API entries',async ({page,browserName})=>{
    test.skip(browserName!=='chromium','Service worker inspection uses Chromium')
    await fixture(page)
    await page.goto(panel)
    await page.locator('.service-entry').waitFor()
    await page.evaluate(async()=>{ await navigator.serviceWorker.ready })
    await page.reload()
    await page.locator('.service-entry').waitFor()
    const keys = await page.evaluate(async()=>{
      const entries = await Promise.all((await caches.keys()).map(async key=>(await caches.open(key)).keys()))
      return entries.flat().map(r=>r.url)
    })
    expect(keys.some(url=>url.includes('index.html'))).toBeTruthy()
    expect(keys.some(url=>url.includes('/api/'))).toBeFalsy()
    await page.context().setOffline(true)
    await page.reload()
    await expect(page.locator('.connection')).toContainText('Hors connexion')
    await expect(page.getByText(/Martin/)).toHaveCount(0)
    await page.context().setOffline(false)
    await expect(page.locator('.service-entry')).toBeVisible()
  })
})
test('service releases wake lock and rolls over at Paris midnight', async ({page})=>{
  const state = await fixture(page,{liveClock:true})
  await page.clock.install({time:new Date('2026-12-19T22:59:25Z')})
  await page.addInitScript(()=>{
    window.locksHeld=0
    Object.defineProperty(navigator,'wakeLock',{value:{async request(){
      const sentinel=new EventTarget()
      window.locksHeld++
      sentinel.release=async()=>{window.locksHeld--; sentinel.released=true; sentinel.dispatchEvent(new Event('release'))}
      return sentinel
    }}})
  })
  await page.goto(panel)
  await page.locator('.service-entry').click()
  await page.getByLabel('Garder l’écran allumé').check()
  await expect.poll(()=>page.evaluate(()=>window.locksHeld)).toBe(1)
  await expect(page.locator('.service-list')).toContainText('Martin')
  state.reads.length = 0
  await page.clock.fastForward(42000)
  await expect(page.locator('.service-card p')).toContainText('20 décembre')
  await expect(page.locator('.service-list')).toHaveCount(0)
  await page.getByRole('button',{name:'Calendrier'}).click()
  await expect.poll(()=>page.evaluate(()=>window.locksHeld)).toBe(0)
})
test('only the saved day is reloaded after confirming a reservation', async ({page})=>{
  const state = await fixture(page,{status:'pending'})
  await page.goto(panel)
  await expect(page.locator('.booking-list')).toContainText('Martin')
  await expect(page.getByRole('button',{name:'Actualiser',exact:true})).toBeEnabled()
  state.reads.length = 0
  await page.locator('.booking-list button').click()
  await page.getByRole('button',{name:'Confirmer',exact:true}).click()
  await expect(page.locator('.booking-list')).toContainText('Confirm')
  expect(state.reads).toEqual([date])
})
