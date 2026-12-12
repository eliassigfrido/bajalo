// Run against a local or deployed instance. All media fixtures are generated here.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { mkdtempSync, readFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  const dir = mkdtempSync(join(tmpdir(), 'bajalo-'))
  const path = name => join(dir, name)
  try {
    execFileSync('ffmpeg', ['-v','error','-f','lavfi','-i','testsrc2=size=320x180',
      '-f','lavfi','-i','sine=frequency=440','-t','2','-c:v','libx264','-c:a','aac',path('sample.mp4')])
    execFileSync('ffmpeg', ['-v','error','-i',path('sample.mp4'),'-map','0:v','-c','copy',
      path('video.mp4'),'-map','0:a','-c','copy',path('audio.m4a')])
    const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true})
    const requests = []
    page.on('request', req => { if (req.method() === 'POST') requests.push(req.postDataJSON()) })
    await page.goto(process.argv[2] || 'http://localhost:3000')
    async function download(name, where = /en tu dispositivo/) {
      const event = page.waitForEvent('download', {timeout:30000})
      await page.click('#submit')
      const download = await event
      await download.saveAs(path(name))
      assert.match(await page.innerText('#status'), where)
      const {streams} = JSON.parse(execFileSync('ffprobe', ['-v','error','-of','json',
        '-show_entries','stream=codec_name,bit_rate',path(name)]))
      if (name.endsWith('.mp3')) {
        assert.equal(streams[0].bit_rate, '320000')
        assert.equal(streams[0].codec_name, 'mp3')
      } else assert.deepEqual(streams.map(s=>s.codec_name), ['h264','aac'])
    }
    await page.setInputFiles('#file', path('sample.mp4'))
    await page.click('#mp3')
    await download('audio.mp3')
    await page.click('#mp4')
    await download('local.mp4')
    assert.equal(requests.length,0)
    await page.click('#clear')
    await page.route('**/api/index', route => {
      const job = route.request().postDataJSON()
      if (job.action==='info') return route.fulfill({json:{title:'Demo',qualities:[180],audio:true}})
      if (!job.client_limit) {
        return route.fulfill({body:readFileSync(path('sample.mp4')),contentType:'video/mp4'})
      }
      const parts = ['video.mp4','audio.m4a'].map(f=>readFileSync(path(f)))
      const body = Buffer.concat(parts)
      return route.fulfill({body,headers:{'X-Track-Sizes':parts.map(p=>p.length).join(','),
        'X-File-Size':String(body.length),'X-Audio-Codec':'aac'}})
    })
    await page.fill('#url','https://youtube.com/watch?v=example')
    await page.waitForSelector('#title:not([hidden])')
    await download('mux.mp4')
    assert.equal(requests.at(-1).quality,180)
    assert.equal(requests.at(-1).client_limit,48*1024**2)
    await page.route('**/ffmpeg/convert.js',route=>route.abort())
    await download('fallback.mp4',/en el servidor/)
    assert.equal(requests.at(-1).client_limit,0)
    await page.unroute('**/ffmpeg/convert.js')
    await page.route('**/ffmpeg/convert.js',route=>route.fulfill({contentType:'text/javascript',body:'onmessage=()=>{}'}))
    await page.click('#submit')
    await page.click('#cancel')
    await page.waitForSelector('#submit:enabled')
    assert.match(await page.innerText('#status'),/cancelada/)
    console.log('Local MP3, MP4, track merge, fallback and cancellation OK')
  } finally {
    await browser.close()
    rmSync(dir,{recursive:true,force:true})
  }
}
run().catch(error=>{ console.error(error); process.exitCode=1 })
