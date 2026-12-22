import React, { useEffect, useState } from 'react'

const ArticleContext = React.createContext<HTMLElement[]>([])

export const articleSelectors = [
  'track-element[data-testid="Teaser-main-ssr"] > article',
  'track-element[data-testid="Teaser-main-csr"] > article',
  'track-element[data-track-element-type="Teaser"][data-track-target-category="Article"] > article',
  'track-element[data-track-target-type="ArticleReference"][data-track-target-category="Article"] > article',
  '[data-test-tag^="teaser-large:link"]',
  '.article',
] as const

const addendumHost = '[data-anticlickbait-host]'

const extractArticlesFromDom = (): HTMLElement[] => {
  const elementArray: HTMLElement[] = articleSelectors.flatMap((selector) =>
    Array.from(document.querySelectorAll(selector)),
  ) as HTMLElement[]

  const filtered = elementArray.filter((element) => !element.closest('.partnerstudio-front'))

  return filtered
}

export const ArticleProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [articles, setArticles] = useState<HTMLElement[]>(extractArticlesFromDom)

  useEffect(() => {
    const observer = new MutationObserver((mutations) => {
      const feedChanged = mutations.some(({ target, addedNodes, removedNodes }) => {
        if (target instanceof Element && target.closest(addendumHost)) return false

        return [...addedNodes, ...removedNodes].some(
          (node) => node instanceof Element && !node.matches(addendumHost),
        )
      })
      if (!feedChanged) return

      const nextArticles = extractArticlesFromDom()
      setArticles((previous) =>
        previous.length === nextArticles.length &&
        previous.every((article, index) => article === nextArticles[index])
          ? previous
          : nextArticles,
      )
    })
    // Observe outside the feed so replacing the feed itself is detected.
    observer.observe(document.body, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [])

  return <ArticleContext.Provider value={articles}>{children}</ArticleContext.Provider>
}

export const useArticles = (): HTMLElement[] => React.useContext(ArticleContext)
