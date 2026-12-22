import assert from 'node:assert/strict'
import { setTimeout } from 'node:timers/promises'
import React from 'react'
import { act } from 'react-dom/test-utils'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { parseHTML } from 'linkedom'

const { window } = parseHTML(`
  <html><body>
    <div id="root"></div>
    <section id="feed"><article class="article"><a href="/no-preview">No title host</a></article></section>
  </body></html>
`)
let requests = 0
Object.assign(globalThis, {
  window,
  document: window.document,
  Element: window.Element,
  HTMLElement: window.HTMLElement,
  MutationObserver: window.MutationObserver,
  chrome: { runtime: { id: 'test' } },
  IS_REACT_ACT_ENVIRONMENT: true,
  browser: {
    runtime: {
      sendMessage: async () => {
        if (++requests === 1) throw new Error('Message port closed')
        return { success: true, subheading: 'Preview loaded' }
      },
      onMessage: { addListener() {}, removeListener() {} },
    },
    storage: {
      local: { get: async () => ({}) },
      onChanged: { addListener() {}, removeListener() {} },
    },
  },
})
Object.defineProperty(window, 'location', { value: new URL('https://www.vg.no/') })

const { ArticleProvider } = await import('../src/content/ArticleContext')
const { App } = await import('../src/content/app')
const client = new QueryClient({
  defaultOptions: { queries: { retry: 1, retryDelay: 0, cacheTime: Infinity } },
})
const root = createRoot(document.getElementById('root')!)
const hover = (article: Element) =>
  act(async () => {
    article.dispatchEvent(new window.Event('mouseenter'))
  })

try {
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <ArticleProvider>
          <App />
        </ArticleProvider>
      </QueryClientProvider>,
    ),
  )
  await hover(document.querySelector('article')!)
  assert.equal(requests, 0, 'a card without a title host does not request a preview')

  await act(async () => {
    document.querySelector('#feed')!.outerHTML = `
      <section id="feed">
        <track-element data-testid="Teaser-main-csr" data-track-target-type="ArticleReference">
          <article>
            <a class="color-text-primary" href="/preview"><div><h2>Title</h2></div></a>
          </article>
        </track-element>
      </section>
    `
  })
  const article = document.querySelector('article')!
  const title = article.querySelector<HTMLElement>('a > div')!
  article.getBoundingClientRect = () => ({ top: 240 } as DOMRect)
  title.getBoundingClientRect = () => ({ bottom: 420 } as DOMRect)
  Object.defineProperty(article, 'clientTop', { value: 2 })

  await hover(article)
  const queryKey = [new URL('https://www.vg.no/preview')]
  assert.ok(client.getQueryState(queryKey), 'a client-rendered feed card can request a preview')
  await act(async () => {
    await setTimeout(20)
  })
  assert.equal(requests, 2, 'a rejected runtime message is retried')
  assert.equal(document.querySelector('.article-addendum h3')?.textContent, 'Preview loaded')
  assert.equal(
    article.querySelector<HTMLElement>('[data-anticlickbait-host]')?.style.top,
    '178px',
    'the preview is positioned relative to the inside of the card',
  )
} finally {
  await act(async () => root.unmount())
  client.clear()
}

console.log('Hover preview checks passed')
