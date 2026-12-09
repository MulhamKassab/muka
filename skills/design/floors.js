// Muka floors check. Runs inside a page, through any browser tool that can run a script in it.
// Paste this whole file once per page load: it defines mukaFloors() and returns the first result.
// After each change of width or theme, run mukaFloors() again. It reads the page and changes nothing.
//   mukaFloors({ allow: ['.brand-mark'] })   skips elements inside those selectors (a deliberate exception)
// pass is false when a floor is broken, and also when nothing was found to measure.
;(() => {
  const CAP = 6000
  const FLOOR = { tiny: 12, body: 16, contrast: 4.5, contrastLarge: 3, touch: 44, pointer: 24, phoneInput: 16 }

  /** "rgb(1, 2, 3)", "rgba(1 2 3 / 50%)" or "color(srgb 0.1 0.2 0.3 / 0.5)" as [r, g, b, a]; null for anything else. */
  const parseColor = s => {
    const m = /^(rgba?\(|color\(\s*srgb\s+)([^)]+)\)$/i.exec(String(s).trim())
    if (!m) return null
    const unit = /^color/i.test(m[1])
    const parts = m[2].split(/[\s,/]+/).filter(Boolean)
    if (parts.length < 3 || parts.length > 4) return null
    const rgb = parts.slice(0, 3).map(v => (v.endsWith('%') ? parseFloat(v) * 2.55 : parseFloat(v) * (unit ? 255 : 1)))
    const a = parts[3] === undefined ? 1 : parts[3].endsWith('%') ? parseFloat(parts[3]) / 100 : parseFloat(parts[3])
    return rgb.some(Number.isNaN) || Number.isNaN(a) ? null : [...rgb, a]
  }
  const over = (top, under) => [0, 1, 2].map(i => top[i] * top[3] + under[i] * (1 - top[3])).concat(1)
  const luminance = c => {
    const [r, g, b] = c.slice(0, 3).map(v => {
      const x = v / 255
      return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contrast = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
    return (hi + 0.05) / (lo + 0.05)
  }

  const mukaFloors = (opts = {}) => {
    const css = el => getComputedStyle(el)
    const dark = matchMedia('(prefers-color-scheme: dark)').matches
    const width = document.documentElement.clientWidth
    const touch = width <= 820 || matchMedia('(pointer: coarse)').matches
    const allow = (opts.allow || []).join(', ')
    const allowed = el => allow !== '' && el.closest(allow) !== null
    const shown = el => {
      const r = el.getBoundingClientRect()
      const s = css(el)
      return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) !== 0
    }
    const name = el => {
      const text = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 28)
      const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/)[0] : ''
      return el.tagName.toLowerCase() + (el.id ? '#' + el.id : cls) + (text ? ' "' + text + '"' : '')
    }
    const fails = []
    const fail = (check, floor, list) => list.length > 0 && fails.push({ check, floor, count: list.length, examples: list.slice(0, 3) })
    const notMeasured = ['the focus ring', 'space between targets', 'states that are not on screen', 'text inside pictures']

    // Sideways overflow. Elements past the right edge are named; when every one of them is allowed, so is the overflow.
    const found = document.body.querySelectorAll('*')
    const every = [...found].slice(0, CAP)
    const all = every.filter(el => !allowed(el))
    if (found.length > CAP) notMeasured.push('everything after the first ' + CAP + ' elements (the page has ' + found.length + ')')
    const shadows = every.filter(el => el.shadowRoot).length
    if (shadows > 0) notMeasured.push('what is inside ' + shadows + (shadows === 1 ? ' web component' : ' web components') + ' (shadow DOM)')
    if (document.documentElement.scrollWidth > width + 1) {
      const right = el => el.getBoundingClientRect().right
      const past = every.filter(el => shown(el) && right(el) > width + 1)
      const wide = past.filter(el => !allowed(el)).sort((a, b) => right(b) - right(a))
      if (past.length === 0 || wide.length > 0) fail('sideways overflow', 'page no wider than ' + width + 'px', wide.length > 0 ? wide.map(el => name(el) + ' ends at ' + Math.round(right(el)) + 'px') : ['the page is ' + document.documentElement.scrollWidth + 'px wide'])
    }

    // Text: size and contrast.
    const worded = all.filter(el => shown(el) && [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim() !== ''))
    const texts = worded.filter(el => !el.closest('svg'))
    const drawn = worded.length - texts.length
    if (drawn > 0) notMeasured.push('size and contrast of ' + drawn + (drawn === 1 ? ' piece' : ' pieces') + ' of text drawn inside an SVG picture')
    const size = el => parseFloat(css(el).fontSize)
    fail('text under 12px', FLOOR.tiny + 'px', texts.filter(el => size(el) < FLOOR.tiny).map(el => name(el) + ' is ' + size(el) + 'px'))
    fail('body text under 16px', FLOOR.body + 'px', texts.filter(el => el.matches('p, li, dd, blockquote') && size(el) >= FLOOR.tiny && size(el) < FLOOR.body).map(el => name(el) + ' is ' + size(el) + 'px'))
    const canvas = dark && /dark/.test(css(document.documentElement).colorScheme) ? [18, 18, 18, 1] : [255, 255, 255, 1]
    const backdrop = el => {
      const layers = []
      for (let at = el; at; at = at.parentElement) {
        const s = css(at)
        if (s.backgroundImage !== 'none') return null
        const c = parseColor(s.backgroundColor)
        if (!c) return null
        if (c[3] > 0) layers.push(c)
        if (c[3] === 1) break
      }
      return layers.reduceRight((under, top) => over(top, under), canvas)
    }
    let unread = 0
    const low = []
    for (const el of texts) {
      const fg = parseColor(css(el).color)
      const bg = backdrop(el)
      if (!fg || !bg) {
        unread += 1
        continue
      }
      const px = size(el)
      const large = px >= 24 || (px >= 18.66 && Number(css(el).fontWeight) >= 700)
      const ratio = contrast(over(fg, bg), bg)
      if (ratio < (large ? FLOOR.contrastLarge : FLOOR.contrast)) low.push({ el, ratio, need: large ? FLOOR.contrastLarge : FLOOR.contrast })
    }
    low.sort((a, b) => a.ratio - b.ratio)
    fail('low contrast', '4.5:1 (3:1 for large text)', low.map(x => name(x.el) + ' is ' + x.ratio.toFixed(2) + ':1, needs ' + x.need + ':1'))
    if (unread > 0) notMeasured.push('contrast of ' + unread + (unread === 1 ? ' text element' : ' text elements') + ' over a picture, a gradient or a colour this script cannot read')

    // Targets.
    const controls = all.filter(
      el => el.matches('a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=checkbox], [role=radio], [role=switch], [role=tab], [role=menuitem], [onclick], [tabindex]:not([tabindex="-1"])') && !el.disabled && shown(el),
    )
    const floor = touch ? FLOOR.touch : FLOOR.pointer
    const inRunningText = el => el.tagName === 'A' && css(el).display === 'inline' && [...el.parentElement.childNodes].some(n => n.nodeType === 3 && n.textContent.trim() !== '')
    const box = el => ((el.type === 'checkbox' || el.type === 'radio') && el.closest('label') ? el.closest('label') : el).getBoundingClientRect()
    const small = controls.filter(el => !inRunningText(el) && Math.min(box(el).width, box(el).height) < floor - 0.5)
    fail(touch ? 'touch target under 44px' : 'pointer target under 24px', floor + 'px square', small.map(el => name(el) + ' is ' + Math.round(box(el).width) + 'x' + Math.round(box(el).height)))

    // Names and labels.
    const labelled = el => (el.getAttribute('aria-label') || '').trim() !== '' || (el.getAttribute('aria-labelledby') || '').split(/\s+/).some(id => id && document.getElementById(id)) || (el.title || '').trim() !== ''
    const fields = controls.filter(el => el.matches('select, textarea, input:not([type=button]):not([type=submit]):not([type=reset]):not([type=image])'))
    fail('field with no label', 'a visible label (a placeholder is not one)', fields.filter(el => !(el.labels && el.labels.length > 0) && !labelled(el)).map(name))
    const typed = fields.filter(el => !/^(checkbox|radio|range|color|file)$/.test(el.type))
    if (touch) fail('phone input under 16px', FLOOR.phoneInput + 'px text (smaller makes iOS zoom the page)', typed.filter(el => size(el) < FLOOR.phoneInput).map(el => name(el) + ' is ' + size(el) + 'px'))
    const named = el => (el.textContent || '').trim() !== '' || labelled(el) || (el.value || '').trim() !== '' || (el.tagName === 'INPUT' && (/^(submit|reset)$/.test(el.type) || (el.getAttribute('alt') || '').trim() !== '')) || [...el.querySelectorAll('img[alt], svg title')].some(x => (x.getAttribute('alt') || x.textContent || '').trim() !== '')
    fail('control with no name', 'text, or a name for screen readers', controls.filter(el => !fields.includes(el) && !named(el)).map(name))

    // Pictures, headings, zoom.
    const images = [...document.images].filter(el => !allowed(el))
    fail('image with no size', 'width and height set', images.filter(el => !(el.hasAttribute('width') && el.hasAttribute('height')) && css(el).aspectRatio === 'auto').map(el => name(el) + ' ' + (el.getAttribute('src') || '').split('/').pop().slice(0, 30)))
    const heads = all.filter(el => /^H[1-6]$/.test(el.tagName) && shown(el))
    fail('heading level skipped', 'no level skipped', heads.filter((el, i) => i > 0 && Number(el.tagName[1]) > Number(heads[i - 1].tagName[1]) + 1).map(name))
    const viewport = (document.querySelector('meta[name=viewport]') || { content: '' }).content
    if (/user-scalable\s*=\s*(no|0)/i.test(viewport) || parseFloat((/maximum-scale\s*=\s*([\d.]+)/i.exec(viewport) || [])[1] || '9') < 2) fail('zoom switched off', 'pinch zoom allowed', ['meta viewport: ' + viewport])

    const frames = document.querySelectorAll('iframe').length
    if (frames > 0) notMeasured.push('what is inside ' + frames + (frames === 1 ? ' frame' : ' frames'))
    const measured = { text: texts.length, controls: controls.length, images: images.length, headings: heads.length }
    const empty = texts.length + controls.length === 0
    if (empty) fails.push({ check: 'nothing to measure', floor: 'a rendered page', count: 1, examples: ['no visible text or control was found: is the page loaded?'] })
    return { page: location.pathname, width, theme: dark ? 'dark' : 'light', touch, pass: fails.length === 0, measured, fails, notMeasured }
  }

  if (typeof module !== 'undefined' && module.exports) return (module.exports = { parseColor, over, luminance, contrast, FLOOR })
  globalThis.mukaFloors = mukaFloors
  return mukaFloors()
})()
